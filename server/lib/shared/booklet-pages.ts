import { isArray, max, min, range } from "es-toolkit/compat";
import { PDFDocument, PDFName, PDFPage, rgb } from "pdf-lib";
import { BookletPhotoPages, BookletPlan, BookletRequest } from "../models/booklet.model";

export const PAGES_PER_SHEET = 4;
const MOST_COMPACT = .92;
const POINTS_PER_MILLIMETRE = 72 / 25.4;
const BLEED = 3 * POINTS_PER_MILLIMETRE;
const MARK_GAP = POINTS_PER_MILLIMETRE;
const MARK_LENGTH = 5 * POINTS_PER_MILLIMETRE;
const MARK_AREA = 8 * POINTS_PER_MILLIMETRE;

export async function bookletPlan(pagesAt: (zoom: number) => Promise<number>): Promise<BookletPlan> {
  const natural = await pagesAt(1);
  const fewer = Math.floor(natural / PAGES_PER_SHEET) * PAGES_PER_SHEET;
  const asDesigned: BookletPlan = {zoom: 1, pages: natural, target: Math.ceil(natural / PAGES_PER_SHEET) * PAGES_PER_SHEET};
  if (natural === fewer || fewer === 0) {
    return asDesigned;
  } else {
    const compact = await pagesAt(MOST_COMPACT);
    if (compact > fewer) {
      return asDesigned;
    } else {
      const middle = (1 + MOST_COMPACT) / 2;
      const middlePages = await pagesAt(middle);
      return middlePages <= fewer ? {zoom: middle, pages: middlePages, target: fewer} : {zoom: MOST_COMPACT, pages: compact, target: fewer};
    }
  }
}

export async function photosThatFit(plan: BookletPlan, pagesWith: (photos: number) => Promise<number>, wanted = plan.target - plan.pages): Promise<BookletPhotoPages> {
  if (wanted <= 0) {
    return {chapterPhotos: 0, closingPhotos: plan.target - plan.pages};
  } else {
    const pages = await pagesWith(wanted);
    return pages <= plan.target ? {chapterPhotos: wanted, closingPhotos: plan.target - pages} : photosThatFit(plan, pagesWith, wanted - 1);
  }
}

export async function openedPdf(pdf: Buffer): Promise<PDFDocument> {
  return PDFDocument.load(new Uint8Array(pdf.buffer, pdf.byteOffset, pdf.byteLength));
}

export async function pageCount(pdf: Buffer): Promise<number> {
  return (await openedPdf(pdf)).getPageCount();
}

export async function pagesByAnchor(pdf: Buffer): Promise<Record<string, number>> {
  const document = await openedPdf(pdf);
  const positions = new Map(document.getPages().map((page, index) => [page.ref.toString(), index + 1]));
  const anchors = document.catalog.lookup(PDFName.of("Dests")) as any;
  return Object.fromEntries((anchors?.entries?.() || []).map(([name, destination]) => {
    const place = document.context.lookup(destination) as any;
    const target = isArray(place?.array) ? place.array[0] : null;
    return [name.decodeText(), positions.get(target?.toString()) || null];
  }));
}

function cropMarks(page: PDFPage, width: number, height: number): void {
  const horizontal = [BLEED, height - BLEED].flatMap(y => [
    {start: {x: -MARK_GAP - MARK_LENGTH, y}, end: {x: -MARK_GAP, y}},
    {start: {x: width + MARK_GAP, y}, end: {x: width + MARK_GAP + MARK_LENGTH, y}}
  ]);
  const vertical = [BLEED, width - BLEED].flatMap(x => [
    {start: {x, y: -MARK_GAP - MARK_LENGTH}, end: {x, y: -MARK_GAP}},
    {start: {x, y: height + MARK_GAP}, end: {x, y: height + MARK_GAP + MARK_LENGTH}}
  ]);
  [...horizontal, ...vertical].forEach(line => page.drawLine({...line, thickness: .25, color: rgb(0, 0, 0)}));
}

export async function finishedBooklet(pdf: Buffer, request: BookletRequest): Promise<{pdf: Buffer; pages: number}> {
  const document = await openedPdf(pdf);
  const printed = document.getPageCount();
  const {width, height} = document.getPage(0).getSize();
  const pages = Math.ceil(printed / PAGES_PER_SHEET) * PAGES_PER_SHEET;
  range(pages - printed).forEach(() => document.insertPage(max([document.getPageCount() - 1, 0]), [width, height]));
  document.getPages().forEach(page => {
    const trim: [number, number, number, number] = [BLEED, BLEED, width - 2 * BLEED, height - 2 * BLEED];
    if (request.forPrinters) {
      const marked: [number, number, number, number] = [-MARK_AREA, -MARK_AREA, width + 2 * MARK_AREA, height + 2 * MARK_AREA];
      page.node.delete(PDFName.of("Annots"));
      page.setMediaBox(...marked);
      page.setCropBox(...marked);
      page.setBleedBox(0, 0, width, height);
      cropMarks(page, width, height);
    } else {
      page.setMediaBox(...trim);
      page.setCropBox(...trim);
      page.setBleedBox(...trim);
    }
    page.setTrimBox(...trim);
  });
  return {pdf: Buffer.from(await document.save()), pages};
}

export function dotsPerInch(original: {width: number; height: number}, printed: {width: number; height: number}): number {
  const inches = {width: printed.width / 96, height: printed.height / 96};
  return Math.round(min([original.width / inches.width, original.height / inches.height]) || 0);
}
