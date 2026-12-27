import debug from "debug";
import { isNull, isNumber, isString, pick, values } from "es-toolkit/compat";
import { NextFunction, Request, Response } from "express";
import { envConfig } from "../env-config/env-config";
import { annualReview } from "../mongo/models/annual-review";
import { annualReviewSection } from "../mongo/models/annual-review-section";
import { pageContent } from "../mongo/models/page-content";
import { toObjectWithId } from "../mongo/controllers/transforms";
import { memberFromRequest } from "../auth/request-member";
import { dateTimeNow, dateTimeNowAsValue } from "../shared/dates";
import { renderPdf } from "../shared/pdf-renderer";
import { PdfRenderError } from "../models/pdf-render.model";
import { putBufferDirect } from "../aws/aws-controllers";
import { isAwsUploadErrorResponse } from "../aws/aws-utils";
import { generateUid } from "../shared/string-utils";
import { systemConfig } from "../config/system-config";
import { Environment } from "../../../projects/ngx-ramblers/src/app/models/environment.model";
import { RootFolder } from "../../../projects/ngx-ramblers/src/app/models/system.model";
import { PageContentType } from "../../../projects/ngx-ramblers/src/app/models/content-text.model";
import { AccessLevel } from "../../../projects/ngx-ramblers/src/app/models/member-resource.model";
import { StoredValue } from "../../../projects/ngx-ramblers/src/app/models/ui-actions.model";
import { stripTrailingSlash } from "../../../projects/ngx-ramblers/src/app/functions/strings";
import { annualReviewAdminAllowed } from "../../../projects/ngx-ramblers/src/app/functions/annual-review-access";
import { annualReviewSlug, contributorCanEdit } from "../../../projects/ngx-ramblers/src/app/functions/annual-review";
import {
  ANNUAL_REVIEW_MAX_WIDTH,
  ANNUAL_REVIEW_MIN_WIDTH,
  AnnualReview,
  AnnualReviewChapter,
  AnnualReviewContributionForm,
  AnnualReviewContributionRequest,
  AnnualReviewCreateRequest,
  AnnualReviewLayout,
  AnnualReviewPath,
  AnnualReviewSection,
  AnnualReviewSectionStatus,
  AnnualReviewStatus
} from "../../../projects/ngx-ramblers/src/app/models/annual-review.model";
import { sectionsWithLogos } from "./annual-review-logos";
import { annualReviewToken, approvedContent, contributionFrom, figuresFrom, photosFrom, previewContent, publicReview, publicSection, publishedContent, sectionForNewReview } from "./annual-review-access";

const debugLog: debug.Debugger = debug(envConfig.logNamespace("annual-review"));
debugLog.enabled = true;
const SITE_ADDRESS_TIMEOUT_MS = 10000;

type Handler = (req: Request, res: Response) => Promise<void>;

function handled(handler: Handler): Handler {
  return async (req, res) => {
    try {
      await handler(req, res);
    } catch (error) {
      debugLog("request failed:", (error as Error).message);
      if (error instanceof PdfRenderError) {
        res.status(502).json({error: error.message});
      } else {
        res.status(500).json({error: "Something went wrong. Please try again."});
      }
    }
  };
}

function notFound(res: Response, message: string): void {
  res.status(404).json({error: message});
}

function reviewFrom(document: unknown): AnnualReview {
  return toObjectWithId(document) as AnnualReview;
}

function sectionFrom(document: unknown): AnnualReviewSection {
  return toObjectWithId(document) as AnnualReviewSection;
}

async function sectionsFor(reviewId: string): Promise<AnnualReviewSection[]> {
  return (await annualReviewSection.find({reviewId}).sort({order: 1}).exec()).map(sectionFrom);
}

function cleanPath(path: unknown): string {
  return isString(path) ? path.trim().toLowerCase().replace(/^\/+|\/+$/g, "") : "";
}

function reviewFields(review: Partial<AnnualReview>, existing: AnnualReview | null): Partial<AnnualReview> {
  const supplied = pick(review, ["year", "title", "organisation", "introduction", "eventText", "credits", "deadline"]) as Partial<AnnualReview>;
  return {
    ...supplied,
    ...(review.cover ? {cover: photosFrom([review.cover], existing?.cover ? [existing.cover] : [])[0]} : {}),
    ...(review.figures ? {figures: figuresFrom(review.figures)} : {})
  };
}

async function hasApprovedSection(reviewId: string): Promise<boolean> {
  return !!(await annualReviewSection.exists({reviewId, status: AnnualReviewSectionStatus.APPROVED}));
}

