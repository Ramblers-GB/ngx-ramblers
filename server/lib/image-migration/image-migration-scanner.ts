import debug from "debug";
import { envConfig } from "../env-config/env-config";
import {
  ContentMigrationDocumentType,
  ContentMigrationGroup,
  ContentMigrationScanRequest,
  ContentMigrationScanResult,
  ContentMigrationSourceType,
  ContentMigrationStatus,
  ContentMigrationVisibility,
  ExternalContentReference
} from "../../../projects/ngx-ramblers/src/app/models/system.model";
import { contentMetadata } from "../mongo/models/content-metadata";
import { pageContent } from "../mongo/models/page-content";
import { contentText } from "../mongo/models/content-text";
import { extendedGroupEvent } from "../mongo/models/extended-group-event";
import { legacyUrlMapping } from "../mongo/models/legacy-url-mapping";
import committeeFile from "../mongo/models/committee-file";
import { config } from "../mongo/models/config";
import { ContentMetadata, ContentMetadataItem } from "../../../projects/ngx-ramblers/src/app/models/content-metadata.model";
import { ContentText, PageContent, PageContentColumn, PageContentRow } from "../../../projects/ngx-ramblers/src/app/models/content-text.model";
import { ExtendedGroupEvent } from "../../../projects/ngx-ramblers/src/app/models/group-event.model";
import { CommitteeFile } from "../../../projects/ngx-ramblers/src/app/models/committee.model";
import { Media, MediaStyle, RamblersEventType } from "../../../projects/ngx-ramblers/src/app/models/ramblers-walks-manager.model";
import * as transforms from "../mongo/controllers/transforms";
import * as mongooseClient from "../mongo/mongoose-client";
import { isArray } from "es-toolkit/compat";
import { uniq } from "es-toolkit";
import { StoredFileCheck } from "../models/legacy-site-crawl.model";
import { storedFileCheck, urlsAlreadyStored } from "./stored-file-fingerprints";
import { createProcessTimer } from "../shared/process-timer";
import { dateTimeNowAsValue } from "../shared/dates";
import { pluraliseWithCount } from "../shared/string-utils";
import { sortBy } from "../../../projects/ngx-ramblers/src/app/functions/arrays";
import { assertPublicInternetHost } from "../site-registration/public-site-fetch";
import {
  bareHost,
  crawlLegacySite,
  decodeHtml,
  HtmlFetcher,
  isPageUrl,
  legacyPathKey,
  matchesLegacyHost,
  migrationNoteUrls,
  normalisedLegacyUrl,
  oldSitePagesNotOnNgx,
  oldSitePagesToList,
  readablePath,
  savedOldPageKeys,
  withoutMigrationNotes
} from "./legacy-site-crawl";

const debugLog = debug(envConfig.logNamespace("content-migration-scanner"));
debugLog.enabled = true;

