import { DateTime } from "luxon";
import { chunk, clamp, findLastIndex, isNull, maxBy, minBy, values } from "es-toolkit/compat";
import {
  ANNUAL_REVIEW_MAX_WIDTH,
  ANNUAL_REVIEW_MIN_WIDTH,
  ANNUAL_REVIEW_WIDTH_STEP,
  AnnualReview,
  AnnualReviewBody,
  AnnualReviewBodyPart,
  AnnualReviewChapter,
  AnnualReviewChapterContent,
  AnnualReviewPath,
  AnnualReviewLayout,
  AnnualReviewPaper,
  AnnualReviewPhoto,
  AnnualReviewQuoteWords,
  AnnualReviewProgress,
  AnnualReviewSection,
  AnnualReviewSectionStatus,
  AnnualReviewStatus,
  AnnualReviewVenue
} from "../models/annual-review.model";
import { PageContent } from "../models/content-text.model";
import { StoredValue } from "../models/ui-actions.model";

const DATE_IN_PATH = /\b\d{4}-\d{2}-\d{2}\b/;
const DATE_IN_WORDS = "d MMMM yyyy";
const DAY_ENDING = /\b(\d{1,2})(?:st|nd|rd|th)\b/g;
const POSTCODE = /\b[A-Z]{1,2}\d[A-Z\d]?\s?\d[A-Z]{2}\b/;
const PHOTO_MARKER = /^[ \t]*\\?\[photo (\d+)\\?\][ \t]*$/gim;
const FEATURE_WIDTH = 1500;
const PIXELS_PER_UNIT = 16;
const SUMMARY_LENGTH = 170;
const SCENE_WIDTH = 800;
const PHOTOS_ACROSS = 3;
const SHORT_STORY_LENGTH = 1100;
const PAGE_TO_FIND = "page 00";
const LONGEST_TIME_MAKING_FILES_MS = 15 * 60 * 1000;
const SCENE_SHAPE = {min: 1.2, max: 2};

export const ANNUAL_REVIEW_CHAPTER_TITLES: Record<AnnualReviewChapter, string> = {
  [AnnualReviewChapter.WELCOME]: "Welcome",
  [AnnualReviewChapter.GROUPS]: "Around the groups",
  [AnnualReviewChapter.FEATURES]: "Stories and walks",
  [AnnualReviewChapter.PATHS]: "Protecting our paths",
  [AnnualReviewChapter.MEETING]: "Annual General Meeting"
};

export const ANNUAL_REVIEW_SECTION_STATUS_LABELS: Record<AnnualReviewSectionStatus, string> = {
  [AnnualReviewSectionStatus.NOT_STARTED]: "Not started",
  [AnnualReviewSectionStatus.DRAFT]: "Being written",
  [AnnualReviewSectionStatus.SUBMITTED]: "Ready to check",
  [AnnualReviewSectionStatus.CHANGES_REQUESTED]: "Changes asked for",
  [AnnualReviewSectionStatus.APPROVED]: "Approved"
};

export function sectionsInOrder(sections: AnnualReviewSection[]): AnnualReviewSection[] {
  const chapters = values(AnnualReviewChapter);
  return [...(sections || [])].sort((first, second) =>
    chapters.indexOf(first.chapter) - chapters.indexOf(second.chapter) || first.order - second.order || first.title.localeCompare(second.title));
}

export function chaptersFrom(sections: AnnualReviewSection[]): AnnualReviewChapterContent[] {
  const ordered = sectionsInOrder(sections);
  return values(AnnualReviewChapter)
    .map(chapter => ({
      chapter,
      title: ANNUAL_REVIEW_CHAPTER_TITLES[chapter],
      sections: ordered.filter(section => section.chapter === chapter)
    }))
    .filter(chapter => chapter.sections.length > 0);
}

export function photoMarker(position: number): string {
  return `[photo ${position}]`;
}

