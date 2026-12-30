import debug from "debug";
import { DateTime } from "luxon";
import { UIDateFormat } from "../../../../../../../projects/ngx-ramblers/src/app/models/date-format.model";
import { WalkEditField, WalkUploadFailure } from "../../../../../../../projects/ngx-ramblers/src/app/models/ramblers-walks-manager.model";
import { matchesAllowingTruncation, withPlainPunctuation } from "../../../../../../../projects/ngx-ramblers/src/app/functions/strings";
import { envConfig } from "../../../../../env-config/env-config";
import { UploadedWalkRow, WalkImagesUpload, WalkUploadInfo } from "../../../../../models/walk-upload-metadata";
import { dateTimeFromIso, dateTimeInTimezone } from "../../../../../shared/dates";
import { lastItemFrom } from "../../../../../shared/string-utils";
import { RamblersWalkSummary } from "../../../../models/ramblers-walk-summary";
import { WalkRequestParameters } from "../../../../models/walk-request-parameters";

const debugLog = debug(envConfig.logNamespace("upload-job-walks"));
debugLog.enabled = true;

export const WALKS_MANAGER_BASE_URL = "https://walks-manager.ramblers.org.uk";
export const WALK_LOOKUP_ATTEMPTS = 5;
const PUBLISHED = "Published";
const DRAFT = "Draft";

export function normalizeWalkDate(dateStr: string): string {
  const candidates: DateTime[] = dateStr ? [
    dateTimeInTimezone(dateStr, UIDateFormat.WEEKDAY_DAY_MONTH_YEAR),
    dateTimeInTimezone(dateStr, UIDateFormat.WEEKDAY_DAY_MONTH_YEAR_APOSTROPHE),
    dateTimeInTimezone(dateStr, UIDateFormat.WEEKDAY_DAY_MONTH_YEAR_ABBREVIATED),
    dateTimeInTimezone(dateStr, UIDateFormat.DAY_MONTH_YEAR_WITH_SLASHES),
    dateTimeFromIso(dateStr)
  ] : [];
  const parsed = candidates.find(candidate => candidate?.isValid);
  if (dateStr && !parsed) {
    debugLog(`Warning: Could not parse date "${dateStr}"`);
  }
  return parsed ? parsed.toFormat(UIDateFormat.YEAR_MONTH_DAY_WITH_DASHES) : "";
}

function hasId(walk: RamblersWalkSummary, walkId: string): boolean {
  return !!walkId && lastItemFrom(walk.walkId) === lastItemFrom(walkId);
}

function hasDateAndTitle(walk: RamblersWalkSummary, row: UploadedWalkRow): boolean {
  const walkDate = normalizeWalkDate(walk.walkDate);
  return !!walkDate && walkDate === normalizeWalkDate(row.date) && matchesAllowingTruncation(withPlainPunctuation(walk.title), withPlainPunctuation(row.title));
}

export function sameLocalWalk(row: UploadedWalkRow, other: UploadedWalkRow): boolean {
  return row.localWalkId && other.localWalkId ? row.localWalkId === other.localWalkId : row.date === other.date && row.title === other.title;
}

export function walksToPublish(created: RamblersWalkSummary[], uploadedRows: UploadedWalkRow[], failures: WalkUploadFailure[]): RamblersWalkSummary[] {
  return created.filter((walk, index) => !!walk && !failures.some(failure => sameLocalWalk(uploadedRows[index], failure)));
}

export function rowsNotPublished(displayedWalks: RamblersWalkSummary[], created: RamblersWalkSummary[], uploadedRows: UploadedWalkRow[]): UploadedWalkRow[] {
  return uploadedRows.filter((row, index) => !!created[index]
    && !displayedWalks.some(walk => walk.status === PUBLISHED && hasId(walk, created[index].walkId)));
}

export function failuresMessage(failures: WalkUploadFailure[]): string {
  return failures.map(failure => `"${failure.title}" on ${failure.date}: ${failure.problem}`).join("\n");
}

export function unlistedWalks(displayedWalks: RamblersWalkSummary[], walkIds: string[], existingWalks: WalkUploadInfo[]): UploadedWalkRow[] {
  return walkIds
    .filter(walkId => !displayedWalks.some(walk => hasId(walk, walkId)))
    .map(walkId => existingWalks.find(walk => lastItemFrom(walk.walkId) === lastItemFrom(walkId)) || {localWalkId: null, date: "", title: walkId});
}

