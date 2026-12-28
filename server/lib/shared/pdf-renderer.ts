import debug from "debug";
import { once } from "events";
import { Browser, Page, Route } from "playwright";
import sharp from "sharp";
import { Readable } from "stream";
import { envConfig } from "../env-config/env-config";
import { Environment } from "../../../projects/ngx-ramblers/src/app/models/environment.model";
import { BookletSize } from "../../../projects/ngx-ramblers/src/app/models/annual-review.model";
import { BookletMeasures, BookletRequest, PrintedPhoto, RenderedPdf } from "../models/booklet.model";
import { PdfFailure, PdfRenderError } from "../models/pdf-render.model";
import { bookletPlan, dotsPerInch, finishedBooklet, pageCount, pagesByAnchor, photosThatFit } from "./booklet-pages";
import { launchChromium } from "./playwright-browser";
import { renderPdfViaIntegrationWorker } from "../ramblers/integration-worker-browser-client";

const debugLog: debug.Debugger = debug(envConfig.logNamespace("pdf-renderer"));
debugLog.enabled = true;

export const PDF_TIME_LIMIT_MS = 150000;
const PRINT_PHOTO_LONGEST_EDGE = 1600;
const PRINT_PHOTO_QUALITY = 80;
const PRINTERS_PHOTO_QUALITY = 90;
const PRINTERS_DOTS_PER_INCH = 300;
const LOWEST_CLEAR_DOTS_PER_INCH = 150;
const SETTLING_TIME_LIMIT_MS = 30000;
const BOOKLET_MEASURES: Record<BookletSize, BookletMeasures> = {
  [BookletSize.A4]: {zoom: 1.2, viewportWidth: 816},
  [BookletSize.A5]: {zoom: 1, viewportWidth: 582}
};
const activeRenders = new Set<string>();

export async function printPhoto(photo: Buffer): Promise<Buffer> {
  return sharp(photo)
    .rotate()
    .resize({width: PRINT_PHOTO_LONGEST_EDGE, height: PRINT_PHOTO_LONGEST_EDGE, fit: "inside", withoutEnlargement: true})
    .jpeg({quality: PRINT_PHOTO_QUALITY})
    .toBuffer();
}

export async function printersPhoto(photo: Buffer, printed: PrintedPhoto): Promise<Buffer> {
  const pixels = (length: number) => Math.max(1, Math.ceil(length / 96 * PRINTERS_DOTS_PER_INCH));
  return sharp(photo)
    .rotate()
    .resize({width: pixels(printed.width), height: pixels(printed.height), fit: "outside", withoutEnlargement: true})
    .jpeg({quality: PRINTERS_PHOTO_QUALITY, chromaSubsampling: "4:4:4"})
    .toBuffer();
}

export async function answerPageRequest(route: Route, siteOrigin: string, preparePhoto: (photo: Buffer, path: string) => Promise<Buffer> = printPhoto): Promise<void> {
  const request = route.request();
  const url = new URL(request.url());
  if (url.protocol === "data:" || url.protocol === "blob:") {
    await route.continue();
  } else if (url.origin !== siteOrigin) {
    await route.abort();
  } else if (request.resourceType() !== "image") {
    await route.continue();
  } else {
    const response = await route.fetch({maxRedirects: 0});
    if (!response.ok()) {
      await route.abort();
    } else if ((response.headers()["content-type"] || "").startsWith("image/jpeg")) {
      await route.fulfill({status: 200, contentType: "image/jpeg", body: await preparePhoto(await response.body(), url.pathname)});
    } else {
      await route.fulfill({response});
    }
  }
}

