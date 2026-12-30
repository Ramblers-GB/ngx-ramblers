import sharp from "sharp";
import { PageContent, PageContentColumn, PageContentRow, PageContentType } from "../../../projects/ngx-ramblers/src/app/models/content-text.model";
import { fetchPublicSiteDocument } from "./public-site-fetch";
import { REGISTRATION_IMAGE_MAXIMUM_HEIGHT } from "./registration-page-finish";

const PAGE_WIDTH = 1116;
const COLUMN_WIDTH = PAGE_WIDTH / 12;
const COLUMN_GAP = 24;
const NARROWEST_BANNER_SHAPE = 2.2;
const HALF_WIDTH_COLUMNS = 6;
const ROW_SPACING = 3;
const UPPER_PART_OF_PHOTO = {x: 50, y: 20, zoom: 1};

export type PhotoShape = (imageSource: string) => Promise<number | null>;

export async function photoShapeFromSource(imageSource: string): Promise<number | null> {
  try {
    const {width, height, orientation} = await sharp(await fetchPublicSiteDocument(imageSource, true)).metadata();
    return !width || !height ? null : orientation >= 5 ? height / width : width / height;
  } catch (error) {
    return null;
  }
}

function photosIn(rows: PageContentRow[]): string[] {
  return (rows || []).flatMap(row => [PageContentType.TEXT, PageContentType.ACTION_BUTTONS].includes(row.type)
    ? (row.columns || []).flatMap(column => [column.imageSource, ...photosIn(column.rows)]) : []).filter(source => /^https?:/i.test(source || ""));
}

function onlyColumn(row: PageContentRow): PageContentColumn | null {
  return row?.type === PageContentType.TEXT && row.columns?.length === 1 && !row.columns[0].rows?.length && !row.columns[0].youtubeId ? row.columns[0] : null;
}

function withPortraitsShowingTheirUpperPart(row: PageContentRow, shapes: Map<string, number>): PageContentRow {
  return [PageContentType.TEXT, PageContentType.ACTION_BUTTONS].includes(row.type) ? {
    ...row,
    columns: (row.columns || []).map(column => shapes.get(column.imageSource) < 1 ? {...column, imageFocalPoint: column.imageFocalPoint || UPPER_PART_OF_PHOTO} : column)
  } : row;
}

function besideText(photo: PageContentColumn, textRow: PageContentRow, shape: number): PageContentRow {
  const imageHeight = Math.min(REGISTRATION_IMAGE_MAXIMUM_HEIGHT, Math.round((HALF_WIDTH_COLUMNS * COLUMN_WIDTH - COLUMN_GAP) / shape));
  return {...textRow, maxColumns: 2, showSwiper: false, columns: [{...textRow.columns[0], columns: HALF_WIDTH_COLUMNS}, {...photo, columns: HALF_WIDTH_COLUMNS, imageHeight, imageBorderRadius: photo.imageBorderRadius || 6}]};
}

export function framedRows(rows: PageContentRow[], shapes: Map<string, number>): PageContentRow[] {
  return (rows || []).reduce((framed, row) => {
    const previous = framed[framed.length - 1];
    const photo = onlyColumn(previous);
    const text = onlyColumn(row);
    const shape = shapes.get(photo?.imageSource);
    const photoAlone = photo?.imageSource && !(photo.contentText || "").trim();
    if (photoAlone && shape && shape < NARROWEST_BANNER_SHAPE && text?.contentText && !text.imageSource) {
      return [...framed.slice(0, -1), besideText(photo, row, shape)];
    } else {
      return [...framed, row];
    }
  }, [] as PageContentRow[]).map(row => withPortraitsShowingTheirUpperPart(row, shapes));
}

function withHeadingInItsOwnRow(row: PageContentRow): PageContentRow[] {
  const columns = row.type === PageContentType.TEXT ? row.columns || [] : [];
  const headed = columns.filter(column => /^#{1,6}[ \t]+\S/.test((column.contentText || "").trim()));
  const [, heading, text] = headed.length === 1 && columns.length > 1 ? headed[0].contentText.trim().match(/^(#{1,6}[ \t]+[^\n]+)\n*([\s\S]*)$/) : [];
  return heading && text ? [
    {type: PageContentType.TEXT, maxColumns: 1, showSwiper: false, columns: [{columns: 12, accessLevel: headed[0].accessLevel, contentText: heading}]},
    {...row, columns: columns.map(column => column === headed[0] ? {...column, contentText: text} : column)}
  ] : [row];
}

function showsPhotosVideosOrCards(row: PageContentRow): boolean {
  return row.type !== PageContentType.TEXT || (row.columns || []).length > 1 || (row.columns || []).some(column => column.imageSource || column.youtubeId || column.rows?.length);
}

export function spacedRows(rows: PageContentRow[]): PageContentRow[] {
  return (rows || []).flatMap(withHeadingInItsOwnRow)
    .map((row, index, all) => ({
      ...row,
      ...(index > 0 && row.type !== PageContentType.MIGRATION_NOTE && showsPhotosVideosOrCards(all[index - 1]) ? {marginTop: row.marginTop ?? ROW_SPACING} : {}),
      ...(all[index + 1]?.type === PageContentType.MIGRATION_NOTE && showsPhotosVideosOrCards(row) ? {marginBottom: row.marginBottom ?? ROW_SPACING} : {})
    }));
}

export async function photoShapes(rows: PageContentRow[], shapeOf: PhotoShape = photoShapeFromSource): Promise<Map<string, number>> {
  const sources = [...new Set(photosIn(rows))];
  const shapes = await Promise.all(sources.map(async source => [source, await shapeOf(source)] as [string, number | null]));
  return new Map(shapes.filter(([, shape]) => !!shape));
}

export async function withFramedPhotos(pages: PageContent[], shapeOf: PhotoShape = photoShapeFromSource): Promise<PageContent[]> {
  const shapes = await photoShapes(pages.flatMap(page => page.rows || []), shapeOf);
  return pages.map(page => ({...page, rows: framedRows(page.rows, shapes)}));
}