export function namesExistingWalks(job: Pick<WalkRequestParameters, "walkDeletions" | "walkUploads" | "walkCancellations" | "walkUncancellations">): boolean {
  return [job.walkDeletions, job.walkUploads, job.walkCancellations, job.walkUncancellations].some(walks => (walks || []).length > 0);
}

export function walksBeingReplaced(displayedWalks: RamblersWalkSummary[], uploads: WalkUploadInfo[]): RamblersWalkSummary[] {
  const matched = uploads.flatMap(upload => {
    const withId = displayedWalks.filter(walk => hasId(walk, upload.walkId));
    const sameDateAndTitle = displayedWalks.filter(walk => !walk.cancelled && hasDateAndTitle(walk, upload));
    return withId.length > 0 ? withId : sameDateAndTitle.length === 1 ? sameDateAndTitle : [];
  });
  return displayedWalks.filter(walk => matched.includes(walk));
}

export function walkForImages(displayedWalks: RamblersWalkSummary[], upload: WalkUploadInfo, uploadedRows: UploadedWalkRow[], created: RamblersWalkSummary[]): RamblersWalkSummary {
  const sameDateAndTitle = displayedWalks.filter(walk => !walk.cancelled && hasDateAndTitle(walk, upload));
  const existing = displayedWalks.find(walk => hasId(walk, upload.walkId)) || (sameDateAndTitle.length === 1 ? sameDateAndTitle[0] : null);
  const rowIndex = uploadedRows.findIndex(row => sameLocalWalk(row, upload));
  return (upload.walkId ? existing : created[rowIndex]) || null;
}

export function walksToDelete(displayedWalks: RamblersWalkSummary[], job: Pick<WalkRequestParameters, "walkDeletions" | "walkUploads" | "uploadedRows">): RamblersWalkSummary[] {
  const requested = displayedWalks.filter(walk => job.walkDeletions.some(walkId => hasId(walk, walkId)));
  const replaced = job.uploadedRows.length > 0 ? walksBeingReplaced(displayedWalks, job.walkUploads) : [];
  const leftByEarlierUpload = displayedWalks.filter(walk => walk.status !== PUBLISHED && !walk.cancelled
    && job.uploadedRows.some(row => hasDateAndTitle(walk, row)));
  return displayedWalks.filter(walk => [...requested, ...replaced, ...leftByEarlierUpload].includes(walk));
}

export function createdWalks(displayedWalks: RamblersWalkSummary[], uploadedRows: UploadedWalkRow[], listedBefore: string[], allowChangedTitle: boolean): RamblersWalkSummary[] {
  const newDrafts = displayedWalks.filter(walk => walk.status === DRAFT && !walk.cancelled && !listedBefore.some(walkId => hasId(walk, walkId)));
  const sameTitle = uploadedRows.reduce((found: RamblersWalkSummary[], row) =>
    [...found, newDrafts.find(walk => !found.includes(walk) && hasDateAndTitle(walk, row)) || null], []);
  return uploadedRows.map((row, index) => sameTitle[index] || (allowChangedTitle ? onlyDraftLeftFor(row, uploadedRows, sameTitle, newDrafts) : null));
}

function onlyDraftLeftFor(row: UploadedWalkRow, uploadedRows: UploadedWalkRow[], sameTitle: RamblersWalkSummary[], newDrafts: RamblersWalkSummary[]): RamblersWalkSummary {
  const date = normalizeWalkDate(row.date);
  const rowsLeft = uploadedRows.filter((other, index) => !sameTitle[index] && normalizeWalkDate(other.date) === date);
  const draftsLeft = newDrafts.filter(walk => !sameTitle.includes(walk) && normalizeWalkDate(walk.walkDate) === date);
  return !!date && rowsLeft.length === 1 && draftsLeft.length === 1 ? draftsLeft[0] : null;
}

export function datesListedFor(upload: WalkImagesUpload): string[] {
  return [upload.date, ...upload.fieldChanges.filter(change => change.field === WalkEditField.DATE).map(change => change.existingValue)];
}

export function walksListUrlFor(dates: string[]): string {
  const earliestDate = dates.map(date => normalizeWalkDate(date)).filter(date => !!date).sort()[0] || "";
  return `${WALKS_MANAGER_BASE_URL}/walks-manager/all-walks-events?search=&items_per_page=All&d[min]=${earliestDate}&d[max]=&rauid=all`;
}