const IMAGE_EXTENSIONS = /\.(jpg|jpeg|png|gif|webp|svg|bmp|tiff|ico)$/i;
const DOCUMENT_EXTENSIONS = /\.(pdf|doc|docx|dot|xls|xlsx|csv|ppt|pptx|odt|ods|odp|rtf|txt|gpx|zip|json|geojson|xml)$/i;
const ABSOLUTE_URL = /(?:https?:)?\/\/[^\s"'<>()[\]\\{}|^`]+/gi;
const TRAILING_PUNCTUATION = /[.,;:!?*_~]+$/;
const PAGE_SECTION_NAME = /(^|-)row-\d+(-column-\d+)?(-nested-row-\d+)?(-nested-column-\d+)?$/;
const MIGRATION_WORKING_COPY_CATEGORY = "migrated-content";
const HELP_PAGE_PREFIX = "how-to/";
const FRAGMENT_PREFIX = "fragments/";

export interface ContentMigrationScanContext {
  hostPattern: string;
  legacyHost: boolean;
  pageTargets: Map<string, string>;
  savedOldPages?: Set<string>;
}

function generateId(): string {
  return `${dateTimeNowAsValue()}-${Math.random().toString(36).slice(2, 11)}`;
}

export function fileNameFromUrl(url: string): string {
  if (!url) {
    return "";
  } else {
    try {
      const urlObj = new URL(url);
      const queryFile = urlObj.searchParams.get("file");
      if (queryFile) {
        return decodeURIComponent(queryFile.replace(/\+/g, " "));
      } else {
        const base = decodeURIComponent(urlObj.pathname.split("/").filter(Boolean).pop() || "");
        if (base && !/\.php$/i.test(base)) {
          return base;
        } else {
          return "";
        }
      }
    } catch {
      return "";
    }
  }
}

export function documentTypeFromUrl(url: string): ContentMigrationDocumentType {
  const fileName = fileNameFromUrl(url).toLowerCase();
  if (!url) {
    return ContentMigrationDocumentType.OTHER;
  } else if (/\.(jpg|jpeg|png|gif|webp|svg|bmp|tiff|ico)$/.test(fileName)) {
    return ContentMigrationDocumentType.IMAGE;
  } else if (/\.pdf$/.test(fileName)) {
    return ContentMigrationDocumentType.PDF;
  } else if (/\.(xls|xlsx|csv|ods)$/.test(fileName)) {
    return ContentMigrationDocumentType.SPREADSHEET;
  } else if (/\.(doc|docx|dot|odt|rtf|ppt|pptx|odp|txt)$/.test(fileName)) {
    return ContentMigrationDocumentType.DOCUMENT;
  } else if (isPageUrl(url)) {
    return ContentMigrationDocumentType.PAGE;
  } else {
    return ContentMigrationDocumentType.OTHER;
  }
}

function isExternalDocumentUrl(url: string): boolean {
  const fileName = fileNameFromUrl(url).toLowerCase();
  return IMAGE_EXTENSIONS.test(fileName) || DOCUMENT_EXTENSIONS.test(fileName);
}

export function urlMatchesHost(url: string, hostPattern: string): boolean {
  if (!url || !hostPattern) {
    return false;
  } else {
    try {
      const urlHost = new URL(url, "https://relative.invalid").hostname.toLowerCase();
      return bareHost(urlHost) === bareHost(hostPattern) || urlHost.includes(hostPattern.toLowerCase());
    } catch {
      return url.toLowerCase().includes(bareHost(hostPattern));
    }
  }
}

function absoluteUrl(url: string): string {
  return url.startsWith("//") ? `https:${url}` : url;
}

function wantedUrl(url: string, context: ContentMigrationScanContext): boolean {
  return urlMatchesHost(url, context.hostPattern) && (context.legacyHost || isExternalDocumentUrl(url));
}

export function extractExternalUrlsFromText(fullText: string, context: ContentMigrationScanContext): string[] {
  const text = withoutMigrationNotes(fullText);
  if (!text.trim()) {
    return [];
  } else {
    const markdownImages = Array.from(text.matchAll(/!\[[^\]]*\]\(\s*<?([^)\s>]+)/g)).map(match => match[1]);
    const htmlImages = Array.from(text.matchAll(/<img[^>]+src=["']([^"']+)["'][^>]*>/gi)).map(match => match[1]);
    const images = [...markdownImages, ...htmlImages].filter(url => urlMatchesHost(url, context.hostPattern));
    const absolute = Array.from(text.matchAll(ABSOLUTE_URL))
      .map(match => match[0].replace(TRAILING_PUNCTUATION, ""))
      .filter(url => wantedUrl(absoluteUrl(url), context));
    return [...new Set([...images, ...absolute])];
  }
}

