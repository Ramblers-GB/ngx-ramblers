import debug from "debug";
import { envConfig } from "../env-config/env-config";
import { putBufferDirect } from "../aws/aws-controllers";
import { isAwsUploadErrorResponse } from "../aws/aws-utils";
import { systemConfig } from "../config/system-config";
import { BookletRequest, BookletSummary } from "../models/booklet.model";
import { PDF_FAILURE_MESSAGES, PdfFailure, PdfRenderError } from "../models/pdf-render.model";
import { toObjectWithId } from "../mongo/controllers/transforms";
import { annualReview } from "../mongo/models/annual-review";
import { annualReviewSection } from "../mongo/models/annual-review-section";
import { dateTimeNowAsValue } from "../shared/dates";
import { renderPdf } from "../shared/pdf-renderer";
import { generateUid } from "../shared/string-utils";
import { AnnualReview, AnnualReviewBooklet, AnnualReviewPath, AnnualReviewSection, AnnualReviewStatus, BookletSize } from "../../../projects/ngx-ramblers/src/app/models/annual-review.model";
import { Environment } from "../../../projects/ngx-ramblers/src/app/models/environment.model";
import { RootFolder } from "../../../projects/ngx-ramblers/src/app/models/system.model";
import { StoredValue } from "../../../projects/ngx-ramblers/src/app/models/ui-actions.model";
import { annualReviewFilesBeingMade, annualReviewFilesInterrupted } from "../../../projects/ngx-ramblers/src/app/functions/annual-review";
import { stripTrailingSlash } from "../../../projects/ngx-ramblers/src/app/functions/strings";
import { sectionsWithLogos } from "./annual-review-logos";

const debugLog: debug.Debugger = debug(envConfig.logNamespace("annual-review-files"));
debugLog.enabled = true;
const SITE_ADDRESS_TIMEOUT_MS = 10000;
const QUIET_TIME_MS = 60000;
const OVERDUE_AFTER_MS = 2 * QUIET_TIME_MS;
const READY_SELECTOR = "[data-annual-review-ready]";
const waiting = new Map<string, NodeJS.Timeout>();

async function finalSiteAddress(site: string): Promise<string> {
  return fetch(site, {method: "HEAD", signal: AbortSignal.timeout(SITE_ADDRESS_TIMEOUT_MS)})
    .then(response => new URL(response.url).origin)
    .catch(error => {
      debugLog("site address not checked:", (error as Error).message);
      return site;
    });
}

async function printAddress(review: AnnualReview): Promise<string> {
  const site = await finalSiteAddress(stripTrailingSlash(envConfig.value(Environment.BASE_URL) || (await systemConfig())?.group?.href));
  return `${site}/${AnnualReviewPath.ROOT}/${AnnualReviewPath.PREVIEW}/${review.previewToken}?${StoredValue.PRINT}=true`;
}

async function storedBooklet(url: string, year: number, booklet: BookletRequest): Promise<BookletSummary & {file: string}> {
  const {pdf, summary} = await renderPdf(url, READY_SELECTOR, booklet);
  const name = booklet.forPrinters ? `annual-review-${year}-printers-${booklet.size}` : `annual-review-${year}`;
  const fileName = `${name}-${generateUid().slice(0, 8)}.pdf`;
  if (isAwsUploadErrorResponse(await putBufferDirect(RootFolder.siteContent, fileName, pdf, "application/pdf"))) {
    throw new PdfRenderError(PdfFailure.NOT_STORED);
  } else {
    return {...summary, file: `${RootFolder.siteContent}/${fileName}`};
  }
}

