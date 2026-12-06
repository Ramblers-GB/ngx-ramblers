/**
 * Detects whether a CMS PageContent carries any images.
 *
 * Release-notes pages store images in many shapes depending on how they were
 * authored. This module centralises the detection logic so it can be tested
 * and reused both by the automated workflow and by one-off recovery scripts.
 */

import { isArray, isObject, isString } from "es-toolkit/compat";
import type { FragmentPagesById } from "./release-notes.model.js";

const MARKDOWN_IMAGE_REGEX = /!\[[^\]]*]\([^)]+\)/;
const HTML_IMAGE_REGEX = /<img\b[^>]*\bsrc\s*=\s*["'][^"']+["']/i;
const FENCED_CODE_BLOCK_REGEX = /```[\s\S]*?```/g;
const INDENTED_CODE_BLOCK_REGEX = /(^|\n)( {4,}|\t)[^\n]*/g;
const INLINE_CODE_SPAN_REGEX = /`+[^`\n]*`+/g;

function stripCode(text: string): string {
  return text
    .replace(FENCED_CODE_BLOCK_REGEX, "")
    .replace(INDENTED_CODE_BLOCK_REGEX, "")
    .replace(INLINE_CODE_SPAN_REGEX, "");
}

export function textHasImage(text: unknown): boolean {
  if (!isString(text) || !text) return false;
  const stripped = stripCode(text);
  if (!stripped) return false;
  return MARKDOWN_IMAGE_REGEX.test(stripped) || HTML_IMAGE_REGEX.test(stripped);
}

/**
 * The CMS editor attaches a default-initialised `carousel` object to many
 * plain text rows, even when there is no album linked. All its fields are
 * null in that state. Only treat a carousel as image-bearing when it names
 * or identifies a real album.
 */
export function carouselHasContent(carousel: any): boolean {
  if (!isObject(carousel)) return false;
  const c = carousel as any;
  return Boolean(c.name || c.albumName || c.albumId || c.eventId);
}

export function albumIndexHasContent(albumIndex: any): boolean {
  if (!isObject(albumIndex)) return false;
  const a = albumIndex as any;
  return Boolean(a.name || a.id || (isArray(a.albums) && a.albums.length > 0));
}

const NO_FRAGMENTS: FragmentPagesById = new Map();

export function columnHasImage(col: any, fragmentsById: FragmentPagesById = NO_FRAGMENTS, visited: Set<string> = new Set()): boolean {
  return Boolean(col) && (Boolean(col.imageSource)
    || Boolean(col.icon)
    || textHasImage(col.contentText)
    || (isArray(col.rows) && col.rows.some((nestedRow: any) => rowHasImage(nestedRow, fragmentsById, visited))));
}

function fragmentHasImage(fragment: any, fragmentsById: FragmentPagesById, visited: Set<string>): boolean {
  const id = fragment?.pageContentId;
  const fragmentPage = isString(id) && !visited.has(id) ? fragmentsById.get(id) : undefined;
  return Boolean(fragmentPage) && pageHasImages(fragmentPage, fragmentsById, new Set([...visited, id]));
}

export function rowHasImage(row: any, fragmentsById: FragmentPagesById = NO_FRAGMENTS, visited: Set<string> = new Set()): boolean {
  return Boolean(row) && (carouselHasContent(row.carousel)
    || albumIndexHasContent(row.albumIndex)
    || fragmentHasImage(row.fragment, fragmentsById, visited)
    || (isArray(row.columns) && row.columns.some((col: any) => columnHasImage(col, fragmentsById, visited))));
}

export function fragmentPagesByIdFrom(pages: { id?: string | null; rows?: unknown }[]): FragmentPagesById {
  return new Map(pages.filter(page => isString(page?.id)).map(page => [page.id as string, page]));
}

export function imageStatusByPathFrom(pages: { path?: string | null; rows?: unknown }[], prefix: string, pageHasImage: (page: { path?: string | null; rows?: unknown }) => boolean): Map<string, boolean> {
  return pages.reduce((status, page) => {
    const path = page.path;
    const tail = isString(path) ? path.slice(prefix.length) : "";
    if (isString(path) && path.startsWith(prefix) && tail.length > 0 && !tail.includes("/")) {
      status.set(path, pageHasImage(page));
    }
    return status;
  }, new Map<string, boolean>());
}

export function pageHasImages(page: any, fragmentsById: FragmentPagesById = NO_FRAGMENTS, visited: Set<string> = new Set()): boolean {
  return isArray(page?.rows) && page.rows.some((row: any) => rowHasImage(row, fragmentsById, visited));
}
