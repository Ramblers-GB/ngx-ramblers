import debug from "debug";
import { once } from "events";
import { Browser, Route } from "playwright";
import sharp from "sharp";
import { Readable } from "stream";
import { envConfig } from "../env-config/env-config";
import { Environment } from "../../../projects/ngx-ramblers/src/app/models/environment.model";
import { PdfFailure, PdfRenderError } from "../models/pdf-render.model";
import { launchChromium } from "./playwright-browser";
import { renderPdfViaIntegrationWorker } from "../ramblers/integration-worker-browser-client";

const debugLog: debug.Debugger = debug(envConfig.logNamespace("pdf-renderer"));
debugLog.enabled = true;

export const PDF_TIME_LIMIT_MS = 150000;
const PRINT_PHOTO_LONGEST_EDGE = 1600;
const PRINT_PHOTO_QUALITY = 80;
const activeRenders = new Set<string>();

export async function printPhoto(photo: Buffer): Promise<Buffer> {
  return sharp(photo)
    .rotate()
    .resize({width: PRINT_PHOTO_LONGEST_EDGE, height: PRINT_PHOTO_LONGEST_EDGE, fit: "inside", withoutEnlargement: true})
    .jpeg({quality: PRINT_PHOTO_QUALITY})
    .toBuffer();
}

export async function answerPageRequest(route: Route, siteOrigin: string): Promise<void> {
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
      await route.fulfill({status: 200, contentType: "image/jpeg", body: await printPhoto(await response.body())});
    } else {
      await route.fulfill({response});
    }
  }
}

async function printPage(browser: Browser, url: string, readySelector: string): Promise<Buffer> {
  const siteOrigin = new URL(url).origin;
  const page = await browser.newPage({locale: "en-GB", timezoneId: "Europe/London", serviceWorkers: "block"});
  await page.route("**/*", route => answerPageRequest(route, siteOrigin).catch(error => {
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
  return page.pdf({preferCSSPageSize: true, printBackground: true});
}

async function expiryAfter(timeLimit: number): Promise<never> {
  await once(AbortSignal.timeout(timeLimit), "abort");
  throw new PdfRenderError(PdfFailure.TOO_LONG);
}

async function renderWithinTimeLimit(url: string, readySelector: string, timeLimit: number): Promise<Buffer> {
  const browser: Browser = await launchChromium();
  try {
    return await Promise.race([printPage(browser, url, readySelector), expiryAfter(timeLimit)]);
  } finally {
    await browser.close().catch(error => debugLog("browser did not close cleanly:", (error as Error).message));
  }
}

export async function renderPdfInBrowser(url: string, readySelector: string, timeLimit = PDF_TIME_LIMIT_MS): Promise<Buffer> {
  if (activeRenders.size > 0) {
    throw new PdfRenderError(PdfFailure.BUSY);
  } else {
    activeRenders.add(url);
    try {
      return await renderWithinTimeLimit(url, readySelector, timeLimit);
    } catch (error) {
      debugLog("pdf failed:", (error as Error).message);
      throw error instanceof PdfRenderError ? error : new PdfRenderError(PdfFailure.FAILED);
    } finally {
      activeRenders.delete(url);
    }
  }
}

export async function renderPdf(url: string, readySelector: string): Promise<Readable> {
  return envConfig.value(Environment.INTEGRATION_WORKER_URL)
    ? renderPdfViaIntegrationWorker(url, readySelector)
    : Readable.from([await renderPdfInBrowser(url, readySelector)]);
}