async function ensureReviewPage(path: string): Promise<void> {
  const row = {type: PageContentType.ANNUAL_REVIEW, maxColumns: 1, showSwiper: false, columns: [{columns: 12, accessLevel: AccessLevel.PUBLIC}]};
  const existing = await pageContent.findOne({path}).exec();
  if (!existing) {
    await pageContent.create({path, rows: [row]});
  } else if (!existing.rows.some(candidate => candidate.type === PageContentType.ANNUAL_REVIEW)) {
    await pageContent.updateOne({_id: existing._id}, {$push: {rows: {$each: [row], $position: 0}}}).exec();
  }
}

export const reviewForPath = handled(async (req, res) => {
  const review = await annualReview.findOne({path: cleanPath(req.query.path)}).exec();
  if (!review) {
    notFound(res, "There is no annual review for this page");
  } else {
    const content = reviewFrom(review);
    res.json({response: publishedContent(content, await sectionsFor(content.id))});
  }
});

export const reviewPreview = handled(async (req, res) => {
  const review = await annualReview.findOne({previewToken: String(req.params.token)}).exec();
  if (!review) {
    notFound(res, "This preview link is no longer valid");
  } else {
    const content = reviewFrom(review);
    const contentFor = req.query.approved === "true" ? approvedContent : previewContent;
    res.json({response: contentFor(content, await sectionsFor(content.id))});
  }
});

async function reviewsWithStatus(status: AnnualReviewStatus): Promise<AnnualReview[]> {
  return (await annualReview.find({status}).sort({year: -1}).exec()).map(reviewFrom);
}

export const publishedReviews = handled(async (_req, res) => {
  res.json({response: (await reviewsWithStatus(AnnualReviewStatus.PUBLISHED)).map(publicReview)});
});

export const draftReviews = handled(async (_req, res) => {
  res.json({response: await reviewsWithStatus(AnnualReviewStatus.COLLECTING)});
});

export const allReviews = handled(async (_req, res) => {
  const reviews = (await annualReview.find({}).sort({year: -1}).exec()).map(reviewFrom);
  const response = await Promise.all(reviews.map(async review => ({review, sections: await sectionsFor(review.id)})));
  res.json({response});
});

export const reviewById = handled(async (req, res) => {
  const review = await annualReview.findById(req.params.id).exec();
  if (!review) {
    notFound(res, "Annual review not found");
  } else {
    res.json({response: {review: reviewFrom(review), sections: await sectionsFor(req.params.id)}});
  }
});

export const createReview = handled(async (req, res) => {
  const {review, copySectionsFrom} = (req.body || {}) as AnnualReviewCreateRequest;
  const path = cleanPath(review?.path);
  if (!path || !isNumber(review?.year) || !review?.title?.trim()) {
    res.status(400).json({error: "Year, title and page address are all needed"});
  } else if (await annualReview.exists({path})) {
    res.status(409).json({error: `There is already an annual review at ${path}`});
  } else {
    const created = reviewFrom(await annualReview.create({
      ...reviewFields(review, null),
      path,
      status: AnnualReviewStatus.COLLECTING,
      previewToken: annualReviewToken()
    }));
    const sources = copySectionsFrom ? await sectionsFor(copySectionsFrom) : [];
    const sections = sources.length > 0
      ? await sectionsWithLogos((await annualReviewSection.create(sources.map(section => sectionForNewReview(section, created.id)))).map(sectionFrom))
      : [];
    res.json({response: {review: created, sections}});
  }
});

export const updateReview = handled(async (req, res) => {
  const existing = await annualReview.findById(req.params.id).exec();
  if (!existing) {
    notFound(res, "Annual review not found");
  } else {
    const updated = await annualReview.findOneAndUpdate(
      {_id: req.params.id, updatedAt: req.body?.updatedAt ?? null},
      {$set: {...reviewFields(req.body || {}, reviewFrom(existing)), updatedAt: dateTimeNowAsValue()}},
      {new: true}
    ).exec();
    if (updated) {
      res.json({response: reviewFrom(updated)});
    } else {
      res.status(409).json({error: "Someone else has saved the front page since you opened it. Copy any new wording you want to keep, then reload the page."});
    }
  }
});

export const changeReviewWidth = handled(async (req, res) => {
  const width = req.body?.contentWidth ?? null;
  if (!isNull(width) && !(isNumber(width) && width >= ANNUAL_REVIEW_MIN_WIDTH && width <= ANNUAL_REVIEW_MAX_WIDTH)) {
    res.status(400).json({error: "That width is outside the range allowed"});
  } else {
    const updated = await annualReview.findByIdAndUpdate(req.params.id, {$set: {contentWidth: width}}, {new: true}).exec();
    if (updated) {
      res.json({response: reviewFrom(updated)});
    } else {
      notFound(res, "Annual review not found");
    }
  }
});

