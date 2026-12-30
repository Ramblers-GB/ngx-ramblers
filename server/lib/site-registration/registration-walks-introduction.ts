import { PageContent, PageContentRow, PageContentType } from "../../../projects/ngx-ramblers/src/app/models/content-text.model";
import { SiteMigrationConfig } from "../../../projects/ngx-ramblers/src/app/models/migration-config.model";
import { AccessLevel } from "../../../projects/ngx-ramblers/src/app/models/member-resource.model";
import { contentHtmlFromPage } from "../migration/content-root";
import { withoutLayoutImages } from "../migration/image-filter";
import { coerceList } from "../migration/text-exclusions";
import { htmlToMarkdown } from "../migration/turndown-service-factory";
import { fetchPublicSiteHtml } from "./public-site-fetch";
import { textsIn } from "./registration-page-finish";
import { isRamblersWalksListing, registrationSourceMenu, withRowsUnderHeading } from "./registration-content";

const SHORTEST_INTRODUCTION_PARAGRAPH = 40;
const REPEATED_PARAGRAPH_SHARE = 0.7;

export function openingParagraphs(markdown: string): string[] {
  const blocks = markdown.split(/\n\s*\n/).map(block => block.trim()).filter(Boolean);
  const firstOther = blocks.findIndex(block => /^(#|\||[-*+] |\d+\. |!?\[[^\]]*\]\([^)]*\)$)/.test(block));
  return (firstOther === -1 ? blocks : blocks.slice(0, firstOther)).filter(block => block.length >= SHORTEST_INTRODUCTION_PARAGRAPH);
}

export function walksListingLinks(markdown: string, website: string): string[] {
  const host = new URL(website).host;
  return [...markdown.matchAll(/\[([^\]]+)\]\((https?:[^)\s]+)/g)]
    .filter(match => URL.canParse(match[2]) && new URL(match[2]).host === host)
    .filter(match => isRamblersWalksListing("", match[1], new URL(match[2]).pathname.replace(/\/+$/, "").replace(/\.(html?|php|aspx?)$/i, "")))
    .map(match => match[2]);
}

async function pageMarkdown(url: string, migration: SiteMigrationConfig): Promise<string> {
  const html = await fetchPublicSiteHtml(url).catch(() => "");
  return htmlToMarkdown(withoutLayoutImages(contentHtmlFromPage(html, url, migration.contentSelector, coerceList(migration.excludeSelectors)), url), url);
}

export async function walksIntroduction(website: string, migration: SiteMigrationConfig): Promise<PageContentRow[]> {
  const menuUrls = registrationSourceMenu(await fetchPublicSiteHtml(website), website).filter(item => item.walksListing).map(item => item.url);
  const menuPages = await Promise.all(menuUrls.map(url => pageMarkdown(url, migration)));
  const programmeUrls = [...new Set(menuPages.flatMap(markdown => walksListingLinks(markdown, website)))].filter(url => !menuUrls.includes(url));
  const programmePages = await Promise.all(programmeUrls.map(url => pageMarkdown(url, migration)));
  const paragraphs = [...menuPages.flatMap(openingParagraphs), ...programmePages.flatMap(openingParagraphs)];
  const contentText = [...new Set(paragraphs)].join("\n\n");
  return contentText ? [{type: PageContentType.TEXT, maxColumns: 1, showSwiper: false, columns: [{columns: 12, accessLevel: AccessLevel.PUBLIC, contentText}]}] : [];
}

function paragraphsOf(text: string): string[] {
  return (text || "").split(/\n\s*\n/).map(paragraph => paragraph.trim()).filter(Boolean);
}

function distinctWords(text: string): Set<string> {
  return new Set(text.replace(/\]\([^)]*\)/g, "").toLowerCase().match(/[a-z0-9]+/g) || []);
}

function paragraphsNotOn(pages: PageContent[], contentText: string): string {
  const existing = pages.flatMap(page => paragraphsOf(textsIn(page.rows).join("\n\n"))).map(distinctWords);
  return paragraphsOf(contentText).filter(paragraph => {
    const words = [...distinctWords(paragraph)];
    return !existing.some(other => words.filter(word => other.has(word)).length >= words.length * REPEATED_PARAGRAPH_SHARE);
  }).join("\n\n");
}

export function withWalksIntroduction(page: PageContent, introduction: PageContentRow[], otherPages: PageContent[] = []): PageContent {
  const introduced = introduction.flatMap(row => paragraphsOf(row.columns[0].contentText));
  const earlierIntroduction = (row: PageContentRow) => row.type === PageContentType.TEXT && (row.migrationPlaceholder || paragraphsOf(row.columns?.[0]?.contentText).some(paragraph => introduced.includes(paragraph)));
  const rows = introduction.map(row => ({...row, migrationPlaceholder: true, columns: row.columns.map(column => ({...column, contentText: paragraphsNotOn(otherPages, column.contentText)}))}))
    .filter(row => row.columns[0].contentText);
  const remaining = {...page, rows: (page.rows || []).filter(row => !earlierIntroduction(row))};
  return rows.length === 0 ? remaining : withRowsUnderHeading(remaining, rows);
}