async function openPage(browser: Browser, url: string, readySelector: string, preparePhoto?: (photo: Buffer, path: string) => Promise<Buffer>): Promise<Page> {
  const siteOrigin = new URL(url).origin;
  const page = await browser.newPage({locale: "en-GB", timezoneId: "Europe/London", serviceWorkers: "block"});
  await page.route("**/*", route => answerPageRequest(route, siteOrigin, preparePhoto).catch(error => {
    debugLog("request not completed:", (error as Error).message);
    return route.abort().catch(() => null);
  }));
  await page.emulateMedia({media: "print", reducedMotion: "reduce"});
  await page.goto(url, {waitUntil: "domcontentloaded", timeout: PDF_TIME_LIMIT_MS});
  await page.waitForSelector(readySelector, {state: "attached", timeout: PDF_TIME_LIMIT_MS});
  const placesWithMissingPhotos = await page.evaluate(async selector => {
    const photos = Array.from(document.querySelectorAll<HTMLImageElement>(`${selector} img`));
    photos.forEach(photo => photo.loading = "eager");
    await document.fonts.ready;
    await Promise.all(photos.map(photo => photo.decode().catch(() => null)));
    return Array.from(new Set(photos
      .filter(photo => photo.naturalWidth === 0 && new URL(photo.src, location.href).origin === location.origin)
      .map(photo => photo.closest("article")?.querySelector("h2")?.textContent?.trim() || "the front page")));
  }, readySelector);
  if (placesWithMissingPhotos.length > 0) {
    debugLog("photos did not load in:", placesWithMissingPhotos);
    throw new PdfRenderError(PdfFailure.PHOTOS_MISSING, placesWithMissingPhotos);
  }
  return page;
}

async function printedPdf(page: Page): Promise<Buffer> {
  return page.pdf({preferCSSPageSize: true, printBackground: true});
}

async function openBooklet(browser: Browser, url: string, readySelector: string, size: BookletSize, preparePhoto?: (photo: Buffer, path: string) => Promise<Buffer>): Promise<Page> {
  const page = await openPage(browser, url, readySelector, preparePhoto);
  await page.setViewportSize({width: BOOKLET_MEASURES[size].viewportWidth, height: 1100});
  await page.evaluate(bookletSize => {
    document.documentElement.dataset.bookletSize = bookletSize;
    document.querySelector("base")?.setAttribute("href", location.href.split("#")[0]);
  }, size);
  await page.waitForFunction(() => !document.querySelector("[data-settling]"), null, {timeout: SETTLING_TIME_LIMIT_MS})
    .catch(() => debugLog("some photos were still being examined, so they keep their usual position"));
  return page;
}

async function changeZoom(page: Page, zoom: number): Promise<void> {
  await page.evaluate(value => document.documentElement.style.setProperty("--booklet-zoom", value), zoom.toFixed(4));
}

async function fillWithPhotos(page: Page, chapterPhotos: number, closingPhotos: number): Promise<void> {
  await page.evaluate(([openers, closers]) => ["data-print-opener", "data-print-closing"].forEach(name =>
    Array.from(document.querySelectorAll<HTMLElement>(`[${name}]`))
      .sort((first, second) => Number(second.getAttribute(name)) - Number(first.getAttribute(name)))
      .forEach((photo, index) => photo.hidden = name === "data-print-opener" ? index >= openers : index < openers || index >= openers + closers)), [chapterPhotos, closingPhotos]);
}

async function numberContents(page: Page, pages: Record<string, number>): Promise<void> {
  await page.evaluate(numbers => {
    document.querySelectorAll<HTMLElement>("[data-page-of]")
      .forEach(entry => entry.textContent = numbers[entry.dataset.pageOf]?.toString() || "");
    Array.from(document.querySelectorAll<HTMLAnchorElement>("article a[href*='#story-']"))
      .filter(link => link.textContent === "page 00")
      .forEach(link => link.textContent = `page ${numbers[link.hash.slice(1)] || ""}`.trim());
  }, pages);
}

async function printedPhotos(page: Page, readySelector: string): Promise<PrintedPhoto[]> {
  return page.evaluate(selector => Array.from(document.querySelectorAll<HTMLImageElement>(`${selector} img`))
    .filter(photo => photo.src.startsWith(location.origin))
    .map(photo => {
      const {width, height} = photo.getBoundingClientRect();
      return {
        path: new URL(photo.src).pathname,
        place: photo.closest("article")?.querySelector("h2")?.textContent?.trim() || "Front page",
        caption: photo.closest("figure")?.querySelector("figcaption")?.textContent?.trim() || "",
        width,
        height
      };
    })
    .filter(photo => photo.width > 0), readySelector);
}

