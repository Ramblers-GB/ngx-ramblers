import debug from "debug";
import { envConfig } from "../env-config/env-config";
import {
  ContentMigrationDocumentType,
  ExternalContentReference,
  RootFolder
} from "../../../projects/ngx-ramblers/src/app/models/system.model";
import {
  AlbumData,
  AlbumView,
  DEFAULT_GALLERY_OPTIONS,
  DEFAULT_TIMELINE_OPTIONS,
  NEW_ALBUM_GRID_OPTIONS,
  PageContent,
  PageContentRow,
  PageContentType
} from "../../../projects/ngx-ramblers/src/app/models/content-text.model";
import { AccessLevel } from "../../../projects/ngx-ramblers/src/app/models/member-resource.model";
import { OldSiteArea, OldSiteFile, OldSiteSaveResult } from "../models/legacy-site-crawl.model";
import { ContentMigrationModels } from "./content-migration-models";
import {
  fileNameFromStoredKey,
  linkForStoredKey,
  imageListNameForFolder,
  oldSiteFolder,
  oldSiteSlug,
  readablePath,
  savedFromLine
} from "./legacy-site-crawl";
import { dateTimeNow, dateTimeNowAsValue } from "../shared/dates";
import { pluraliseWithCount } from "../shared/string-utils";

const debugLog = debug(envConfig.logNamespace("old-site-review"));
debugLog.enabled = true;

function areaTitle(folder: string): string {
  return `Old site › ${readablePath(folder)}`;
}

export function oldSiteAreas(items: ExternalContentReference[], urlMapping: Record<string, string>): OldSiteArea[] {
  const byFolder = items.reduce((acc, item) => {
    const folder = oldSiteFolder(item.sourcePath);
    const key = folder.toLowerCase();
    const area: OldSiteArea = acc.get(key) || {folder, slug: oldSiteSlug(folder), title: areaTitle(folder), pages: [], files: []};
    if (item.documentType === ContentMigrationDocumentType.PAGE) {
      area.pages.push({url: item.currentUrl, title: item.sourceTitle});
    } else if (urlMapping[item.currentUrl]) {
      const file: OldSiteFile = {
        url: item.currentUrl,
        key: urlMapping[item.currentUrl],
        fileName: decodeURIComponent(item.currentUrl.split("/").pop() || item.currentUrl),
        pageTitle: item.sourceTitle,
        image: item.documentType === ContentMigrationDocumentType.IMAGE
      };
      area.files.push(file);
    }
    acc.set(key, area);
    return acc;
  }, new Map<string, OldSiteArea>());
  return [...byFolder.values()].sort((a, b) => a.title.localeCompare(b.title));
}

function textRow(contentText: string): PageContentRow {
  return {
    type: PageContentType.TEXT,
    maxColumns: 1,
    showSwiper: false,
    columns: [{columns: 12, contentText, accessLevel: AccessLevel.COMMITTEE}]
  };
}

function albumFor(name: string, title: string): AlbumData {
  return {
    name,
    title,
    subtitle: null,
    showTitle: false,
    showCoverImageAndText: false,
    introductoryText: null,
    coverImageHeight: 400,
    coverImageVerticalPosition: 50,
    coverImageBorderRadius: 6,
    showPreAlbumText: false,
    preAlbumText: null,
    albumView: AlbumView.GRID,
    gridViewOptions: {...NEW_ALBUM_GRID_OPTIONS, showTitles: true, minColumns: 2, maxColumns: 4},
    galleryViewOptions: {...DEFAULT_GALLERY_OPTIONS},
    timelineViewOptions: {...DEFAULT_TIMELINE_OPTIONS},
    allowSwitchView: true,
    allowSocialShare: false,
    showSocialPostLinks: false,
    eventId: null,
    eventDate: null,
    eventType: "walks",
    createdAt: dateTimeNowAsValue(),
    createdBy: null,
    slideInterval: 5000,
    showIndicators: true,
    showStoryNavigator: false,
    height: null
  };
}

function albumRow(name: string, title: string): PageContentRow {
  return {
    type: PageContentType.ALBUM,
    maxColumns: 1,
    showSwiper: false,
    columns: [{columns: 12, contentText: "", accessLevel: AccessLevel.COMMITTEE}],
    carousel: albumFor(name, title)
  };
}

export function areaMarkdown(area: OldSiteArea, firstSave: boolean): string {
  const images = area.files.filter(file => file.image);
  const documents = area.files.filter(file => !file.image);
  const heading = firstSave
    ? [`# ${area.title}`, "", "Pictures and documents saved from this part of the old site before it closed. Use them to rebuild these pages here, then move them to where they belong.", ""]
    : [`## Saved ${dateTimeNow().toFormat("d MMMM yyyy")}`, ""];
  const pages = area.pages.length > 0 ? ["## Old pages", "", ...area.pages.map(page => `- **${page.title}**: ${savedFromLine(page.url)}`), ""] : [];
  const documentLines = documents.length > 0
    ? ["## Documents", "", ...documents.map(file => `- [${file.fileName}](${linkForStoredKey(file.key)}), from ${file.pageTitle}`), ""]
    : [];
  const pictures = images.length > 0 ? ["## Pictures", "", `${pluraliseWithCount(images.length, "picture")}, shown below.`] : [];
  return [...heading, ...pages, ...documentLines, ...pictures].join("\n").trim();
}