export function annualReviewBody(section: Pick<AnnualReviewSection, "body" | "photos">): AnnualReviewBody {
  const photos: AnnualReviewPhoto[] = section?.photos || [];
  const pieces = (section?.body || "").split(PHOTO_MARKER);
  const placed = new Set<number>([0]);
  const parts = pieces.reduce((collected: AnnualReviewBodyPart[], piece, index) => {
    if (index % 2 === 0) {
      return piece.trim() ? [...collected, {markdown: piece.trim()}] : collected;
    } else {
      const photoIndex = Number(piece) - 1;
      if (photos[photoIndex] && !placed.has(photoIndex)) {
        placed.add(photoIndex);
        return [...collected, {photo: photos[photoIndex]}];
      } else {
        return collected;
      }
    }
  }, []);
  return {lead: photos[0] || null, parts, gallery: photos.filter((_, index) => !placed.has(index))};
}

export function bodyAfterPhotoRemoved(body: string, removedPosition: number): string {
  return (body || "")
    .replace(PHOTO_MARKER, (marker, digits) => {
      const position = Number(digits);
      if (position === removedPosition) {
        return "";
      } else {
        return position > removedPosition ? photoMarker(position - 1) : marker;
      }
    })
    .replace(/\n{3,}/g, "\n\n");
}

export function bodyAfterPhotosSwapped(body: string, firstPosition: number, secondPosition: number): string {
  return (body || "").replace(PHOTO_MARKER, (marker, digits) => {
    const position = Number(digits);
    if (position === firstPosition) {
      return photoMarker(secondPosition);
    } else {
      return position === secondPosition ? photoMarker(firstPosition) : marker;
    }
  });
}

export function photoFillsScreen(photo: AnnualReviewPhoto | null): boolean {
  return (photo?.width || 0) >= FEATURE_WIDTH && photo.width > (photo.height || 0);
}

function suitsScene(photo: AnnualReviewPhoto): boolean {
  const shape = (photo.width || 0) / (photo.height || 1);
  return !!photo.caption && !/\bmaps?\b/i.test(photo.caption) && photo.width >= SCENE_WIDTH && shape >= SCENE_SHAPE.min && shape <= SCENE_SHAPE.max;
}

export function chapterPhoto(chapter: AnnualReviewChapterContent): AnnualReviewPhoto | null {
  const insideStories = chapter.sections.map(section => (section.photos || []).slice(1).filter(suitsScene));
  const openingStories = chapter.sections.slice(1).map(section => (section.photos || []).slice(0, 1).filter(suitsScene));
  return [insideStories, openingStories]
    .map(stories => maxBy(maxBy(stories, photos => photos.length), photo => photo.width * photo.height))
    .find(Boolean) || null;
}

export function automaticWidth(screenWidth: number): number {
  return clamp(screenWidth * .56 / PIXELS_PER_UNIT, 41, 60);
}

export function nearestWidth(width: number): number {
  return clamp(Math.round(width / ANNUAL_REVIEW_WIDTH_STEP) * ANNUAL_REVIEW_WIDTH_STEP, ANNUAL_REVIEW_MIN_WIDTH, ANNUAL_REVIEW_MAX_WIDTH);
}

export function annualReviewFilesBeingMade(review: AnnualReview | null, now: number): boolean {
  return !!review?.filesStartedAt && now - review.filesStartedAt < LONGEST_TIME_MAKING_FILES_MS;
}

export function annualReviewFilesInterrupted(review: AnnualReview | null, now: number): boolean {
  return !!review?.filesStartedAt && !annualReviewFilesBeingMade(review, now);
}

export function annualReviewName(review: AnnualReview): string {
  return [review.organisation, review.title, review.year].filter(Boolean).join(" ");
}

export function annualReviewPreviewPath(review: AnnualReview): string {
  return `/${AnnualReviewPath.ROOT}/${AnnualReviewPath.PREVIEW}/${review.previewToken}`;
}

export function reviewBelongsOnPage(review: AnnualReview, path: string): boolean {
  return !!path && (review.path === path || review.path.replace(/\/[^/]+$/, "") === path);
}

export function reviewVenue(sections: AnnualReviewSection[], eventText: string | null): AnnualReviewVenue | null {
  const meeting = (sections || []).filter(section => section.chapter === AnnualReviewChapter.MEETING);
  const venue = minBy(meeting.filter(section => POSTCODE.test(section.body || "")), section => section.body.length);
  return venue ? {sectionId: venue.id, postcode: venue.body.match(POSTCODE)[0], wording: [eventText, ...meeting.map(section => section.body)].filter(Boolean).join("\n")} : null;
}