function extractHostsFromText(text: string, hosts: Set<string>): void {
  if (text) {
    Array.from(text.matchAll(/!\[[^\]]*\]\(([^)]+)\)/g)).forEach(match => extractHost(match[1], hosts));
    Array.from(text.matchAll(/<img[^>]+src=["']([^"']+)["'][^>]*>/gi)).forEach(match => extractHost(match[1], hosts));
    Array.from(text.matchAll(ABSOLUTE_URL))
      .map(match => absoluteUrl(match[0].replace(TRAILING_PUNCTUATION, "")))
      .filter(isExternalDocumentUrl)
      .forEach(url => extractHost(url, hosts));
    migrationNoteUrls(text).forEach(url => extractHost(url, hosts));
  }
}

function referenceFor(context: ContentMigrationScanContext, sourceType: ContentMigrationSourceType, sourceId: string, sourcePath: string, sourceTitle: string, url: string): ExternalContentReference {
  const documentType = documentTypeFromUrl(absoluteUrl(url));
  const legacyPage = context.legacyHost && documentType === ContentMigrationDocumentType.PAGE;
  const normalised = normalisedLegacyUrl(absoluteUrl(url));
  const newSitePath = legacyPage && normalised ? context.pageTargets.get(legacyPathKey(normalised)) || null : null;
  const notOnNgxYet = legacyPage && !newSitePath;
  return {
    id: generateId(),
    sourceType,
    sourceId,
    sourcePath,
    sourceTitle,
    currentUrl: url,
    thumbnailUrl: url,
    documentType,
    fileSize: null,
    status: ContentMigrationStatus.PENDING,
    selected: !notOnNgxYet,
    newS3Url: null,
    errorMessage: notOnNgxYet ? "This page is still only on the old site" : null,
    newSitePath
  };
}


export function pageSectionName(name: string): boolean {
  return PAGE_SECTION_NAME.test(name || "");
}

export function contentTextVisibility(item: ContentText): { visibility: ContentMigrationVisibility; visibilityNote: string } {
  if (pageSectionName(item.name)) {
    return {
      visibility: ContentMigrationVisibility.NOT_SHOWN,
      visibilityNote: `Old copy of part of the "${readablePath(item.category)}" page. Not shown anywhere.`
    };
  } else if (item.category === MIGRATION_WORKING_COPY_CATEGORY) {
    return {
      visibility: ContentMigrationVisibility.NOT_SHOWN,
      visibilityNote: `Left over from moving the site. Not shown anywhere.`
    };
  } else {
    return {
      visibility: ContentMigrationVisibility.HELP_PAGE,
      visibilityNote: `Text used by a built-in screen.`
    };
  }
}

export function pageVisibility(path: string, usedOn: string[]): { visibility: ContentMigrationVisibility; visibilityNote: string } {
  if (path.startsWith(HELP_PAGE_PREFIX)) {
    return {visibility: ContentMigrationVisibility.HELP_PAGE, visibilityNote: "Help page."};
  } else if (path.startsWith(FRAGMENT_PREFIX) && usedOn.length > 0) {
    return {visibility: ContentMigrationVisibility.SHARED_SECTION, visibilityNote: `Shown on ${usedOn.map(readablePath).join(", ")}.`};
  } else if (path.startsWith(FRAGMENT_PREFIX)) {
    return {visibility: ContentMigrationVisibility.NOT_SHOWN, visibilityNote: "Not used on any page."};
  } else {
    return {visibility: ContentMigrationVisibility.ON_PAGE, visibilityNote: "Shown on this page."};
  }
}

function fragmentIdsInRows(rows: PageContentRow[]): string[] {
  return (rows || []).flatMap(row => [
    row.fragment?.pageContentId,
    ...(row.columns || []).flatMap(column => fragmentIdsInRows(column.rows))
  ]).filter(id => !!id);
}