export const changeReviewStatus = handled(async (req, res) => {
  const status = values(AnnualReviewStatus).find(candidate => candidate === req.body?.status);
  const review = status ? await annualReview.findById(req.params.id).exec() : null;
  if (!status) {
    res.status(400).json({error: "Unknown status"});
  } else if (!review) {
    notFound(res, "Annual review not found");
  } else if (status === AnnualReviewStatus.PUBLISHED && !(await hasApprovedSection(req.params.id))) {
    res.status(400).json({error: "Approve at least one section before publishing"});
  } else {
    if (status === AnnualReviewStatus.PUBLISHED) {
      await sectionsWithLogos(await sectionsFor(req.params.id));
      await ensureReviewPage(review.path);
    }
    res.json({response: reviewFrom(await annualReview.findByIdAndUpdate(req.params.id, {$set: {status}}, {new: true}).exec())});
  }
});

async function finalSiteAddress(site: string): Promise<string> {
  return fetch(site, {method: "HEAD", signal: AbortSignal.timeout(SITE_ADDRESS_TIMEOUT_MS)})
    .then(response => new URL(response.url).origin)
    .catch(error => {
      debugLog("site address not checked:", (error as Error).message);
      return site;
    });
}

async function storedPdf(url: string, fileName: string): Promise<boolean> {
  return !isAwsUploadErrorResponse(await putBufferDirect(RootFolder.siteContent, fileName, await renderPdf(url, "[data-annual-review-ready]"), "application/pdf"));
}

export const createPdf = handled(async (req, res) => {
  const document = await annualReview.findById(req.params.id).exec();
  if (!document) {
    notFound(res, "Annual review not found");
  } else if (!(await hasApprovedSection(req.params.id))) {
    res.status(400).json({error: "Approve at least one section before creating the PDF"});
  } else {
    const review = reviewFrom(document);
    await sectionsWithLogos(await sectionsFor(review.id));
    const site = await finalSiteAddress(stripTrailingSlash(envConfig.value(Environment.BASE_URL) || (await systemConfig())?.group?.href));
    const url = `${site}/${AnnualReviewPath.ROOT}/${AnnualReviewPath.PREVIEW}/${review.previewToken}?${StoredValue.PRINT}=true`;
    const fileName = `annual-review-${review.year}-${dateTimeNow().toMillis()}-${generateUid().slice(0, 8)}.pdf`;
    if (!(await storedPdf(url, fileName))) {
      res.status(502).json({error: "The PDF was created but could not be stored. Please try again."});
    } else {
      const updated = await annualReview.findByIdAndUpdate(review.id, {$set: {pdfFile: `${RootFolder.siteContent}/${fileName}`}}, {new: true}).exec();
      res.json({response: reviewFrom(updated)});
    }
  }
});

export const createSection = handled(async (req, res) => {
  const title = isString(req.body?.title) ? req.body.title.trim() : "";
  const slug = annualReviewSlug(title);
  const reviewId = req.params.id;
  if (!slug) {
    res.status(400).json({error: "Give the section a title"});
  } else if (!(await annualReview.exists({_id: reviewId}))) {
    notFound(res, "Annual review not found");
  } else if (await annualReviewSection.exists({reviewId, slug})) {
    res.status(409).json({error: `There is already a section called ${title}`});
  } else {
    const chapter = values(AnnualReviewChapter).find(candidate => candidate === req.body?.chapter) || AnnualReviewChapter.GROUPS;
    const created = await annualReviewSection.create({
      reviewId,
      slug,
      title,
      chapter,
      layout: AnnualReviewLayout.STORY,
      order: await annualReviewSection.countDocuments({reviewId, chapter}),
      contributorName: req.body?.contributorName || "",
      contributorEmail: req.body?.contributorEmail || "",
      status: AnnualReviewSectionStatus.NOT_STARTED,
      token: annualReviewToken()
    });
    res.json({response: (await sectionsWithLogos([sectionFrom(created)]))[0]});
  }
});

