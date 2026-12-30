import { AlbumData, PageContent, PageContentRow, PageContentType } from "../../../projects/ngx-ramblers/src/app/models/content-text.model";
import { RegistrationPage } from "../../../projects/ngx-ramblers/src/app/models/site-registration.model";
import { collapseExcessBlankLines } from "../migration/text-exclusions";
import { withoutEmptyRows } from "./registration-content";
import { MigratedAlbum } from "../../../projects/ngx-ramblers/src/app/models/migration-scraping.model";

export const REGISTRATION_IMAGE_MAXIMUM_HEIGHT = 400;
const LONGEST_TITLE_HEADING = 80;
const MARKDOWN_LINK = /\[[^\]]*\]\(([^)\s]*)[^)]*\)/g;

function limited(height: number): number {
  return Math.min(height || REGISTRATION_IMAGE_MAXIMUM_HEIGHT, REGISTRATION_IMAGE_MAXIMUM_HEIGHT);
}

function limitedCarousel(carousel: AlbumData): AlbumData {
  return {...carousel, ...(carousel.height ? {height: limited(carousel.height)} : {}), ...(carousel.coverImageHeight ? {coverImageHeight: limited(carousel.coverImageHeight)} : {})};
}

export function withMaximumImageHeights(rows: PageContentRow[]): PageContentRow[] {
  return (rows || []).map(row => ({
    ...row,
    ...(row.carousel ? {carousel: limitedCarousel(row.carousel)} : {}),
    ...(row.type === PageContentType.TEXT ? {columns: (row.columns || []).map(column => ({
      ...column,
      ...(column.imageSource ? {imageHeight: limited(column.imageHeight)} : {}),
      ...(column.rows ? {rows: withMaximumImageHeights(column.rows)} : {})
    }))} : {})
  }));
}

export function albumWithMaximumImageHeights(album: MigratedAlbum): MigratedAlbum {
  return album.pageContent ? {...album, pageContent: {...album.pageContent, rows: withMaximumImageHeights(album.pageContent.rows)}} : album;
}

export function withRowsBeforeMigrationNote(rows: PageContentRow[], added: PageContentRow[]): PageContentRow[] {
  const note = (row: PageContentRow) => row.type === PageContentType.MIGRATION_NOTE;
  return [...(rows || []).filter(row => !note(row)), ...added, ...(rows || []).filter(note)];
}