export function groupedByOldSiteFolder(groups: ContentMigrationGroup[]): ContentMigrationGroup[] {
  const seenUrls = new Set<string>();
  const byFolder = groups.reduce((acc, group) => {
    const pageUrl = new URL(group.sourcePath);
    const folder = pageUrl.pathname.replace(/[^/]*$/, "");
    const key = `${pageUrl.origin}${folder.toLowerCase()}`;
    const items = group.items.filter(item => {
      const fresh = !seenUrls.has(item.currentUrl.toLowerCase());
      seenUrls.add(item.currentUrl.toLowerCase());
      return fresh;
    });
    const existing = acc.get(key);
    const allItems = [...(existing?.items || []), ...items];
    const pageCount = allItems.filter(item => item.documentType === ContentMigrationDocumentType.PAGE).length;
    acc.set(key, {
      sourcePath: `${pageUrl.origin}${folder}`,
      sourceType: ContentMigrationSourceType.LEGACY_PAGE,
      sourceTitle: `Old site › ${readablePath(folder)}`,
      expanded: false,
      selectAll: true,
      items: allItems,
      visibility: ContentMigrationVisibility.NOT_ON_NGX_YET,
      visibilityNote: `${pluraliseWithCount(allItems.length - pageCount, "file")} on ${pluraliseWithCount(pageCount, "page")} still only on the old site. Migrate saves them to a review page.`
    });
    return acc;
  }, new Map<string, ContentMigrationGroup>());
  return [...byFolder.values()].filter(group => group.items.length > 0);
}

function groupFor(sourceType: ContentMigrationSourceType, sourcePath: string, sourceTitle: string, items: ExternalContentReference[], visibility?: { visibility: ContentMigrationVisibility; visibilityNote: string }): ContentMigrationGroup[] {
  const unique = items
    .filter((item, index) => items.findIndex(other => other.currentUrl === item.currentUrl) === index);
  return unique.length > 0 ? [{
    sourcePath,
    sourceType,
    sourceTitle,
    expanded: false,
    selectAll: unique.every(item => item.selected),
    items: unique,
    visibility: visibility?.visibility || ContentMigrationVisibility.ON_PAGE,
    visibilityNote: visibility?.visibilityNote || null
  }] : [];
}

async function scanContentMetadata(context: ContentMigrationScanContext): Promise<ContentMigrationGroup[]> {
  const timer = createProcessTimer("scanContentMetadata", debugLog);
  await mongooseClient.connect(debugLog);
  const allMetadata = await contentMetadata.find({}).exec();
  timer.log(`queried ${pluraliseWithCount(allMetadata.length, "album")}`);
  const groups = allMetadata.flatMap((doc: any) => {
    const metadata: ContentMetadata = transforms.toObjectWithId(doc);
    const sourcePath = `${metadata.rootFolder}/${metadata.name}`;
    const title = metadata.name || "Unnamed Album";
    const urls = [metadata.coverImage, ...(metadata.files || []).map((file: ContentMetadataItem) => file.image)]
      .filter(url => url && urlMatchesHost(url, context.hostPattern));
    return groupFor(ContentMigrationSourceType.CONTENT_METADATA, sourcePath, title,
      urls.map(url => referenceFor(context, ContentMigrationSourceType.CONTENT_METADATA, metadata.id, sourcePath, title, url)));
  });
  timer.complete(`found ${pluraliseWithCount(groups.length, "group")} with matching content`);
  return groups;
}

export function extractUrlsFromColumn(column: PageContentColumn, context: ContentMigrationScanContext): string[] {
  const ownUrls = [
    column.imageSource && urlMatchesHost(column.imageSource, context.hostPattern) ? column.imageSource : null,
    column.href && wantedUrl(column.href, context) ? column.href : null,
    ...extractExternalUrlsFromText(column.contentText, context)
  ].filter(url => !!url);
  const nestedUrls = isArray(column.rows)
    ? column.rows.flatMap((nestedRow: PageContentRow) => (nestedRow.columns || []).flatMap(nestedColumn => extractUrlsFromColumn(nestedColumn, context)))
    : [];
  return [...ownUrls, ...nestedUrls];
}