export async function createFiles(review: AnnualReview): Promise<void> {
  const startedAt = review.filesStartedAt;
  try {
    const sections = (await annualReviewSection.find({reviewId: review.id}).exec()).map(section => toObjectWithId(section) as AnnualReviewSection);
    await sectionsWithLogos(sections);
    const url = await printAddress(review);
    const reader = await storedBooklet(url, review.year, {size: BookletSize.A4, forPrinters: false});
    const printersFile = async (size: BookletSize): Promise<AnnualReviewBooklet> => ({size, ...await storedBooklet(url, review.year, {size, forPrinters: true})});
    const small = await printersFile(BookletSize.A5);
    const large = await printersFile(BookletSize.A4);
    await annualReview.updateOne({_id: review.id}, {$set: {pdfFile: reader.file, booklets: [small, large], filesCreatedAt: startedAt, filesStartedAt: null, filesError: null}}).exec();
  } catch (error) {
    debugLog("files not created:", (error as Error).message);
    const filesError = error instanceof PdfRenderError ? error.message : PDF_FAILURE_MESSAGES[PdfFailure.FAILED];
    await annualReview.updateOne({_id: review.id}, {$set: {filesStartedAt: null, filesError}}).exec();
    if (filesError === PDF_FAILURE_MESSAGES[PdfFailure.BUSY] && review.status === AnnualReviewStatus.PUBLISHED) {
      await refreshFilesSoon(review.id);
    }
  }
}

export async function startFiles(reviewId: string): Promise<AnnualReview | null> {
  const review = toObjectWithId(await annualReview.findById(reviewId).exec()) as AnnualReview;
  if (!review || annualReviewFilesBeingMade(review, dateTimeNowAsValue())) {
    return review;
  } else {
    const started = toObjectWithId(await annualReview.findOneAndUpdate(
      {_id: reviewId, filesStartedAt: review.filesStartedAt ?? null},
      {$set: {filesStartedAt: dateTimeNowAsValue(), filesError: null}},
      {new: true}
    ).exec()) as AnnualReview;
    if (started) {
      createFiles(started).catch(error => debugLog("files not recorded:", (error as Error).message));
    }
    return started || toObjectWithId(await annualReview.findById(reviewId).exec()) as AnnualReview;
  }
}

async function startFilesWhenPublished(reviewId: string): Promise<void> {
  const review = toObjectWithId(await annualReview.findById(reviewId).exec()) as AnnualReview;
  if (review?.status === AnnualReviewStatus.PUBLISHED) {
    if (annualReviewFilesBeingMade(review, dateTimeNowAsValue())) {
      scheduleFiles(reviewId);
    } else {
      await startFiles(reviewId);
    }
  }
}

function scheduleFiles(reviewId: string): void {
  clearTimeout(waiting.get(reviewId));
  const timer = setTimeout(() => {
    waiting.delete(reviewId);
    startFilesWhenPublished(reviewId).catch(error => debugLog("files not refreshed:", (error as Error).message));
  }, QUIET_TIME_MS);
  timer.unref();
  waiting.set(reviewId, timer);
}

export async function refreshFilesSoon(reviewId: string): Promise<void> {
  scheduleFiles(reviewId);
  await annualReview.updateOne({_id: reviewId, status: AnnualReviewStatus.PUBLISHED}, {$set: {filesNeededAt: dateTimeNowAsValue()}}).exec()
    .catch(error => debugLog("files needed not recorded:", (error as Error).message));
}

export function filesOverdue(review: AnnualReview, now: number): boolean {
  const waited = now - (review.filesNeededAt || 0) > OVERDUE_AFTER_MS && (review.filesNeededAt || 0) > (review.filesCreatedAt || 0);
  const canRetry = !review.filesError || review.filesError === PDF_FAILURE_MESSAGES[PdfFailure.BUSY];
  return review.status === AnnualReviewStatus.PUBLISHED && canRetry && !annualReviewFilesBeingMade(review, now)
    && (waited || annualReviewFilesInterrupted(review, now));
}

export function catchUpFiles(review: AnnualReview): void {
  if (!waiting.has(review.id) && filesOverdue(review, dateTimeNowAsValue())) {
    startFiles(review.id).catch(error => debugLog("overdue files not started:", (error as Error).message));
  }
}
