import { clamp, isNull, values } from "es-toolkit/compat";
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
  AnnualReviewPhoto,
  AnnualReviewProgress,
  AnnualReviewSection,
  AnnualReviewSectionStatus,
  AnnualReviewStatus
} from "../models/annual-review.model";

const PHOTO_MARKER = /^[ \t]*\\?\[photo (\d+)\\?\][ \t]*$/gim;
const FEATURE_WIDTH = 1500;
const PIXELS_PER_UNIT = 16;
const SUMMARY_LENGTH = 170;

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

export function automaticWidth(screenWidth: number): number {
  return clamp(screenWidth * .56 / PIXELS_PER_UNIT, 41, 60);
}

export function nearestWidth(width: number): number {
  return clamp(Math.round(width / ANNUAL_REVIEW_WIDTH_STEP) * ANNUAL_REVIEW_WIDTH_STEP, ANNUAL_REVIEW_MIN_WIDTH, ANNUAL_REVIEW_MAX_WIDTH);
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