async function scanPageContent(context: ContentMigrationScanContext): Promise<ContentMigrationGroup[]> {
  const timer = createProcessTimer("scanPageContent", debugLog);
  await mongooseClient.connect(debugLog);
  const allPages: PageContent[] = (await pageContent.find({}).exec()).map((doc: any) => transforms.toObjectWithId(doc));
  timer.log(`queried ${pluraliseWithCount(allPages.length, "page")}`);
  const usedOn = allPages.reduce((acc, page) => {
    fragmentIdsInRows(page.rows).forEach(fragmentId => acc.set(fragmentId, [...(acc.get(fragmentId) || []), page.path]));
    return acc;
  }, new Map<string, string[]>());
  const groups = allPages.flatMap(page => {
    const sourcePath = page.path || "";
    const title = readablePath(sourcePath);
    const urls = (page.rows || []).flatMap((row: PageContentRow) => (row.columns || []).flatMap(column => extractUrlsFromColumn(column, context)));
    return groupFor(ContentMigrationSourceType.PAGE_CONTENT, sourcePath, title,
      urls.map(url => referenceFor(context, ContentMigrationSourceType.PAGE_CONTENT, page.id, sourcePath, title, url)),
      pageVisibility(sourcePath, usedOn.get(page.id) || []));
  });
  timer.complete(`found ${pluraliseWithCount(groups.length, "group")} with matching content`);
  return groups;
}

async function scanContentText(context: ContentMigrationScanContext): Promise<ContentMigrationGroup[]> {
  const timer = createProcessTimer("scanContentText", debugLog);
  await mongooseClient.connect(debugLog);
  const allText = await contentText.find({}).exec();
  timer.log(`queried ${pluraliseWithCount(allText.length, "content text item")}`);
  const groups = allText.flatMap((doc: any) => {
    const item: ContentText = transforms.toObjectWithId(doc);
    const sourcePath = `text:${item.category || ""}/${item.name}`;
    const title = `Saved text: ${readablePath(item.category)}`;
    return groupFor(ContentMigrationSourceType.CONTENT_TEXT, sourcePath, title,
      extractExternalUrlsFromText(item.text, context).map(url => referenceFor(context, ContentMigrationSourceType.CONTENT_TEXT, item.id, sourcePath, title, url)),
      contentTextVisibility(item));
  });
  timer.complete(`found ${pluraliseWithCount(groups.length, "group")} with matching content`);
  return groups;
}

async function scanGroupEvents(context: ContentMigrationScanContext, eventType?: RamblersEventType): Promise<ContentMigrationGroup[]> {
  const timer = createProcessTimer(`scanGroupEvents:${eventType}`, debugLog);
  await mongooseClient.connect(debugLog);
  const query = eventType ? {"groupEvent.item_type": eventType} : {};
  const allEvents = await extendedGroupEvent.find(query).exec();
  timer.log(`queried ${pluraliseWithCount(allEvents.length, "event")}`);
  const sourceType = eventType === RamblersEventType.GROUP_EVENT
    ? ContentMigrationSourceType.SOCIAL_EVENT
    : ContentMigrationSourceType.GROUP_EVENT;
  const groups = allEvents.flatMap((doc: any) => {
    const event: ExtendedGroupEvent = transforms.toObjectWithId(doc);
    const sourcePath = event.groupEvent?.url || event.id;
    const title = event.groupEvent?.title || "Unnamed Event";
    const mediaUrls = (event.groupEvent?.media || []).flatMap((mediaItem: Media) => (mediaItem.styles || []).map((style: MediaStyle) => style.url))
      .filter(url => url && urlMatchesHost(url, context.hostPattern));
    const textUrls = [event.groupEvent?.description, event.groupEvent?.additional_details].flatMap(text => extractExternalUrlsFromText(text, context));
    return groupFor(sourceType, sourcePath, title, [...mediaUrls, ...textUrls].map(url => referenceFor(context, sourceType, event.id, sourcePath, title, url)));
  });
  timer.complete(`found ${pluraliseWithCount(groups.length, "group")} with matching content`);
  return groups;
}

