import expect from "expect";
import { afterEach, beforeEach, describe, it } from "mocha";
import { Request, Response as ExpressResponse } from "express";
import { chromium } from "playwright";
import sharp from "sharp";
import sinon from "sinon";
import { isString, values } from "es-toolkit/compat";
import { envConfig } from "../env-config/env-config";
import { Environment } from "../../../projects/ngx-ramblers/src/app/models/environment.model";
import { streamToBuffer } from "../aws/aws-controllers";
import { BookletSize } from "../../../projects/ngx-ramblers/src/app/models/annual-review.model";
import { PDF_FAILURE_MESSAGES, PdfFailure } from "../models/pdf-render.model";
import { answerPageRequest, printersPhoto, renderPdf, renderPdfInBrowser } from "../shared/pdf-renderer";
import { renderPdfForSite } from "./integration-worker-pdf-controllers";
import { signedJsonHeaders } from "./integration-worker-crypto";

const workerUrl = "https://worker.example.org.uk";
const sharedSecret = "test-secret";
const site = "https://group.example.org.uk";
const pageUrl = `${site}/annual-review/preview/token?print=true`;
const readySelector = "[data-ready]";

async function workerReply(body: object, headers: Record<string, string>): Promise<{status: number; body: any}> {
  const status = sinon.stub().returnsThis();
  const type = sinon.stub().returnsThis();
  const send = sinon.spy();
  const json = sinon.spy();
  await renderPdfForSite({body, headers} as unknown as Request, {status, type, send, json} as unknown as ExpressResponse);
  return {status: status.called ? status.firstCall.args[0] : 200, body: (send.called ? send : json).firstCall.args[0]};
}

function requestFor(url: string, resourceType: string, response: object | null = null) {
  return {
    request: () => ({url: () => url, resourceType: () => resourceType}),
    continue: sinon.stub(),
    abort: sinon.stub(),
    fulfill: sinon.stub(),
    fetch: sinon.stub().resolves(response)
  };
}

