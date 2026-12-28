import expect from "expect";
import { describe, it } from "mocha";
import { range } from "es-toolkit/compat";
import { PDFDocument, PDFName } from "pdf-lib";
import { BookletSize } from "../../../projects/ngx-ramblers/src/app/models/annual-review.model";
import { bookletPlan, dotsPerInch, finishedBooklet, pageCount, pagesByAnchor, photosThatFit, openedPdf } from "./booklet-pages";

const WIDTH = 436.5;
const HEIGHT = 612.3;

async function printed(pages: number): Promise<PDFDocument> {
  const document = await PDFDocument.create();
  range(pages).forEach(() => document.addPage([WIDTH, HEIGHT]));
  return document;
}

async function saved(document: PDFDocument): Promise<Buffer> {
  return Buffer.from(await document.save());
}

describe("booklet pages", () => {

  it("keeps the design as it is when the pages already fill whole sheets", async () => {
    expect(await bookletPlan(async () => 40)).toEqual({zoom: 1, pages: 40, target: 40});
  });

  it("saves a sheet when setting the text slightly smaller is enough, and no smaller than it needs", async () => {
    expect(await bookletPlan(async zoom => zoom === 1 ? 42 : 40)).toEqual({zoom: .96, pages: 40, target: 40});
    expect(await bookletPlan(async zoom => zoom > .95 ? 42 : 39)).toEqual({zoom: .92, pages: 39, target: 40});
  });

  it("keeps the text at its designed size when shrinking it would not save a sheet", async () => {
    expect(await bookletPlan(async () => 42)).toEqual({zoom: 1, pages: 42, target: 44});
  });

  it("fills spare pages with chapter photos, then closing photos when chapters would run over", async () => {
    const plan = {zoom: 1, pages: 42, target: 44};
    expect(await photosThatFit(plan, async photos => 42 + photos)).toEqual({chapterPhotos: 2, closingPhotos: 0});
    expect(await photosThatFit(plan, async photos => 41 + photos * 2)).toEqual({chapterPhotos: 1, closingPhotos: 1});
    expect(await photosThatFit(plan, async () => 50)).toEqual({chapterPhotos: 0, closingPhotos: 2});
  });

  it("gives the printers crop marks, bleed and whole sheets", async () => {
    const {pdf, pages} = await finishedBooklet(await saved(await printed(6)), {size: BookletSize.A5, forPrinters: true});
    const [page] = (await openedPdf(pdf)).getPages();
    const trim = page.getTrimBox();
    expect([pages, await pageCount(pdf)]).toEqual([8, 8]);
    expect([trim.width, trim.height].map(points => Math.round(points / 72 * 25.4))).toEqual([148, 210]);
    expect(page.getBleedBox()).toEqual({x: 0, y: 0, width: WIDTH, height: HEIGHT});
    expect(page.getMediaBox().width).toBeGreaterThan(WIDTH);
  });

  it("gives readers pages cut to size, without marks", async () => {
    const {pdf} = await finishedBooklet(await saved(await printed(4)), {size: BookletSize.A5, forPrinters: false});
    const [page] = (await openedPdf(pdf)).getPages();
    expect(page.getMediaBox()).toEqual(page.getTrimBox());
    expect(Math.round(page.getWidth() / 72 * 25.4)).toBe(148);
  });

  it("finds the page each story starts on", async () => {
    const document = await printed(3);
    const destination = document.context.obj([document.getPage(2).ref, "XYZ", 0, 0, 0]);
    document.catalog.set(PDFName.of("Dests"), document.context.obj({"story-one": destination}));
    expect(await pagesByAnchor(await saved(document))).toEqual({"story-one": 3});
  });

  it("measures how sharply a photo prints", () => {
    expect(dotsPerInch({width: 1200, height: 900}, {width: 384, height: 192})).toBe(300);
    expect(dotsPerInch({width: 600, height: 900}, {width: 384, height: 192})).toBe(150);
  });
});