async function printBooklet(browser: Browser, url: string, readySelector: string, request: BookletRequest): Promise<RenderedPdf<Buffer>> {
  const draft = await openBooklet(browser, url, readySelector, request.size);
  const designedZoom = BOOKLET_MEASURES[request.size].zoom;
  const plan = await bookletPlan(async zoom => {
    await changeZoom(draft, zoom * designedZoom);
    return pageCount(await printedPdf(draft));
  });
  await changeZoom(draft, plan.zoom * designedZoom);
  const {chapterPhotos, closingPhotos} = await photosThatFit(plan, async count => {
    await fillWithPhotos(draft, count, 0);
    return pageCount(await printedPdf(draft));
  });
  const arrange = async (page: Page) => {
    await changeZoom(page, plan.zoom * designedZoom);
    await fillWithPhotos(page, chapterPhotos, closingPhotos);
  };
  debugLog("booklet plan:", request, plan, {chapterPhotos, closingPhotos});
  await arrange(draft);
  const photos = await printedPhotos(draft, readySelector);
  const pages = await pagesByAnchor(await printedPdf(draft));
  if (request.forPrinters) {
    await draft.close();
    const originals = new Map<string, {width: number; height: number}>();
    const printers = await openBooklet(browser, url, readySelector, request.size, async (photo, path) => {
      const uses = photos.filter(item => item.path === path);
      const {autoOrient} = await sharp(photo).metadata();
      originals.set(path, autoOrient);
      return uses.length > 0
        ? printersPhoto(photo, {...uses[0], width: Math.max(...uses.map(use => use.width)), height: Math.max(...uses.map(use => use.height))})
        : printPhoto(photo);
    });
    await arrange(printers);
    await numberContents(printers, pages);
    const finished = await finishedBooklet(await printedPdf(printers), request);
    const lowResolution = photos
      .filter(photo => originals.has(photo.path))
      .map(photo => ({place: photo.place, caption: photo.caption, dotsPerInch: dotsPerInch(originals.get(photo.path), photo)}))
      .filter(photo => photo.dotsPerInch < LOWEST_CLEAR_DOTS_PER_INCH);
    return {pdf: finished.pdf, summary: {pages: finished.pages, lowResolution}};
  } else {
    await numberContents(draft, pages);
    const finished = await finishedBooklet(await printedPdf(draft), request);
    return {pdf: finished.pdf, summary: {pages: finished.pages, lowResolution: []}};
  }
}

async function printPage(browser: Browser, url: string, readySelector: string, booklet: BookletRequest | null): Promise<RenderedPdf<Buffer>> {
  return booklet
    ? printBooklet(browser, url, readySelector, booklet)
    : {pdf: await printedPdf(await openPage(browser, url, readySelector)), summary: null};
}

async function expiryAfter(timeLimit: number): Promise<never> {
  await once(AbortSignal.timeout(timeLimit), "abort");
  throw new PdfRenderError(PdfFailure.TOO_LONG);
}

async function renderWithinTimeLimit(url: string, readySelector: string, booklet: BookletRequest | null, timeLimit: number): Promise<RenderedPdf<Buffer>> {
  const browser: Browser = await launchChromium();
  try {
    return await Promise.race([printPage(browser, url, readySelector, booklet), expiryAfter(timeLimit)]);
  } finally {
    await browser.close().catch(error => debugLog("browser did not close cleanly:", (error as Error).message));
  }
}

export async function renderPdfInBrowser(url: string, readySelector: string, booklet: BookletRequest | null = null, timeLimit = PDF_TIME_LIMIT_MS): Promise<RenderedPdf<Buffer>> {
  if (activeRenders.size > 0) {
    throw new PdfRenderError(PdfFailure.BUSY);
  } else {
    activeRenders.add(url);
    try {
      return await renderWithinTimeLimit(url, readySelector, booklet, timeLimit);
    } catch (error) {
      debugLog("pdf failed:", (error as Error).message);
      throw error instanceof PdfRenderError ? error : new PdfRenderError(PdfFailure.FAILED);
    } finally {
      activeRenders.delete(url);
    }
  }
}

export async function renderPdf(url: string, readySelector: string, booklet: BookletRequest | null = null): Promise<RenderedPdf<Readable>> {
  if (envConfig.value(Environment.INTEGRATION_WORKER_URL)) {
    return renderPdfViaIntegrationWorker(url, readySelector, booklet);
  } else {
    const {pdf, summary} = await renderPdfInBrowser(url, readySelector, booklet);
    return {pdf: Readable.from([pdf]), summary};
  }
}