export function meetingPageFrom(pages: PageContent[], wording: string): PageContent | null {
  const words = wording.replace(DAY_ENDING, "$1");
  const dated = pages.map(page => ({page, date: page.path.match(DATE_IN_PATH)?.[0]}));
  const named = dated.find(item => item.date && new RegExp(`\\b${DateTime.fromISO(item.date).toFormat(DATE_IN_WORDS)}\\b`).test(words));
  return (named || dated.find(item => !item.date))?.page || null;
}

export function photoIsPortrait(photo: AnnualReviewPhoto | null): boolean {
  return (photo?.height || 0) > (photo?.width || 0);
}

export function sectionSummary(section: AnnualReviewSection): string {
  if (section?.summary) {
    return section.summary;
  } else {
    const plain = (section?.body || "")
      .replace(PHOTO_MARKER, "")
      .replace(/^#+.*$/gm, "")
      .replace(/^\|.*$/gm, "")
      .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
      .replace(/<br\s*\/?>/g, " ")
      .replace(/[*_>#\\]/g, "")
      .replace(/\s+/g, " ")
      .trim();
    return plain.length <= SUMMARY_LENGTH ? plain : `${plain.slice(0, plain.lastIndexOf(" ", SUMMARY_LENGTH))}…`;
  }
}

export function readingMinutes(section: AnnualReviewSection): number {
  return Math.max(1, Math.round((section?.body || "").split(/\s+/).filter(Boolean).length / 220));
}

export function reviewProgress(sections: AnnualReviewSection[]): AnnualReviewProgress {
  const withStatus = (...statuses: AnnualReviewSectionStatus[]) => (sections || []).filter(section => statuses.includes(section.status)).length;
  return {
    total: (sections || []).length,
    received: withStatus(AnnualReviewSectionStatus.SUBMITTED, AnnualReviewSectionStatus.APPROVED),
    approved: withStatus(AnnualReviewSectionStatus.APPROVED)
  };
}

export function contributorCanEdit(reviewStatus: AnnualReviewStatus, sectionStatus: AnnualReviewSectionStatus): boolean {
  return reviewStatus === AnnualReviewStatus.COLLECTING && sectionStatus !== AnnualReviewSectionStatus.APPROVED;
}

export function annualReviewSlug(title: string): string {
  return (title || "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f'’]/g, "").replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

function bodyBlocks(body: string): string[] {
  return (body || "").split(/\n{2,}/).map(block => block.trim()).filter(Boolean);
}

function markerPosition(block: string): number | null {
  const match = block.match(/^\\?\[photo (\d+)\\?\]$/i);
  return match ? Number(match[1]) : null;
}

export function bodyParagraphs(body: string): string[] {
  return bodyBlocks(body).filter(block => isNull(markerPosition(block)));
}

export function photoPlacement(body: string, position: number): number | null {
  const blocks = bodyBlocks(body);
  const index = blocks.findIndex(block => markerPosition(block) === position);
  return index >= 0 ? blocks.slice(0, index).filter(block => isNull(markerPosition(block))).length : null;
}

export function bodyWithPhotoPlaced(body: string, position: number, paragraph: number | null): string {
  const blocks = bodyBlocks(body).filter(block => markerPosition(block) !== position);
  if (isNull(paragraph)) {
    return blocks.join("\n\n");
  } else {
    const placement = blocks.reduce((found, block, index) =>
      isNull(markerPosition(block)) && found.paragraphs < paragraph ? {paragraphs: found.paragraphs + 1, after: index + 1} : found, {paragraphs: 0, after: 0});
    return [...blocks.slice(0, placement.after), photoMarker(position), ...blocks.slice(placement.after)].join("\n\n");
  }
}

function middleOf(blocks: string[]): number {
  const middle = Math.floor(blocks.length / 2);
  return blocks[middle - 1]?.startsWith("#") ? middle - 1 : middle;
}

export function partsForBooklet(parts: AnnualReviewBodyPart[], closingPhotos: AnnualReviewPhoto[]): AnnualReviewBodyPart[] {
  const everyPart: AnnualReviewBodyPart[] = [...parts, ...closingPhotos.map(photo => ({photo}))];
  const lastText = findLastIndex(everyPart, part => !!part.markdown);
  const closing = everyPart.slice(lastText + 1);
  if (lastText < 0 || closing.length === 0) {
    return everyPart;
  } else {
    const blocks = bodyBlocks(everyPart[lastText].markdown);
    const middle = middleOf(blocks);
    return [
      ...everyPart.slice(0, lastText),
      ...(middle > 0 ? [{markdown: blocks.slice(0, middle).join("\n\n")}] : []),
      ...closing,
      {markdown: blocks.slice(middle).join("\n\n")}
    ];
  }
}

function printedAddress(href: string, host: string): string {
  const relative = href.startsWith("/");
  const url = new URL(href, `https://${host}`);
  return [relative ? host : url.host.replace(/^www\./, ""), url.search ? "" : url.pathname.replace(/\/$/, "")].join("");
}

function printedLink(link: string, text: string, href: string, inTable: boolean, paper: AnnualReviewPaper): string {
  const slug = href.match(/[?&]section=([^&#]+)/)?.[1];
  const anchor = paper.anchors[slug];
  if (slug) {
    return anchor ? `[${/\bpage\b/i.test(text) ? PAGE_TO_FIND : text}](${anchor})` : link;
  } else if (href.includes(StoredValue.CONTACT_US)) {
    const address = printedAddress(href, paper.host);
    return inTable ? `[${address}](${href})` : `[${text}](${href}) at ${address}`;
  } else {
    return link;
  }
}

export function wordsForPaper(markdown: string, paper: AnnualReviewPaper): string {
  return markdown.split("\n")
    .map(line => line
      .replace(/\bthe (\[[^\]]*\bpage\b[^\]]*\]\([^)\s]*[?&]section=([^&)\s]+))/gi, (match, link, slug) => paper.anchors[slug] ? link : match)
      .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (link, text, href) => printedLink(link, text, href, line.startsWith("|"), paper)))
    .join("\n");
}

export function storyIsShort(section: AnnualReviewSection): boolean {
  return (section?.body || "").length < SHORT_STORY_LENGTH && section?.layout !== AnnualReviewLayout.GALLERY;
}

export function photoRows(photos: AnnualReviewPhoto[]): AnnualReviewPhoto[][] {
  const rows = Math.ceil(photos.length / PHOTOS_ACROSS);
  const across = Math.floor(photos.length / (rows || 1));
  const fuller = photos.length - across * rows;
  const sparse = (rows - fuller) * across;
  return photos.length === 0 ? [] : [...chunk(photos.slice(0, sparse), across), ...chunk(photos.slice(sparse), across + 1)];
}

export function quoteWords(quote: string): AnnualReviewQuoteWords {
  const typed = (quote || "").trim().replace(/^["“]([^"“”]*)["”]$/, "$1").trim();
  const marked = /^["“][^]*["”]$/.test(typed);
  const words = (marked ? typed : typed.replace(/["“]([^"“”]*)["”]/g, "‘$1’")).split(/\s+/);
  return {first: words.length > 1 ? words[0] : "", middle: words.slice(1, -1).join(" "), last: words[words.length - 1], marked};
}

export function partsWithPullQuote(parts: AnnualReviewBodyPart[], quote: string): AnnualReviewBodyPart[] {
  if (!quote?.trim()) {
    return parts;
  } else {
    const [first, ...others] = parts;
    const blocks = bodyBlocks(first?.markdown);
    const middle = Math.ceil(blocks.length / 2);
    const cut = blocks[middle - 1]?.startsWith("#") ? middle - 1 : middle;
    return [
      ...(cut > 0 ? [{markdown: blocks.slice(0, cut).join("\n\n")}] : []),
      {quote},
      ...(blocks.length > cut ? [{markdown: blocks.slice(cut).join("\n\n")}] : []),
      ...(first && !first.markdown ? [first] : []),
      ...others
    ];
  }
}