export function indexLine(area: OldSiteArea, basePath: string): string {
  const images = area.files.filter(file => file.image).length;
  const documents = area.files.length - images;
  return `- [${area.title}](/${basePath}/${area.slug}): ${pluraliseWithCount(area.pages.length, "old page")}, ${pluraliseWithCount(images, "picture")}, ${pluraliseWithCount(documents, "document")}`;
}

async function saveImageList(models: ContentMigrationModels, area: OldSiteArea): Promise<void> {
  const images = area.files.filter(file => file.image);
  const name = imageListNameForFolder(area.folder);
  const existing: any = await models.contentMetadata.findOne({name}).lean().exec();
  const known = new Set((existing?.files || []).map((file: any) => file.originalFileName));
  const now = dateTimeNowAsValue();
  const files = images
    .filter(file => !known.has(file.url))
    .map(file => ({image: fileNameFromStoredKey(file.key), originalFileName: file.url, text: `${file.pageTitle}: ${file.fileName}`, date: now, dateSource: "upload", tags: []}));
  if (files.length === 0) {
    debugLog("saveImageList:nothing new for", name);
  } else if (existing) {
    await models.contentMetadata.updateOne({_id: existing._id}, {$push: {files: {$each: files}}}).exec();
    debugLog("saveImageList:added", files.length, "pictures to", name);
  } else {
    await models.contentMetadata.create({rootFolder: RootFolder.carousels, name, files, imageTags: []});
    debugLog("saveImageList:created", name, "with", files.length, "pictures");
  }
}

async function saveAreaPage(models: ContentMigrationModels, area: OldSiteArea, path: string): Promise<void> {
  const name = imageListNameForFolder(area.folder);
  const hasImages = area.files.some(file => file.image);
  const existing: PageContent = await models.pageContent.findOne({path}).lean().exec() as PageContent;
  const hasAlbum = (existing?.rows || []).some(row => row.type === PageContentType.ALBUM && row.carousel?.name === name);
  const rows = [textRow(areaMarkdown(area, !existing)), ...(hasImages && !hasAlbum ? [albumRow(name, area.title)] : [])];
  if (existing) {
    await models.pageContent.updateOne({path}, {$push: {rows: {$each: rows}}}).exec();
  } else {
    await models.pageContent.create({path, rows});
  }
  debugLog("saveAreaPage:saved", path);
}

async function saveIndexPage(models: ContentMigrationModels, areas: OldSiteArea[], basePath: string): Promise<void> {
  const existing: PageContent = await models.pageContent.findOne({path: basePath}).lean().exec() as PageContent;
  const existingText = JSON.stringify(existing?.rows || []);
  const lines = areas.filter(area => !existingText.includes(`(/${basePath}/${area.slug})`)).map(area => indexLine(area, basePath));
  if (lines.length === 0) {
    debugLog("saveIndexPage:no new areas for", basePath);
  } else if (existing) {
    await models.pageContent.updateOne({path: basePath}, {$push: {rows: textRow(lines.join("\n"))}}).exec();
  } else {
    const intro = ["# Saved from the old site", "", "One page for each part of the old site that has not been rebuilt here yet, with its pictures and documents.", ""];
    await models.pageContent.create({path: basePath, rows: [textRow([...intro, ...lines].join("\n"))]});
  }
}

export async function saveOldSiteFiles(models: ContentMigrationModels, items: ExternalContentReference[], urlMapping: Record<string, string>, basePath: string): Promise<OldSiteSaveResult> {
  const areas = oldSiteAreas(items, urlMapping).filter(area => area.pages.length > 0 || area.files.length > 0);
  await areas.reduce(async (previous, area) => {
    await previous;
    const path = `${basePath}/${area.slug}`;
    if (area.files.some(file => file.image)) {
      await saveImageList(models, area);
    }
    await saveAreaPage(models, area, path);
  }, Promise.resolve());
  if (areas.length > 0) {
    await saveIndexPage(models, areas, basePath);
  }
  return {
    savedUrls: areas.flatMap(area => [...area.pages.map(page => page.url), ...area.files.map(file => file.url)]),
    pagePaths: areas
      .flatMap(area => area.pages.map(page => ({url: page.url, path: `${basePath}/${area.slug}`})))
      .reduce((acc, page) => ({...acc, [page.url]: page.path}), {} as Record<string, string>)
  };
}