async function scanCommitteeFiles(context: ContentMigrationScanContext): Promise<ContentMigrationGroup[]> {
  const timer = createProcessTimer("scanCommitteeFiles", debugLog);
  await mongooseClient.connect(debugLog);
  const allFiles = await committeeFile.find({}).exec();
  timer.log(`queried ${pluraliseWithCount(allFiles.length, "committee file")}`);
  const groups = allFiles.flatMap((doc: any) => {
    const file: CommitteeFile = transforms.toObjectWithId(doc);
    const awsFileName = file.fileNameData?.awsFileName;
    const sourcePath = `committee-files/${file.fileType || "uncategorised"}`;
    const title = file.fileNameData?.title || file.fileNameData?.originalFileName || awsFileName;
    return awsFileName && urlMatchesHost(awsFileName, context.hostPattern)
      ? groupFor(ContentMigrationSourceType.COMMITTEE_FILE, sourcePath, title, [referenceFor(context, ContentMigrationSourceType.COMMITTEE_FILE, file.id, sourcePath, title, awsFileName)])
      : [];
  });
  timer.complete(`found ${pluraliseWithCount(groups.length, "committee file")} with external URLs`);
  return groups;
}

async function legacyPageTargets(hostPattern: string): Promise<{ legacyHost: boolean; pageTargets: Map<string, string>; savedOldPages: Set<string>; knownPages: string[] }> {
  await mongooseClient.connect(debugLog);
  const mappings: any[] = await legacyUrlMapping.find({}).lean().exec();
  const forHost = mappings.filter(mapping => bareHost(mapping.legacyDomain) === bareHost(hostPattern));
  const pageTargets = new Map<string, string>(forHost
    .filter(mapping => mapping.status === "accepted" && mapping.targetPath)
    .map(mapping => [legacyPathKey(normalisedLegacyUrl(mapping.legacyFullUrl) || ""), mapping.targetPath] as [string, string]));
  const pages: any[] = await pageContent.find({}, {path: 1, rows: 1}).lean().exec();
  pages.forEach(page => migrationNoteUrls(JSON.stringify(page.rows || []))
    .filter(url => matchesLegacyHost(url, hostPattern))
    .map(url => legacyPathKey(normalisedLegacyUrl(url) || ""))
    .filter(key => key && !pageTargets.has(key))
    .forEach(key => pageTargets.set(key, page.path)));
  const savedOldPages = new Set<string>(pages.flatMap(page => savedOldPageKeys(JSON.stringify(page.rows || []))));
  const migrationConfig: any = await config.findOne({key: "migration"}).lean().exec();
  const configuredPages: string[] = (migrationConfig?.value?.sites || [])
    .map((site: any) => site?.baseUrl)
    .filter((baseUrl: string) => baseUrl && matchesLegacyHost(baseUrl, hostPattern));
  return {legacyHost: forHost.length > 0, pageTargets, savedOldPages, knownPages: [...forHost.map(mapping => mapping.legacyFullUrl), ...configuredPages]};
}

const fetchLegacyHtml: HtmlFetcher = async (url: string) => {
  try {
    const response = await fetch(url, {redirect: "follow", signal: AbortSignal.timeout(20000)});
    const contentType = response.headers.get("content-type") || "";
    if (!response.ok) {
      return {status: `HTTP ${response.status}`};
    } else if (!contentType.includes("html")) {
      return {status: `Not a page (${contentType})`};
    } else {
      return {html: decodeHtml(Buffer.from(await response.arrayBuffer()), contentType), finalUrl: response.url || url};
    }
  } catch (error) {
    return {status: (error as Error).message};
  }
};

