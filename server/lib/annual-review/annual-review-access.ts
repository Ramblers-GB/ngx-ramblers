import { randomBytes } from "crypto";
import { NextFunction, Request, Response } from "express";
import { isArray, isNumber, isString, pick } from "es-toolkit/compat";
import { systemConfig } from "../config/system-config";
import { annualReviewAdminAllowed, annualReviewsEnabled } from "../../../projects/ngx-ramblers/src/app/functions/annual-review-access";
import { MemberCookie } from "../../../projects/ngx-ramblers/src/app/models/member.model";
import {
  ANNUAL_REVIEW_MAX_PHOTOS,
  AnnualReview,
  AnnualReviewContent,
  AnnualReviewContribution,
  AnnualReviewFigure,
  AnnualReviewPhoto,
  AnnualReviewSection,
  AnnualReviewSectionStatus,
  AnnualReviewStatus
} from "../../../projects/ngx-ramblers/src/app/models/annual-review.model";
import { RootFolder } from "../../../projects/ngx-ramblers/src/app/models/system.model";

const TITLE_LENGTH = 160;
const LINE_LENGTH = 600;
const BODY_LENGTH = 60000;
const PHOTO_SOURCE = new RegExp(`^${RootFolder.siteContent}/[\\w.-]+$`);

export function annualReviewToken(): string {
  return randomBytes(24).toString("base64url");
}

export function requireAnnualReviewAdmin(req: Request, res: Response, next: NextFunction): void {
  if (annualReviewAdminAllowed(req.user as Partial<MemberCookie>)) {
    next();
  } else {
    res.status(403).json({error: "Annual Review Admin permission required"});
  }
}

export async function requireAnnualReviewsEnabled(_req: Request, res: Response, next: NextFunction): Promise<void> {
  const enabled = await systemConfig().then(annualReviewsEnabled).catch(() => false);
  if (enabled) {
    next();
  } else {
    res.status(404).json({error: "Annual Reviews are only available on an area's website"});
  }
}

function textOf(value: unknown, length: number): string {
  return isString(value) ? value.trim().slice(0, length) : "";
}

function positiveNumber(value: unknown): number | null {
  return isNumber(value) && value > 0 ? Math.round(value) : null;
}

export function photosFrom(photos: unknown, existing: AnnualReviewPhoto[]): AnnualReviewPhoto[] {
  const known = (existing || []).map(photo => photo.imageSource);
  return (isArray(photos) ? photos : [])
    .filter(photo => isString(photo?.imageSource) && (PHOTO_SOURCE.test(photo.imageSource) || known.includes(photo.imageSource)))
    .slice(0, Math.max(ANNUAL_REVIEW_MAX_PHOTOS, known.length))
    .map(photo => ({
      imageSource: photo.imageSource,
      ...(isString(photo.printSource) && PHOTO_SOURCE.test(photo.printSource) ? {printSource: photo.printSource} : {}),
      caption: textOf(photo.caption, LINE_LENGTH),
      width: positiveNumber(photo.width),
      height: positiveNumber(photo.height)
    }));
}

export function figuresFrom(figures: unknown): AnnualReviewFigure[] {
  return (isArray(figures) ? figures : [])
    .map(figure => ({value: textOf(figure?.value, 20), label: textOf(figure?.label, 60)}))
    .filter(figure => figure.value && figure.label)
    .slice(0, 8);
}

export function contributionFrom(contribution: Partial<AnnualReviewContribution> | null | undefined, existing: AnnualReviewSection): AnnualReviewContribution {
  return {
    title: textOf(contribution?.title, TITLE_LENGTH) || existing.title,
    summary: textOf(contribution?.summary, LINE_LENGTH),
    body: textOf(contribution?.body, BODY_LENGTH),
    pullQuote: textOf(contribution?.pullQuote, LINE_LENGTH),
    photos: photosFrom(contribution?.photos, existing.photos),
    figures: figuresFrom(contribution?.figures)
  };
}

export function publicReview(review: AnnualReview): AnnualReview {
  return pick(review, ["id", "path", "year", "title", "organisation", "introduction", "cover", "figures", "eventText", "credits", "pdfFile", "contentWidth", "fullScreen", "status"]) as AnnualReview;
}

export function publicSection(section: AnnualReviewSection): AnnualReviewSection {
  return pick(section, ["id", "reviewId", "slug", "title", "summary", "chapter", "layout", "order", "body", "byline", "pullQuote", "photos", "figures", "logo", "status"]) as AnnualReviewSection;
}

export function approvedContent(review: AnnualReview, sections: AnnualReviewSection[]): AnnualReviewContent {
  return previewContent(review, sections.filter(section => section.status === AnnualReviewSectionStatus.APPROVED));
}

export function publishedContent(review: AnnualReview, sections: AnnualReviewSection[]): AnnualReviewContent {
  return review.status === AnnualReviewStatus.PUBLISHED
    ? approvedContent(review, sections)
    : {review: pick(review, ["id", "path", "year", "title", "organisation", "status"]) as AnnualReview, sections: []};
}

export function previewContent(review: AnnualReview, sections: AnnualReviewSection[]): AnnualReviewContent {
  return {review: publicReview(review), sections: sections.map(publicSection)};
}

export function sectionForNewReview(section: AnnualReviewSection, reviewId: string): Omit<AnnualReviewSection, "id"> {
  return {
    reviewId,
    slug: section.slug,
    title: section.title,
    chapter: section.chapter,
    layout: section.layout,
    order: section.order,
    groupCode: section.groupCode,
    contributorMemberId: section.contributorMemberId,
    contributorName: section.contributorName,
    byline: section.byline || section.contributorName,
    contributorEmail: section.contributorEmail,
    status: AnnualReviewSectionStatus.NOT_STARTED,
    photos: [],
    figures: [],
    token: annualReviewToken()
  };
}

export function cleanPath(path: unknown): string {
  return isString(path) ? path.trim().toLowerCase().replace(/^\/+|\/+$/g, "") : "";
}
