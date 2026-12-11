import debug from "debug";
import { envConfig } from "../env-config/env-config";
import { keys } from "es-toolkit/compat";
import { LegacySitePage, OldSitePageToList } from "../models/legacy-site-crawl.model";
import { toKebabCase } from "../../../projects/ngx-ramblers/src/app/functions/strings";

const debugLog = debug(envConfig.logNamespace("legacy-site-crawl"));
debugLog.enabled = true;

const PAGE_EXTENSIONS = /\.(html?|shtml|php|aspx?)$/i;
const REFERENCE_ATTRIBUTE = /\s(?:href|src|background)\s*=\s*(["']?)([^"'\s>]+)\1/gi;
const S3_PREFIX = "/api/aws/s3/";
const MAX_CRAWL_PAGES = 1000;
const MIGRATION_NOTE = /((?:automatically\s+)?migrated\s+from\s+[^\s"'\\]+)/i;
const NOTE_URL = /https?:\/\/[^\s)<>\]"'\\]+/i;
const SAVED_FROM = /Saved from ([^\s"'\\)\]]+)/g;

export type HtmlFetcher = (url: string) => Promise<{ html: string; finalUrl: string } | { status: string }>;

export function bareHost(host: string): string {
  return (host || "").toLowerCase().replace(/^www\./, "");
}

export function matchesLegacyHost(url: string, hostPattern: string): boolean {
  try {
    return bareHost(new URL(url).hostname) === bareHost(hostPattern);
  } catch {
    return false;
  }
}

export function isPageUrl(url: string): boolean {
  try {
    const lastSegment = new URL(url).pathname.split("/").pop() || "";
    return !lastSegment.includes(".") || PAGE_EXTENSIONS.test(lastSegment);
  } catch {
    return false;
  }
}

export function normalisedLegacyUrl(url: string, base?: string): string | null {
  try {
    const parsed = new URL(url.trim(), base);
    if (!["http:", "https:"].includes(parsed.protocol)) {
      return null;
    } else {
      parsed.hash = "";
      parsed.search = "";
      parsed.protocol = "https:";
      parsed.hostname = parsed.hostname.toLowerCase();
      return parsed.toString();
    }
  } catch {
    return null;
  }
}

export function legacyPathKey(url: string): string {
  try {
    const path = decodeURIComponent(new URL(url).pathname).toLowerCase().replace(/\/{2,}/g, "/");
    const lastSegment = path.split("/").pop() || "";
    if (path.endsWith("/")) {
      return `${path}index.htm`;
    } else if (isPageUrl(url) && !PAGE_EXTENSIONS.test(lastSegment)) {
      return `${path}/index.htm`;
    } else {
      return path;
    }
  } catch {
    return "";
  }
}

export function linkForStoredKey(value: string): string {
  if (!value) {
    return value;
  } else if (value.startsWith("/") || /^[a-z][a-z0-9+.-]*:/i.test(value)) {
    return value;
  } else {
    return `${S3_PREFIX}${encodeURI(value)}`;
  }
}

export function outsideMigrationNotes(text: string, transform: (part: string) => string): string {
  return (text || "").split(MIGRATION_NOTE).map((part, index) => index % 2 === 1 ? part : transform(part)).join("");
}

export function withoutMigrationNotes(text: string): string {
  return (text || "").split(MIGRATION_NOTE).filter((part, index) => index % 2 === 0).join(" ");
}

export function migrationNoteUrls(text: string): string[] {
  return (text || "").split(MIGRATION_NOTE)
    .filter((part, index) => index % 2 === 1)
    .map(note => note.match(NOTE_URL)?.[0])
    .filter(url => !!url);
}

export function readablePath(path: string): string {
  return (path || "")
    .split("/")
    .filter(segment => segment)
    .map(segment => decodeURIComponent(segment).replace(/^#/, "").replace(/[-_]+/g, " ").replace(/^\w/, letter => letter.toUpperCase()))
    .join(" › ") || "Home";
}

export function oldSiteFolder(pageUrl: string): string {
  try {
    return new URL(pageUrl).pathname.replace(/[^/]*$/, "");
  } catch {
    return "/";
  }
}

export function oldSiteSlug(folder: string): string {
  return toKebabCase(folder.split("/").filter(segment => segment).map(segment => decodeURIComponent(segment))) || "home";
}

export function imageListNameForFolder(folder: string): string {
  return `old-site-${oldSiteSlug(folder)}`;
}

export function oldSiteImageListName(pageUrl: string): string {
  return imageListNameForFolder(oldSiteFolder(pageUrl));
}

export function fileNameFromStoredKey(key: string): string {
  return (key || "").split("/").pop() || key;
}

export function savedFromLine(pageUrl: string): string {
  return `Saved from ${(pageUrl || "").replace(/^https?:\/\//i, "")}`;
}

export function savedOldPageKeys(text: string): string[] {
  return Array.from((text || "").matchAll(SAVED_FROM)).map(match => legacyPathKey(`https://${match[1]}`));
}

export function fragmentOf(url: string): string {
  const index = (url || "").indexOf("#");
  return index >= 0 ? url.slice(index) : "";
}

export function legacyReferences(html: string, pageUrl: string): string[] {
  return Array.from((html || "").matchAll(REFERENCE_ATTRIBUTE))
    .map(match => match[2])
    .filter(value => !/^(mailto|javascript|tel|data):/i.test(value) && !value.startsWith("#"))
    .map(value => normalisedLegacyUrl(value, pageUrl))
    .filter(value => !!value);
}

export function decodeHtml(buffer: Buffer, contentType: string): string {
  const headerCharset = /charset=([\w-]+)/i.exec(contentType || "")?.[1];
  const sniffed = /<meta[^>]+charset\s*=\s*["']?([\w-]+)/i.exec(buffer.subarray(0, 4096).toString("latin1"))?.[1];
  const charset = (headerCharset || sniffed || "utf-8").toLowerCase();
  try {
    return new TextDecoder(charset === "iso-8859-1" ? "windows-1252" : charset).decode(buffer);
  } catch {
    return buffer.toString("utf8");
  }
}

function titleFrom(html: string): string {
  const match = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html || "");
  return match ? match[1].replace(/\s+/g, " ").trim() : "";
}

export async function crawlLegacySite(seedUrls: string[], hostPattern: string, fetchHtml: HtmlFetcher, concurrency = 4): Promise<{ pages: LegacySitePage[]; failed: Record<string, string> }> {
  const seen = new Set<string>();
  const queue: string[] = [];
  const pages: LegacySitePage[] = [];
  const failed: Record<string, string> = {};
  const enqueue = (url: string) => {
    const normalised = normalisedLegacyUrl(url);
    const key = normalised ? legacyPathKey(normalised) : null;
    if (normalised && key && matchesLegacyHost(normalised, hostPattern) && isPageUrl(normalised) && !seen.has(key) && seen.size < MAX_CRAWL_PAGES) {
      seen.add(key);
      queue.push(normalised);
    }
  };
  seedUrls.forEach(enqueue);
  const visit = async (url: string) => {
    const response = await fetchHtml(url);
    if ("status" in response) {
      failed[url] = response.status;
    } else {
      const references = legacyReferences(response.html, response.finalUrl)
        .filter(reference => matchesLegacyHost(reference, hostPattern));
      references.filter(isPageUrl).forEach(enqueue);
      const files = [...new Set(references.filter(reference => !isPageUrl(reference)))];
      pages.push({url, title: titleFrom(response.html), pathKey: legacyPathKey(url), files});
    }
  };
  const worker = async (): Promise<void> => {
    const next = queue.shift();
    if (next) {
      await visit(next);
      await worker();
    }
  };
  await Promise.all(Array.from({length: concurrency}, () => worker()));
  debugLog("crawlLegacySite:", pages.length, "pages,", keys(failed).length, "failed");
  return {pages, failed};
}

export function oldSitePagesNotOnNgx(pages: LegacySitePage[], pageTargets: Map<string, string>): LegacySitePage[] {
  return pages.filter(page => !pageTargets.has(page.pathKey));
}

export function oldSitePagesToList(pages: LegacySitePage[], savedOldPages: Set<string>, alreadyStored: Set<string>): OldSitePageToList[] {
  return pages
    .map(page => {
      const unsavedFiles = page.files.filter(url => !alreadyStored.has(url));
      return {page, urls: savedOldPages.has(page.pathKey) ? unsavedFiles : [page.url, ...unsavedFiles]};
    })
    .filter(listed => listed.urls.length > 0);
}