async function scanLegacyPages(context: ContentMigrationScanContext, seeds: string[], fetchHtml: HtmlFetcher, fileCheck: () => Promise<StoredFileCheck>): Promise<{ groups: ContentMigrationGroup[]; failed: Record<string, string> }> {
  const timer = createProcessTimer("scanLegacyPages", debugLog);
  await assertPublicInternetHost(context.hostPattern);
  const {pages, failed} = await crawlLegacySite(seeds, context.hostPattern, fetchHtml);
  const notOnNgx = oldSitePagesNotOnNgx(pages, context.pageTargets);
  const alreadyStored = await urlsAlreadyStored(uniq(notOnNgx.flatMap(page => page.files)), await fileCheck());
  const toList = oldSitePagesToList(notOnNgx, context.savedOldPages || new Set<string>(), alreadyStored);
  const groups = toList.flatMap(({page, urls}) => {
    const title = page.title || readablePath(page.pathKey);
    const items = urls.map(url => ({
      ...referenceFor(context, ContentMigrationSourceType.LEGACY_PAGE, page.url, page.url, title, url),
      selected: true,
      errorMessage: null
    }));
    return groupFor(ContentMigrationSourceType.LEGACY_PAGE, page.url, title, items);
  });
  timer.complete(`listed ${pluraliseWithCount(toList.length, "old site page")} not on NGX yet, out of ${pluraliseWithCount(pages.length, "page")} read; ${pluraliseWithCount(alreadyStored.size, "file")} already stored on this site`);
  return {groups, failed};
}

function markUnreachablePages(groups: ContentMigrationGroup[], failed: Record<string, string>): ContentMigrationGroup[] {
  return groups.map(group => ({
    ...group,
    items: group.items.map(item => {
      const normalised = normalisedLegacyUrl(absoluteUrl(item.currentUrl));
      const failure = item.documentType === ContentMigrationDocumentType.PAGE && normalised ? failed[normalised] : null;
      return failure ? {...item, selected: false, errorMessage: `This old page no longer exists on the old site (${failure})`} : item;
    })
  }));
}

const VISIBILITY_ORDER: ContentMigrationVisibility[] = [
  ContentMigrationVisibility.ON_PAGE,
  ContentMigrationVisibility.SHARED_SECTION,
  ContentMigrationVisibility.HELP_PAGE,
  ContentMigrationVisibility.NOT_ON_NGX_YET,
  ContentMigrationVisibility.NOT_SHOWN
];

function inDisplayOrder(groups: ContentMigrationGroup[]): ContentMigrationGroup[] {
  return VISIBILITY_ORDER.flatMap(visibility => groups.filter(group => group.visibility === visibility).sort(sortBy("sourceTitle")));
}

export async function scanForExternalContent(request: ContentMigrationScanRequest, fetchHtml: HtmlFetcher = fetchLegacyHtml, fileCheck: () => Promise<StoredFileCheck> = storedFileCheck): Promise<ContentMigrationScanResult> {
  const timer = createProcessTimer("scanForExternalContent", debugLog);
  debugLog("scanForExternalContent:scan request:", request);
  const legacy = await legacyPageTargets(request.hostPattern);
  const context: ContentMigrationScanContext = {hostPattern: request.hostPattern, legacyHost: legacy.legacyHost, pageTargets: legacy.pageTargets, savedOldPages: legacy.savedOldPages};

  const scans: Promise<ContentMigrationGroup[]>[] = [
    request.scanAlbums ? scanContentMetadata(context) : null,
    request.scanPageContent ? scanPageContent(context) : null,
    request.scanContentText !== false ? scanContentText(context) : null,
    request.scanGroupEvents ? scanGroupEvents(context, RamblersEventType.GROUP_WALK) : null,
    request.scanSocialEvents ? scanGroupEvents(context, RamblersEventType.GROUP_EVENT) : null,
    request.scanCommitteeFiles !== false ? scanCommitteeFiles(context) : null
  ].filter(scan => !!scan);

  const contentGroups = (await Promise.all(scans)).flat();
  const linkedPages = contentGroups.flatMap(group => group.items).filter(item => item.documentType === ContentMigrationDocumentType.PAGE).map(item => absoluteUrl(item.currentUrl));
  const legacyScan = legacy.legacyHost && request.followLinkedPages !== false
    ? await scanLegacyPages(context, [...linkedPages, ...legacy.knownPages, `https://${request.hostPattern}/`], fetchHtml, fileCheck)
    : {groups: [], failed: {}};
  const allGroups = inDisplayOrder([
    ...markUnreachablePages(contentGroups, legacyScan.failed),
    ...groupedByOldSiteFolder(legacyScan.groups)
  ]);

  const totalItems = allGroups.reduce((sum, group) => sum + group.items.length, 0);
  const scanDurationMs = timer.elapsed();
  timer.complete(`found ${pluraliseWithCount(totalItems, "item")} in ${pluraliseWithCount(allGroups.length, "group")}`);

  return {
    hostPattern: request.hostPattern,
    groups: allGroups,
    totalItems,
    totalPages: allGroups.length,
    scanDurationMs
  };
}