export const updateSection = handled(async (req, res) => {
  const {chapter, layout, status, order, groupCode} = req.body || {};
  const existing = await annualReviewSection.findById(req.params.sectionId).exec();
  const groupChanged = isString(groupCode) && groupCode !== (existing?.groupCode || "");
  const changes = {
    ...pick(req.body || {}, ["contributorName", "contributorEmail", "reviewNote"]),
    ...(values(AnnualReviewChapter).includes(chapter) ? {chapter} : {}),
    ...(values(AnnualReviewLayout).includes(layout) ? {layout} : {}),
    ...(values(AnnualReviewSectionStatus).includes(status) ? {status} : {}),
    ...(isNumber(order) ? {order} : {}),
    ...(groupChanged ? {groupCode, logo: null} : {})
  };
  const unchanged = changes.status ? {updatedAt: req.body.updatedAt ?? null} : {};
  const updated = await annualReviewSection.findOneAndUpdate({_id: req.params.sectionId, ...unchanged}, {$set: changes}, {new: true}).exec();
  if (updated) {
    res.json({response: groupChanged ? (await sectionsWithLogos([sectionFrom(updated)]))[0] : sectionFrom(updated)});
  } else if (existing) {
    res.status(409).json({error: "This section has been changed since you opened this page. Reload the page and read the new version first."});
  } else {
    notFound(res, "Section not found");
  }
});

export const replaceSectionLink = handled(async (req, res) => {
  const updated = await annualReviewSection.findByIdAndUpdate(req.params.sectionId, {$set: {token: annualReviewToken()}}, {new: true}).exec();
  if (updated) {
    res.json({response: sectionFrom(updated)});
  } else {
    notFound(res, "Section not found");
  }
});

export const deleteSection = handled(async (req, res) => {
  const deleted = await annualReviewSection.findByIdAndDelete(req.params.sectionId).exec();
  if (deleted) {
    res.json({response: sectionFrom(deleted)});
  } else {
    notFound(res, "Section not found");
  }
});

async function contributionContext(req: Request): Promise<{section: AnnualReviewSection; review: AnnualReview; administrator: boolean; editable: boolean} | null> {
  const section = sectionFrom(await annualReviewSection.findOne({token: String(req.params.token)}).exec());
  const review = section ? reviewFrom(await annualReview.findById(section.reviewId).exec()) : null;
  if (review) {
    const administrator = annualReviewAdminAllowed(await memberFromRequest(req));
    return {section, review, administrator, editable: administrator || contributorCanEdit(review.status, section.status)};
  } else {
    return null;
  }
}

function contributionForm(review: AnnualReview, section: AnnualReviewSection, editable: boolean): AnnualReviewContributionForm {
  return {
    review: pick(review, ["title", "organisation", "year", "deadline", "status"]),
    section: {...publicSection(section), contributorName: section.contributorName, reviewNote: section.reviewNote, updatedAt: section.updatedAt},
    editable
  };
}

export const contribution = handled(async (req, res) => {
  const context = await contributionContext(req);
  if (context) {
    res.json({response: contributionForm(context.review, context.section, context.editable)});
  } else {
    notFound(res, "This link is no longer valid. Please ask your Annual Review co-ordinator for a new one.");
  }
});

export async function requireEditableContribution(req: Request, res: Response, next: NextFunction): Promise<void> {
  const context = await contributionContext(req).catch(() => null);
  if (!context) {
    notFound(res, "This link is no longer valid. Please ask your Annual Review co-ordinator for a new one.");
  } else if (!context.editable) {
    res.status(403).json({error: context.section.status === AnnualReviewSectionStatus.APPROVED
      ? "This section has been approved, so it can no longer be changed here. Please ask your Annual Review co-ordinator."
      : "The Annual Review has been published, so this section can no longer be changed here. Please ask your Annual Review co-ordinator."});
  } else {
    res.locals.annualReview = context;
    next();
  }
}

export const saveContribution = handled(async (req, res) => {
  const {section, review, administrator} = res.locals.annualReview as {section: AnnualReviewSection; review: AnnualReview; administrator: boolean};
  const request = (req.body || {}) as AnnualReviewContributionRequest;
  const now = dateTimeNowAsValue();
  const statusKept = section.status === AnnualReviewSectionStatus.APPROVED || (administrator && section.status === AnnualReviewSectionStatus.SUBMITTED);
  const draftStatus = section.status === AnnualReviewSectionStatus.CHANGES_REQUESTED ? AnnualReviewSectionStatus.CHANGES_REQUESTED : AnnualReviewSectionStatus.DRAFT;
  const requestedStatus = request.submit ? AnnualReviewSectionStatus.SUBMITTED : draftStatus;
  const updated = await annualReviewSection.findOneAndUpdate(
    {_id: section.id, status: section.status, updatedAt: request.updatedAt ?? null},
    {
      $set: {
        ...contributionFrom(request.contribution, section),
        status: statusKept ? section.status : requestedStatus,
        updatedAt: now,
        ...(request.submit ? {submittedAt: now} : {})
      }
    },
    {new: true}
  ).exec();
  if (updated) {
    res.json({response: contributionForm(review, sectionFrom(updated), true)});
  } else {
    res.status(409).json({error: "Someone else has saved this section since you opened it. Copy any new wording you want to keep, then reload the page."});
  }
});
