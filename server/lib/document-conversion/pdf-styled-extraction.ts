import * as crypto from "crypto";
import debug from "debug";
import sharp from "sharp";
import { envConfig } from "../env-config/env-config";

const debugLog = debug(envConfig.logNamespace("pdf-styled-extraction"));
debugLog.enabled = false;

interface StyledRun {
  text: string;
  fontName: string;
  size: number;
  x: number;
  width: number;
}

interface StyledLine {
  y: number;
  maxSize: number;
  runs: StyledRun[];
}

export interface ExtractedPdfImage {
  pageNumber: number;
  name: string;
  buffer: Buffer;
  width: number;
  height: number;
}

export interface StyledPdfExtraction {
  markdown: string;
  pageCount: number;
  images: ExtractedPdfImage[];
}

enum PdfOperator {
  SAVE = 10,
  RESTORE = 11,
  TRANSFORM = 12,
  PAINT_IMAGE = 85
}

interface PdfImagePosition {
  top: number;
  bottom: number;
}

interface PdfPageDetail {
  lines: StyledLine[];
  imagePositions: Map<string, PdfImagePosition>;
}

const MINIMUM_IMAGE_DIMENSION = 40;
const LETTERHEAD_ASPECT_RATIO = 3;
const LEAST_VARIED_PHOTO = 5;
const PARAGRAPH_GAP_RATIO = 1.3;
const FULL_LINE_RATIO = 0.94;
const MARKED_UP_LINE = /^(#|\||!\[| *- |\d+[.)] )/;
const FONT_SUBSET_PREFIX = /^[A-Z]{6}\+/;
const IMAGE_FURNITURE_PAGE_RATIO = 0.6;

function contentImages(imageResult: any, pageCount: number): ExtractedPdfImage[] {
  const extracted: ExtractedPdfImage[] = (imageResult?.pages || []).flatMap((page: any) => (page.images || [])
    .filter((image: any) => image?.data && image.width >= MINIMUM_IMAGE_DIMENSION && image.height >= MINIMUM_IMAGE_DIMENSION)
    .map((image: any) => ({
      pageNumber: page.num ?? page.pageNumber,
      name: image.name,
      buffer: Buffer.from(image.data),
      width: image.width,
      height: image.height
    })));
  const hashCounts = extracted.reduce((counts, image) => {
    const hash = crypto.createHash("md5").update(image.buffer.toString("base64")).digest("hex");
    counts.set(hash, (counts.get(hash) || 0) + 1);
    return counts;
  }, new Map<string, number>());
  const furnitureThreshold = Math.max(2, Math.ceil(pageCount * IMAGE_FURNITURE_PAGE_RATIO));
  return pageCount < 2 ? extracted : extracted.filter(image => {
    const hash = crypto.createHash("md5").update(image.buffer.toString("base64")).digest("hex");
    return (hashCounts.get(hash) || 0) < furnitureThreshold;
  });
}

const LINE_Y_TOLERANCE = 2;
const CELL_GAP = 12;
const TABLE_LINE_MINIMUM_CELLS = 3;
const TABLE_PAGE_LINE_RATIO = 0.12;
const TABLE_PAGE_MINIMUM_LINES = 3;
const RUN_GAP_FOR_SPACE = 1;
const RUN_GAP_FOR_SPACE_RATIO = 0.12;
const TITLE_SIZE_RATIO = 1.6;
const HEADING_SIZE_RATIO = 1.2;
const EMPHASIS_SIZE_RATIO_MIN = 0.9;
const EMPHASIS_SIZE_RATIO_MAX = 1.15;
const BULLET_OR_PUNCTUATION = /^[•▪◦‣·●○■□(),.;:|\-\s]*$/;
const LIST_MARKER = /^(?:\*\*)?([•▪◦‣·●○■□])(?:\*\*)?\s*(.*)$/;
const NESTED_LIST_MARKER = /[◦▪‣○□]/;

function multipliedMatrix(outer: number[], inner: number[]): number[] {
  return [
    outer[0] * inner[0] + outer[2] * inner[1],
    outer[1] * inner[0] + outer[3] * inner[1],
    outer[0] * inner[2] + outer[2] * inner[3],
    outer[1] * inner[2] + outer[3] * inner[3],
    outer[0] * inner[4] + outer[2] * inner[5] + outer[4],
    outer[1] * inner[4] + outer[3] * inner[5] + outer[5]
  ];
}

export function imagePositionsFrom(operators: {fnArray: number[]; argsArray: any[]}): Map<string, PdfImagePosition> {
  const identity = [1, 0, 0, 1, 0, 0];
  return (operators?.fnArray || []).reduce((state, operator, index) => {
    const current = state.matrices[state.matrices.length - 1] || identity;
    const operands = operators.argsArray[index];
    if (operator === PdfOperator.SAVE) {
      state.matrices.push(current);
    } else if (operator === PdfOperator.RESTORE) {
      state.matrices.pop();
    } else if (operator === PdfOperator.TRANSFORM) {
      state.matrices.splice(-1, 1, multipliedMatrix(current, Array.from(operands)));
    } else if (operator === PdfOperator.PAINT_IMAGE && operands?.[0]) {
      const edges = [current[5], current[5] + current[1] + current[3]];
      state.positions.set(operands[0], {top: Math.max(...edges), bottom: Math.min(...edges)});
    }
    return state;
  }, {matrices: [identity], positions: new Map<string, PdfImagePosition>()}).positions;
}

function itemsWithExplicitSpaces(items: any[]): any[] {
  return items
    .map((item, index) => {
      const previous = items[index - 1];
      const followsSpace = previous?.str?.length > 0 && previous.str.trim().length === 0 && previous.transform && previous.transform[5] === item.transform?.[5];
      return followsSpace && item.str?.trim().length > 0 && !item.str.startsWith(" ") ? {...item, str: ` ${item.str}`} : item;
    })
    .filter(item => item.str?.trim().length > 0);
}

async function pdfPageDetail(page: any): Promise<PdfPageDetail> {
  const textContent = await page.getTextContent();
  const operators = page.getOperatorList ? await page.getOperatorList().catch(error => {
    debugLog("reading page operators failed:", error);
    return null;
  }) : null;
  const typeface = (fontName: string): string => {
    const known = operators && page.commonObjs?.has(fontName) ? page.commonObjs.get(fontName)?.name : null;
    return known ? known.replace(FONT_SUBSET_PREFIX, "") : fontName;
  };
  return {
    lines: linesFromTextContent(textContent.items.map(item => ({...item, fontName: typeface(item.fontName)}))),
    imagePositions: imagePositionsFrom(operators)
  };
}

function usualLineGap(lines: StyledLine[]): number {
  const gaps = lines.slice(1).map((line, index) => lines[index].y - line.y).sort((first, second) => first - second);
  return gaps[Math.floor((gaps.length - 1) / 4)] || 0;
}

function rightEdge(line: StyledLine): number {
  return Math.max(...line.runs.map(run => run.x + run.width));
}

function reachesRightMargin(line: StyledLine, lines: StyledLine[]): boolean {
  const left = Math.min(...lines.map(item => item.runs[0].x));
  const right = Math.max(...lines.map(rightEdge));
  return right > left && rightEdge(line) - left >= (right - left) * FULL_LINE_RATIO;
}

async function drawnRatherThanPhotographed(image: ExtractedPdfImage): Promise<boolean> {
  try {
    return (await sharp(image.buffer).stats()).entropy < LEAST_VARIED_PHOTO;
  } catch (error) {
    debugLog("reading image detail failed:", error);
    return false;
  }
}

function placedAsLetterhead(image: ExtractedPdfImage, position: PdfImagePosition | undefined, lines: StyledLine[]): boolean {
  return image.pageNumber === 1 && !!position && lines.length > 0 && position.bottom >= lines[0].y && image.width >= image.height * LETTERHEAD_ASPECT_RATIO;
}

function linesFromTextContent(items: any[]): StyledLine[] {
  const lines = itemsWithExplicitSpaces(items)
    .reduce((accumulated: StyledLine[], item: any) => {
      const y = item.transform[5];
      const run: StyledRun = {
        text: item.str,
        fontName: item.fontName,
        size: item.height || Math.abs(item.transform[3]),
        x: item.transform[4],
        width: item.width || 0
      };
      const line = accumulated.find(existing => Math.abs(existing.y - y) <= Math.max(LINE_Y_TOLERANCE, 0.4 * Math.max(run.size, existing.maxSize)));
      if (line) {
        line.runs.push(run);
        line.maxSize = Math.max(line.maxSize, run.size);
      } else {
        accumulated.push({y, maxSize: run.size, runs: [run]});
      }
      return accumulated;
    }, []);
  return lines
    .map(line => ({...line, runs: line.runs.sort((first, second) => first.x - second.x)}))
    .sort((first, second) => second.y - first.y);
}

function dominantBodyStyle(lines: StyledLine[][]): { fontName: string; size: number } {
  const characterCounts = new Map<string, number>();
  lines.flat().forEach(line => line.runs.forEach(run => {
    const key = `${run.fontName}|${Math.round(run.size * 2) / 2}`;
    characterCounts.set(key, (characterCounts.get(key) || 0) + run.text.length);
  }));
  const dominant = Array.from(characterCounts.entries()).sort((first, second) => second[1] - first[1])[0];
  if (dominant) {
    const [fontName, size] = dominant[0].split("|");
    return {fontName, size: Number(size)};
  } else {
    return {fontName: "", size: 0};
  }
}

const SUPERSCRIPT_SIZE_RATIO = 0.8;

function lineText(line: StyledLine, isEmphasis: (run: StyledRun) => boolean, bodySize = 0): string {
  const segments = line.runs.reduce((accumulated: { text: string; emphasis: boolean; endX: number }[], run) => {
    const previous = accumulated.length > 0 ? accumulated[accumulated.length - 1] : null;
    const gap = previous ? run.x - previous.endX : 0;
    const spacer = previous && gap > Math.max(RUN_GAP_FOR_SPACE, run.size * RUN_GAP_FOR_SPACE_RATIO) && !previous.text.endsWith(" ") && !run.text.startsWith(" ") ? " " : "";
    const superscript = bodySize > 0 && run.size < bodySize * SUPERSCRIPT_SIZE_RATIO;
    const emphasis = superscript && previous ? previous.emphasis : isEmphasis(run);
    if (previous && previous.emphasis === emphasis) {
      previous.text = `${previous.text}${spacer}${run.text}`;
      previous.endX = run.x + run.width;
      return accumulated;
    } else {
      return [...accumulated, {text: `${spacer}${run.text}`, emphasis, endX: run.x + run.width}];
    }
  }, []);
  return segments
    .map(segment => {
      const trimmed = segment.text.trim();
      const leading = segment.text.startsWith(" ") ? " " : "";
      const trailing = segment.text.endsWith(" ") ? " " : "";
      const punctuationOnly = BULLET_OR_PUNCTUATION.test(trimmed);
      return segment.emphasis && trimmed.length > 0 && !punctuationOnly ? `${leading}**${trimmed}**${trailing}` : segment.text;
    })
    .join("")
    .replace(/ {2,}/g, " ")
    .trim();
}

function asListLine(text: string): string {
  const marker = text.match(LIST_MARKER);
  if (marker) {
    const prefix = NESTED_LIST_MARKER.test(marker[1]) ? "  - " : "- ";
    return `${prefix}${marker[2]}`;
  } else {
    return text;
  }
}

function cellCount(line: StyledLine): number {
  return line.runs.reduce((accumulated: { cells: number; lastEnd: number }, run) => ({
    cells: accumulated.cells + (run.x - accumulated.lastEnd > CELL_GAP ? 1 : 0),
    lastEnd: run.x + run.width
  }), {cells: 1, lastEnd: line.runs[0] ? line.runs[0].x + line.runs[0].width : 0}).cells;
}

interface LineCell {
  x: number;
  endX: number;
  runs: StyledRun[];
}

interface CellFragment {
  line: StyledLine;
}

interface BorderlessTable {
  start: number;
  end: number;
  rows: CellFragment[][][];
}

const COLUMN_TOLERANCE = 3;
const TABLE_ROW_GAP_RATIO = 1.8;
const TABLE_CELL_BREAK_GAP_RATIO = 1.4;
const TABLE_END_GAP_RATIO = 1.5;
const SENTENCE_END = /[.!?]$/;
const BORDERLESS_TABLE_MINIMUM_BODY_ROWS = 2;
const CLAUSE_NUMBER = /^\(?([0-9]+(\.[0-9]+)*|[a-z]|[ivx]+)[.)]?$/i;

function lineCells(line: StyledLine): LineCell[] {
  return line.runs.reduce((cells: LineCell[], run) => {
    const previous = cells.length > 0 ? cells[cells.length - 1] : null;
    if (previous && run.x - previous.endX <= CELL_GAP) {
      return [...cells.slice(0, -1), {x: previous.x, endX: Math.max(previous.endX, run.x + run.width), runs: [...previous.runs, run]}];
    } else {
      return [...cells, {x: run.x, endX: run.x + run.width, runs: [run]}];
    }
  }, []);
}

function columnIndex(cell: LineCell, columns: number[]): number {
  return columns.findIndex(column => Math.abs(cell.x - column) <= COLUMN_TOLERANCE);
}

function fitsColumns(line: StyledLine, columns: number[]): boolean {
  return lineCells(line).every(cell => {
    const index = columnIndex(cell, columns);
    const nextColumn = index >= 0 && index < columns.length - 1 ? columns[index + 1] : Number.POSITIVE_INFINITY;
    return index >= 0 && cell.endX < nextColumn;
  });
}

function isTableHeaderLine(line: StyledLine, bodyFontName: string): boolean {
  return lineCells(line).length >= 2 && line.runs.every(run => run.fontName !== bodyFontName);
}

function tableRows(lines: StyledLine[], columns: number[]): CellFragment[][][] {
  const emptyRow = (): CellFragment[][] => columns.map(() => []);
  return lines.reduce((rows: CellFragment[][][], line, index) => {
    const cells = lineCells(line).map(cell => ({cell, column: columnIndex(cell, columns)}));
    const gapAbove = index > 0 ? lines[index - 1].y - line.y : 0;
    const startsRow = index === 0 || (cells.some(entry => entry.column === 0) && gapAbove > TABLE_ROW_GAP_RATIO * line.maxSize);
    const current = startsRow ? emptyRow() : rows[rows.length - 1];
    const updated = current.map((fragments, column) => [
      ...fragments,
      ...cells.filter(entry => entry.column === column).map(entry => ({line: {y: line.y, maxSize: line.maxSize, runs: entry.cell.runs}}))
    ]);
    return startsRow ? [...rows, updated] : [...rows.slice(0, -1), updated];
  }, []);
}

function numberedClauses(rows: CellFragment[][][]): boolean {
  return rows.every(row => CLAUSE_NUMBER.test(row[0].map(fragment => fragment.line.runs.map(run => run.text).join("")).join("").replace(/\s+/g, "")));
}

function startsParagraphAfterTable(lines: StyledLine[], index: number, tableStart: number, columns: number[]): boolean {
  const line = lines[index];
  const cells = lineCells(line);
  const gapAbove = lines[index - 1].y - line.y;
  const tableGaps = lines.slice(tableStart + 1, index).map((tableLine, offset) => lines[tableStart + offset].y - tableLine.y);
  const widestTableGap = tableGaps.length > 0 ? Math.max(...tableGaps) : null;
  const onlyFirstColumn = cells.length === 1 && columnIndex(cells[0], columns) === 0;
  const startsRow = gapAbove > TABLE_ROW_GAP_RATIO * line.maxSize;
  const endsSentence = SENTENCE_END.test(cells[0]?.runs.map(run => run.text).join("").trim() ?? "");
  const paragraphGap = widestTableGap !== null && gapAbove > TABLE_END_GAP_RATIO * widestTableGap;
  return onlyFirstColumn && startsRow && (endsSentence || paragraphGap);
}

function borderlessTables(lines: StyledLine[], bodyFontName: string): BorderlessTable[] {
  return lines.reduce((tables: BorderlessTable[], line, start) => {
    const covered = tables.some(table => start >= table.start && start < table.end);
    const columns = !covered && isTableHeaderLine(line, bodyFontName) ? lineCells(line).map(cell => cell.x) : [];
    const firstMisfit = columns.length > 0
      ? lines.slice(start + 1).findIndex((candidate, offset) => !fitsColumns(candidate, columns) || startsParagraphAfterTable(lines, start + 1 + offset, start, columns))
      : -1;
    const end = columns.length === 0 ? start : firstMisfit === -1 ? lines.length : start + 1 + firstMisfit;
    const rows = columns.length > 0 ? tableRows(lines.slice(start, end), columns) : [];
    return rows.length - 1 >= BORDERLESS_TABLE_MINIMUM_BODY_ROWS && !numberedClauses(rows) ? [...tables, {start, end, rows}] : tables;
  }, []);
}

function tableCellMarkdown(fragments: CellFragment[], render: (line: StyledLine) => string): string {
  return fragments.reduce((text: string, fragment, index) => {
    const content = render(fragment.line);
    const gapAbove = index > 0 ? fragments[index - 1].line.y - fragment.line.y : 0;
    const separator = index === 0 ? "" : gapAbove > TABLE_CELL_BREAK_GAP_RATIO * fragment.line.maxSize ? "<br>" : " ";
    return `${text}${separator}${content}`;
  }, "").replace(/\|/g, "\\|");
}

function borderlessTableMarkdown(table: BorderlessTable, renderHeader: (line: StyledLine) => string, renderBody: (line: StyledLine) => string): string {
  const [header, ...body] = table.rows;
  const markdownRow = (row: CellFragment[][], render: (line: StyledLine) => string) => `| ${row.map(fragments => tableCellMarkdown(fragments, render)).join(" | ")} |`;
  return [
    markdownRow(header, renderHeader),
    `| ${header.map(() => "---").join(" | ")} |`,
    ...body.map(row => markdownRow(row, renderBody))
  ].join("\n");
}

function isTablePage(lines: StyledLine[]): boolean {
  const tableLines = lines.filter(line => cellCount(line) >= TABLE_LINE_MINIMUM_CELLS).length;
  return tableLines >= TABLE_PAGE_MINIMUM_LINES && lines.length > 0 && tableLines / lines.length >= TABLE_PAGE_LINE_RATIO;
}

export async function extractStyledPdfMarkdown(buffer: Buffer, includeImages = true): Promise<StyledPdfExtraction> {
  const { PDFParse } = await import("pdf-parse");
  const parser = new PDFParse({data: new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength)});
  try {
    await parser.getInfo();
    const pdfDocument = (parser as any).doc;
    const pageNumbers = Array.from({length: pdfDocument.numPages}, (item, index) => index + 1);
    const pageDetails: PdfPageDetail[] = [];
    for (const pageNumber of pageNumbers) {
      pageDetails.push(await pdfPageDetail(await pdfDocument.getPage(pageNumber)));
    }
    const pageLines = pageDetails.map(detail => detail.lines);
    const imageResult: any = includeImages ? await parser.getImage({imageBuffer: true}).catch(error => {
      debugLog("image extraction failed:", error);
      return null;
    }) : null;
    const imagePosition = (image: ExtractedPdfImage) => pageDetails[image.pageNumber - 1]?.imagePositions.get(image.name);
    const candidateImages = contentImages(imageResult, pdfDocument.numPages);
    const letterheads = await Promise.all(candidateImages.map(async image => placedAsLetterhead(image, imagePosition(image), pageLines[image.pageNumber - 1] || []) && await drawnRatherThanPhotographed(image)));
    const images = candidateImages.filter((image, index) => !letterheads[index]);
    const tablePageNumbers = includeImages ? pageLines
      .map((lines, index) => ({lines, pageNumber: index + 1}))
      .filter(page => isTablePage(page.lines))
      .map(page => page.pageNumber) : [];
    if (tablePageNumbers.length > 0) {
      const screenshots: any = await parser.getScreenshot({partial: tablePageNumbers, scale: 2, imageBuffer: true}).catch(error => {
        debugLog("table page screenshot failed:", error);
        return null;
      });
      (screenshots?.pages || []).forEach((page: any) => {
        const pageNumber = page.num ?? page.pageNumber;
        const data = page.images?.[0]?.data || page.data;
        if (data) {
          images.push({pageNumber, name: `table-page-${pageNumber}`, buffer: Buffer.from(data), width: 0, height: 0});
        }
      });
    }
    const body = dominantBodyStyle(pageLines);
    debugLog("dominant body style:", body);
    const isEmphasis = (run: StyledRun) => run.fontName !== body.fontName
      && !BULLET_OR_PUNCTUATION.test(run.text.trim())
      && run.size >= body.size * EMPHASIS_SIZE_RATIO_MIN
      && run.size <= body.size * EMPHASIS_SIZE_RATIO_MAX;
    const headingSizes = pageLines.flat()
      .map(line => line.maxSize)
      .filter(size => body.size > 0 && size >= body.size * HEADING_SIZE_RATIO);
    const titleSize = headingSizes.length > 0 ? Math.max(...headingSizes) : 0;
    const markdown = pageLines
      .map((lines, pageIndex) => {
        if (tablePageNumbers.includes(pageIndex + 1)) {
          return `![](pdf-image:table-page-${pageIndex + 1})`;
        }
        const tables = borderlessTables(lines, body.fontName);
        const imagesOnPage = images.filter(image => image.pageNumber === pageIndex + 1);
        const lineAfter = (image: ExtractedPdfImage): number => {
          const position = imagePosition(image);
          return position ? lines.findIndex(line => line.y < (position.top + position.bottom) / 2) : -1;
        };
        const imageLines = (placed: ExtractedPdfImage[]) => placed.map(image => `![](pdf-image:${image.name})`);
        const paragraphGap = usualLineGap(lines) * PARAGRAPH_GAP_RATIO;
        const hasParagraphGaps = lines.slice(1).some((line, index) => lines[index].y - line.y > paragraphGap);
        const pageText = lines
          .map((line, lineIndex) => {
            const table = tables.find(candidate => lineIndex >= candidate.start && lineIndex < candidate.end);
            const plain = lineText(line, () => false);
            if (table) {
              return lineIndex === table.start ? borderlessTableMarkdown(table, cellLine => lineText(cellLine, () => false), cellLine => lineText(cellLine, isEmphasis, body.size)) : null;
            } else if (titleSize > 0 && line.maxSize >= titleSize * 0.92 && titleSize >= body.size * TITLE_SIZE_RATIO) {
              return `# ${plain}`;
            } else if (body.size > 0 && line.maxSize >= body.size * HEADING_SIZE_RATIO) {
              return `## ${plain}`;
            } else {
              return asListLine(lineText(line, isEmphasis, body.size));
            }
          })
          .reduce((output: string[], text, lineIndex) => {
            const previousLine = lineIndex > 0 ? lines[lineIndex - 1] : pageLines[pageIndex - 1]?.[pageLines[pageIndex - 1].length - 1];
            const previousPage = lineIndex > 0 ? lines : pageLines[pageIndex - 1] || [];
            const startsParagraph = lineIndex > 0 ? previousLine.y - lines[lineIndex].y > paragraphGap : !!previousLine && !reachesRightMargin(previousLine, previousPage);
            const placed = imageLines(imagesOnPage.filter(image => lineAfter(image) === lineIndex));
            const previousText = output[output.length - 1];
            const samePassage = hasParagraphGaps && lineIndex > 0 && !startsParagraph && !placed.length && !!previousText && !!text
              && !MARKED_UP_LINE.test(previousText) && !MARKED_UP_LINE.test(text) && reachesRightMargin(previousLine, lines);
            if (text === null) {
              return [...output, ...placed];
            } else if (samePassage) {
              return [...output.slice(0, -1), /[A-Za-z0-9]-$/.test(previousText) ? `${previousText}${text}` : `${previousText} ${text}`];
            } else {
              return [...output, ...placed, ...(startsParagraph ? [""] : []), text];
            }
          }, [])
          .join("\n");
        const pageImages = imageLines(imagesOnPage.filter(image => lineAfter(image) === -1)).join("\n");
        return pageImages.length > 0 ? `${pageText}\n${pageImages}` : pageText;
      })
      .join("\n");
    const placedImages = images.filter(image => !tablePageNumbers.includes(image.pageNumber) || image.name.startsWith("table-page-"));
    return {markdown, pageCount: pdfDocument.numPages, images: placedImages};
  } finally {
    await parser.destroy();
  }
}