function extractHost(url: string, hosts: Set<string>): void {
  try {
    const parsed = new URL(url);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      if (!parsed.hostname.includes("amazonaws.com") && !parsed.hostname.includes("localhost")) {
        hosts.add(parsed.hostname);
      }
    }
  } catch {
  }
}

function extractHostsFromColumn(column: PageContentColumn, hosts: Set<string>): void {
  if (column.imageSource) {
    extractHost(column.imageSource, hosts);
  }
  if (column.href && isExternalDocumentUrl(column.href)) {
    extractHost(column.href, hosts);
  }
  if (column.contentText) {
    extractHostsFromText(column.contentText, hosts);
  }
  if (column.rows && isArray(column.rows)) {
    column.rows.forEach((nestedRow: PageContentRow) => {
      (nestedRow.columns || []).forEach((nestedColumn: PageContentColumn) => {
        extractHostsFromColumn(nestedColumn, hosts);
      });
    });
  }
}

export async function scanForUniqueHosts(): Promise<string[]> {
  const timer = createProcessTimer("scanForUniqueHosts", debugLog);
  await mongooseClient.connect(debugLog);

  const hosts = new Set<string>();

  const [allMetadata, allPages, allCommitteeFiles] = await Promise.all([
    contentMetadata.find({}).exec(),
    pageContent.find({}).exec(),
    committeeFile.find({}).exec()
  ]);
  timer.log(`queried ${pluraliseWithCount(allMetadata.length, "album")}, ${pluraliseWithCount(allPages.length, "page")}, ${pluraliseWithCount(allCommitteeFiles.length, "committee file")}`);

  allMetadata.forEach((doc: any) => {
    const metadata: ContentMetadata = transforms.toObjectWithId(doc);
    if (metadata.coverImage) {
      extractHost(metadata.coverImage, hosts);
    }
    (metadata.files || []).forEach((file: ContentMetadataItem) => {
      if (file.image) {
        extractHost(file.image, hosts);
      }
    });
  });

  allPages.forEach((doc: any) => {
    const page: PageContent = transforms.toObjectWithId(doc);
    (page.rows || []).forEach((row: PageContentRow) => {
      (row.columns || []).forEach((column: PageContentColumn) => {
        extractHostsFromColumn(column, hosts);
      });
    });
  });

  allCommitteeFiles.forEach((doc: any) => {
    const file: CommitteeFile = transforms.toObjectWithId(doc);
    const awsFileName = file.fileNameData?.awsFileName;
    if (awsFileName && isExternalDocumentUrl(awsFileName)) {
      extractHost(awsFileName, hosts);
    }
  });

  const uniqueHosts = Array.from(hosts).sort();
  timer.complete(`found ${pluraliseWithCount(uniqueHosts.length, "unique host")}: ${JSON.stringify(uniqueHosts)}`);
  return uniqueHosts;
}