describe("PDFs created by the integration worker", () => {
  const page = {
    route: sinon.stub(),
    emulateMedia: sinon.stub(),
    goto: sinon.stub(),
    waitForSelector: sinon.stub(),
    evaluate: sinon.stub(),
    pdf: sinon.stub()
  };
  const browser = {newPage: sinon.stub(), close: sinon.stub()};
  const worker = {reachable: true, calls: [] as string[]};
  const sandbox = sinon.createSandbox();

  beforeEach(() => {
    worker.reachable = true;
    worker.calls = [];
    [page.route, page.emulateMedia, page.goto, page.waitForSelector, browser.close].forEach((stub: sinon.SinonStub) => stub.resolves(null));
    page.evaluate.resolves([]);
    page.pdf.resolves(Buffer.from("%PDF-test"));
    browser.newPage.resolves(page);
    const settings = {[Environment.INTEGRATION_WORKER_URL]: `${workerUrl}/`, [Environment.INTEGRATION_WORKER_SHARED_SECRET]: sharedSecret};
    sandbox.stub(envConfig, "value").callsFake((key: Environment) => settings[key] || "");
    sandbox.stub(chromium, "launch").resolves(browser as any);
    sandbox.stub(global, "fetch").callsFake(async (url, options) => {
      worker.calls.push(url.toString());
      if (worker.reachable) {
        const reply = await workerReply(JSON.parse(options.body as string), options.headers as Record<string, string>);
        return new Response(Buffer.isBuffer(reply.body) || isString(reply.body) ? new Uint8Array(reply.body as Buffer) : JSON.stringify(reply.body), {status: reply.status});
      } else {
        throw new Error("connection refused");
      }
    });
  });

  afterEach(() => {
    sandbox.restore();
    [...values(page), ...values(browser)].forEach((stub: sinon.SinonStub) => stub.reset());
  });

  it("streams the same PDF back to the site that the worker printed from its page", async () => {
    const pdf = await streamToBuffer((await renderPdf(pageUrl, readySelector)).pdf);
    expect(pdf.toString()).toBe("%PDF-test");
    expect(worker.calls).toEqual([`${workerUrl}/api/integration-worker/pdf/render`]);
    expect(page.goto.firstCall.args[0]).toBe(pageUrl);
    expect(page.waitForSelector.firstCall.args[0]).toBe(readySelector);
    expect(browser.close.callCount).toBe(1);
  });

  it("closes the browser and gives up when a photo never finishes loading", async () => {
    page.evaluate.returns(new Promise(() => null));
    await expect(renderPdfInBrowser(pageUrl, readySelector, null, 20)).rejects.toThrow(PDF_FAILURE_MESSAGES[PdfFailure.TOO_LONG]);
    expect(browser.close.callCount).toBe(1);
    page.evaluate.resolves([]);
    await expect(renderPdfInBrowser(pageUrl, readySelector)).resolves.toBeTruthy();
  });

  it("does not create a PDF with photos missing, and tells the site which sections they are in", async () => {
    page.evaluate.resolves(["Hillside Group", "the front page"]);
    await expect(renderPdf(pageUrl, readySelector)).rejects.toThrow(`${PDF_FAILURE_MESSAGES[PdfFailure.PHOTOS_MISSING]} Look in: Hillside Group, the front page.`);
    expect(page.pdf.callCount).toBe(0);
    expect(browser.close.callCount).toBe(1);
  });

  it("creates one PDF at a time", async () => {
    const loading = {finish: (): void => null};
    page.evaluate.returns(new Promise<string[]>(resolve => loading.finish = () => resolve([])));
    const first = renderPdfInBrowser(pageUrl, readySelector);
    await expect(renderPdf(pageUrl, readySelector)).rejects.toThrow(PDF_FAILURE_MESSAGES[PdfFailure.BUSY]);
    await new Promise(resolve => setImmediate(resolve));
    loading.finish();
    await first;
  });

  it("tells the site when the page could not be opened, without passing on private details, and closes the browser", async () => {
    page.goto.rejects(new Error(`could not open ${pageUrl}`));
    await expect(renderPdf(pageUrl, readySelector)).rejects.toThrow(PDF_FAILURE_MESSAGES[PdfFailure.FAILED]);
    expect(browser.close.callCount).toBe(1);
  });

  it("says when the worker cannot be reached", async () => {
    worker.reachable = false;
    await expect(renderPdf(pageUrl, readySelector)).rejects.toThrow(PDF_FAILURE_MESSAGES[PdfFailure.UNREACHABLE]);
  });

  it("refuses unsigned requests, and signed requests without a web page to print", async () => {
    expect((await workerReply({url: pageUrl, readySelector}, {})).status).toBe(401);
    const statuses = await Promise.all([{readySelector}, {url: "file:///etc/hosts", readySelector}].map(body =>
      workerReply(body, signedJsonHeaders(JSON.stringify(body), sharedSecret)).then(reply => reply.status)));
    expect(statuses).toEqual([400, 400]);
    expect(browser.newPage.callCount).toBe(0);
  });

  it("only loads the site's own addresses, and does not follow them elsewhere", async () => {
    const elsewhere = requestFor("http://10.0.0.1/private", "image");
    await answerPageRequest(elsewhere as any, site);
    expect([elsewhere.abort.callCount, elsewhere.fetch.callCount]).toEqual([1, 0]);
    const script = requestFor(`${site}/main.js`, "script");
    await answerPageRequest(script as any, site);
    expect(script.continue.callCount).toBe(1);
    const redirected = requestFor(`${site}/moved.jpeg`, "image", {ok: () => false});
    await answerPageRequest(redirected as any, site);
    expect(redirected.fetch.firstCall.args[0]).toEqual({maxRedirects: 0});
    expect(redirected.abort.callCount).toBe(1);
  });

  it("asks for the PDF service to be updated when it does not know how to make booklets", async () => {
    await expect(renderPdf(pageUrl, readySelector)).resolves.toMatchObject({summary: null});
    sandbox.restore();
    sandbox.stub(envConfig, "value").callsFake((key: Environment) => key === Environment.INTEGRATION_WORKER_URL ? workerUrl : sharedSecret);
    sandbox.stub(global, "fetch").resolves(new Response("%PDF-plain", {status: 200}));
    await expect(renderPdf(pageUrl, readySelector, {size: BookletSize.A5, forPrinters: true})).rejects.toThrow(PDF_FAILURE_MESSAGES[PdfFailure.OUT_OF_DATE]);
  });

  it("prints photos for the printers at 300 dots per inch, and never enlarges them", async () => {
    const large = await sharp({create: {width: 4000, height: 2000, channels: 3, background: "#336699"}}).jpeg().toBuffer();
    const printed = {path: "/photo.jpeg", place: "Front page", caption: "", width: 384, height: 192};
    const usual = await sharp(await printersPhoto(large, printed)).metadata();
    const huge = await sharp(await printersPhoto(large, {...printed, width: 3840, height: 1920})).metadata();
    expect([usual.width, usual.height, huge.width]).toEqual([1200, 600, 4000]);
  });

  it("prints a smaller copy of a large photo", async () => {
    const large = await sharp({create: {width: 2560, height: 1280, channels: 3, background: "#336699"}}).jpeg().toBuffer();
    const photo = requestFor(`${site}/photo.jpeg`, "image", {ok: () => true, headers: () => ({"content-type": "image/jpeg"}), body: async () => large});
    await answerPageRequest(photo as any, site);
    const printed = await sharp(photo.fulfill.firstCall.args[0].body).metadata();
    expect([printed.width, printed.height]).toEqual([1600, 800]);
  });
});