export function withPlainHeadings(text: string): string {
  return text.replace(/^(#{1,6}[ \t]+)\*\*([^*\n]+)\*\*[ \t]*$/gm, "$1$2");
}

export function withHeadingsOnly(rows: PageContentRow[]): PageContentRow[] {
  return (rows || []).map(row => row.type === PageContentType.TEXT ? {
    ...row,
    columns: (row.columns || []).map(column => ({
      ...column,
      ...(column.contentText ? {contentText: (column.contentText.match(/^#{1,6}[ \t].*$/gm) || []).join("\n\n")} : {}),
      ...(column.rows ? {rows: withHeadingsOnly(column.rows)} : {})
    }))
  } : row);
}

export function withTableRowsTogether(text: string): string {
  return /^\|.*\|[ \t]*\n[ \t]*\n\|[\s:|-]+\|[ \t]*$/m.test(text)
    ? text.replace(/^(\|.*\|)[ \t]*\n(?:[ \t]*\n)+(?=\|)/gm, "$1\n")
    : text;
}

export function textsIn(rows: PageContentRow[]): string[] {
  return (rows || []).flatMap(row => (row.columns || []).flatMap(column => [column.contentText || "", ...textsIn(column.rows)]));
}

export function wordsIn(page: PageContent): string {
  return textsIn(page.rows).join("\n").replace(/^#{1,6}[ \t].*$/gm, "").replace(/\s+/g, " ").trim();
}

export function repeatsParentPage(page: PageContent, pages: PageContent[]): boolean {
  const parent = pages.find(candidate => candidate.path === page.path.split("/").slice(0, -1).join("/"));
  const hasMap = (page.rows || []).some(row => row.type === PageContentType.MAP);
  return !!parent && !hasMap && wordsIn(page).length > 0 && wordsIn(page) === wordsIn(parent);
}

export function withoutChildLinkLines(page: PageContent, paths: Set<string>): PageContent {
  const childAddress = (address: string) => address.startsWith(`/${page.path}/`) && paths.has(address.slice(1));
  const childLinkLine = (line: string) => {
    const addresses = [...line.matchAll(MARKDOWN_LINK)].map(match => match[1]);
    return addresses.length > 0 && addresses.every(childAddress) && !line.replace(MARKDOWN_LINK, "").replace(/[\s#*_-]/g, "");
  };
  const listsChildren = (page.rows || []).some(row => row.type === PageContentType.ALBUM_INDEX && row.albumIndex?.contentPaths?.some(item => item.contentPath === page.path));
  return listsChildren ? {...page, rows: withoutEmptyRows(page.rows.map(row => row.type === PageContentType.TEXT ? {
    ...row,
    columns: (row.columns || []).map(column => column.contentText ? {...column, contentText: collapseExcessBlankLines(column.contentText.split("\n").filter(line => !childLinkLine(line)).join("\n")).trim()} : column)
  } : row))} : page;
}

function headingWithNothingToRead(line: string): boolean {
  return /^#{1,6}[ \t]/.test(line) && line.length <= LONGEST_TITLE_HEADING && !/\]\(/.test(line);
}

function textHoldsContent(text: string): boolean {
  return (text || "").split("\n").some(line => !!line.trim() && !headingWithNothingToRead(line));
}

function rowHoldsContent(row: PageContentRow): boolean {
  return row.type === PageContentType.TEXT
    ? (row.columns || []).some(column => !!column.imageSource || !!column.youtubeId || textHoldsContent(column.contentText) || (column.rows || []).some(rowHoldsContent))
    : row.type !== PageContentType.MIGRATION_NOTE;
}

export function pageHoldsContent(page: PageContent): boolean {
  return (page.rows || []).some(rowHoldsContent);
}

export function pagesWorthKeeping(pages: PageContent[], albumPagePaths: string[] = []): PageContent[] {
  const kept = pages.filter(page => albumPagePaths.includes(page.path) || !page.path.includes("/") || (pageHoldsContent(page) && !repeatsParentPage(page, pages)));
  return pages.filter(page => kept.some(item => item === page || item.path.startsWith(`${page.path}/`)));
}

function headingOfPageWithoutText(page: PageContent): string {
  const text = (page?.rows || []).filter(row => row.type === PageContentType.TEXT).flatMap(row => row.columns || []).map(column => column.contentText || "").join("\n").trim();
  return text.match(/^#[ \t]+(.+)$/)?.[1].trim() || "";
}

export function withMenuNamesOnCards(page: PageContent, menuPages: RegistrationPage[], pages: PageContent[] = []): PageContent {
  const cardText = (path: string) => {
    const contentText = headingOfPageWithoutText(pages.find(item => item.path === path));
    return contentText ? {contentText} : {};
  };
  const children = menuPages.filter(item => item.title && item.path.startsWith(`${page.path}/`) && item.path.split("/").length === page.path.split("/").length + 1);
  return {...page, rows: (page.rows || []).map(row => row.type === PageContentType.ALBUM_INDEX && row.albumIndex ? {
    ...row,
    albumIndex: {
      ...row.albumIndex,
      columnOverrides: [
        ...(row.albumIndex.columnOverrides || []).filter(override => !children.some(child => child.path === override.href)),
        ...children.map(child => ({...(row.albumIndex.columnOverrides || []).find(override => override.href === child.path), ...cardText(child.path), href: child.path, title: child.title}))
      ]
    }
  } : row)};
}
