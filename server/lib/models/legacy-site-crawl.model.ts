export interface LegacySitePage {
  url: string;
  title: string;
  pathKey: string;
  files: string[];
}

export interface OldSitePageLink {
  url: string;
  title: string;
}

export interface OldSiteFile {
  url: string;
  key: string;
  fileName: string;
  pageTitle: string;
  image: boolean;
}

export interface OldSiteArea {
  folder: string;
  slug: string;
  title: string;
  pages: OldSitePageLink[];
  files: OldSiteFile[];
}

export interface OldSiteSaveResult {
  savedUrls: string[];
  pagePaths: Record<string, string>;
}

export type StoredFileCheck = (url: string) => Promise<boolean>;

export interface StoredFiles {
  fingerprints: Map<string, string>;
  largeFileSizes: Set<number>;
}

export interface OldSitePageToList {
  page: LegacySitePage;
  urls: string[];
}
