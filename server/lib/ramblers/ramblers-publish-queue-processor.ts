import debug from "debug";
import { isValidObjectId } from "mongoose";
import { uniq } from "es-toolkit/compat";
import { ExtendedGroupEvent, InputSource } from "../../../projects/ngx-ramblers/src/app/models/group-event.model";
import { RamblersPublishQueueEntry, RamblersPublishQueueStatus, RamblersWalkUploader } from "../../../projects/ngx-ramblers/src/app/models/ramblers-publish-queue.model";
import { RamblersEventSummaryResponse, RamblersEventType, WalkStatus } from "../../../projects/ngx-ramblers/src/app/models/ramblers-walks-manager.model";
import { EventEventField, EventField, EventType, GroupEventField, RamblersUploadOutcome } from "../../../projects/ngx-ramblers/src/app/models/walk.model";
import { pluralise, pluraliseWithCount } from "../../../projects/ngx-ramblers/src/app/functions/strings";
import { latestPublishedToRamblersData } from "../../../projects/ngx-ramblers/src/app/functions/walks/walk-history";
import { IMAGES_COPIED_FROM_RAMBLERS, RAMBLERS_LISTING_MILLIS } from "../../../projects/ngx-ramblers/src/app/functions/walks/ramblers-walk-uploads";
import { publishedToRamblersEvent } from "../../../projects/ngx-ramblers/src/app/functions/walks/walk-event-snapshot";
import { envConfig } from "../env-config/env-config";
import { toObjectWithId } from "../mongo/controllers/transforms";
import { extendedGroupEvent } from "../mongo/models/extended-group-event";
import { ramblersPublishQueue } from "../mongo/models/ramblers-publish-queue";
import { dateTimeNow, dateTimeNowAsValue } from "../shared/dates";
import { detachedAuditSocket } from "./dispatch-integration-worker-job";
import { downloadStatusManager } from "./download-status-manager";
import { fetchRamblersWalkSummaries } from "./list-events";
import { MINUTE_MILLIS, queueEntries, queueState, recordQueueFailure, removeQueueEntry, stopQueuedWalks, updateQueueEntry } from "./ramblers-publish-queue-store";
import { STILL_ON_RAMBLERS, stillOnRamblers, walkCanBePublished } from "./ramblers-publish-queue-saves";
import { QueuedWalk, QueuedWalkExport, QueuedWalkProblem, RamblersPublishSettings } from "./ramblers-publish-queue.model";
import { ramblersPublishSettings } from "./ramblers-publish-settings";
import { dispatchRamblersWalksUpload } from "./ramblers-upload-dispatcher";
import { ServerWalkUploads, serverWalkUploads } from "./server-walk-uploads";

const debugLog = debug(envConfig.logNamespace("ramblers-publish-queue"));
debugLog.enabled = true;

const UPLOAD_ABANDONED_MILLIS = RAMBLERS_LISTING_MILLIS;
const NOT_LISTED = "This walk has been uploaded before, but Ramblers does not list it. Look for it in Walks Manager first, then use Retry to upload it again";
const LISTING_RECHECK_MILLIS = 5 * MINUTE_MILLIS;
const EMPTY_LISTING_GAP_MILLIS = 30 * MINUTE_MILLIS;
const RAMBLERS_LISTS_NOTHING = "Ramblers is not listing any of the group's walks at the moment. This walk will be tried again automatically";

async function futureLocalWalks(): Promise<ExtendedGroupEvent[]> {
  const walks = await extendedGroupEvent.find({
    [GroupEventField.START_DATE]: {$gte: dateTimeNow().toISO()},
    [GroupEventField.ITEM_TYPE]: RamblersEventType.GROUP_WALK,
    [EventField.INPUT_SOURCE]: {$ne: InputSource.WALKS_MANAGER_CACHE},
    [EventEventField.EVENT_TYPE]: {$ne: EventType.DELETED}
  }).lean().exec();
  return walks.map(walk => toObjectWithId(walk)).filter(walk => !!walk.fields);
}

async function saveRamblersLink(walk: ExtendedGroupEvent, reconciledAt: number): Promise<void> {
  const imagesCopied = (walk.events || []).filter(event => event.reason === IMAGES_COPIED_FROM_RAMBLERS && event.date >= reconciledAt);
  await extendedGroupEvent.updateOne({_id: walk.id}, {
    $set: {
      [EventField.LINKS]: walk.fields.links,
      [GroupEventField.MEDIA]: walk.groupEvent.media,
      [GroupEventField.ID]: walk.groupEvent.id
    },
    ...(imagesCopied.length > 0 ? {$push: {events: {$each: imagesCopied}}} : {})
  }).exec();
}

function awaitingListing(queued: QueuedWalkExport): boolean {
  const upload = queued.walk.fields?.ramblersUpload;
  const listingOutOfDate = upload?.removed ? !!queued.walkExport.ramblersUrl : !queued.walkExport.ramblersUrl && !queued.entry.uploadAgain;
  return !!upload && (listingOutOfDate || queued.undoesUpload || savedDuringUpload(queued)) && dateTimeNowAsValue() - upload.at < RAMBLERS_LISTING_MILLIS;
}

function savedDuringUpload({entry, walk, needsUpload}: QueuedWalkExport): boolean {
  const upload = walk.fields?.ramblersUpload;
  return !needsUpload && !!upload?.succeeded && upload.fileName === entry.fileName && entry.savedAt > entry.uploadStartedAt && entry.savedAt <= upload.at;
}

function missingFromRamblers(queued: QueuedWalkExport): boolean {
  const upload = queued.walk.fields?.ramblersUpload;
  return !queued.walkExport.ramblersUrl && !queued.entry.uploadAgain && !upload?.removed && upload?.succeeded !== false
    && (!!upload?.succeeded || !!latestPublishedToRamblersData(queued.walk));
}

async function stopMissingWalks(entries: RamblersPublishQueueEntry[], settings: RamblersPublishSettings): Promise<void> {
  await stopQueuedWalks(entries, settings, NOT_LISTED, `${pluraliseWithCount(entries.length, "walk")} uploaded before ${pluralise(entries.length, "is", "are")} not listed by Ramblers.`);
}

function uploaderFor(entries: RamblersPublishQueueEntry[]): RamblersWalkUploader {
  const memberIds = uniq(entries.map(entry => entry.savedByMemberId));
  return {
    name: uniq(entries.map(entry => entry.savedByName).filter(Boolean)).join(", "),
    memberId: memberIds.length === 1 ? memberIds[0] : "system"
  };
}

async function recoverAbandonedUploads(): Promise<void> {
  if (downloadStatusManager.canStartNewDownload().allowed) {
    const abandoned = await queueEntries({
      status: RamblersPublishQueueStatus.UPLOADING,
      uploadStartedAt: {$lt: dateTimeNowAsValue() - UPLOAD_ABANDONED_MILLIS}
    });
    await recordQueueFailure(abandoned, "The upload to Ramblers did not finish");
  }
}

async function removePastWalks(): Promise<void> {
  await ramblersPublishQueue.deleteMany({
    status: {$ne: RamblersPublishQueueStatus.UPLOADING},
    walkDate: {$lt: dateTimeNow().minus({days: 1}).toISO()}
  }).exec();
}

async function recordAlreadyOnRamblers(queued: QueuedWalkExport, uploads: ServerWalkUploads): Promise<void> {
  const {entry, walk, walkExport} = queued;
  const now = dateTimeNowAsValue();
  if (walkExport.ramblersUrl && uploads.needsRamblersPublish(walk)) {
    const outcome: RamblersUploadOutcome = {fileName: entry.fileName, succeeded: true, at: now};
    await extendedGroupEvent.updateOne({_id: walk.id}, {
      $set: {[EventField.RAMBLERS_UPLOAD]: outcome},
      $push: {events: publishedToRamblersEvent(walk, now, entry.savedByMemberId)}
    }).exec();
  }
  await updateQueueEntry(entry, {status: RamblersPublishQueueStatus.PUBLISHED, completedAt: now, problems: [], attempts: 0});
}

async function uploadWalks(queued: QueuedWalkExport[], uploads: ServerWalkUploads): Promise<void> {
  const fileName = uploads.exportWalksFileName();
  const uploadStartedAt = dateTimeNowAsValue();
  const claims = await Promise.all(queued.map(({entry, walk}) => updateQueueEntry(entry, {
    status: RamblersPublishQueueStatus.UPLOADING,
    fileName,
    uploadStartedAt,
    uploadedTitle: walk.groupEvent.title,
    uploadedWalkDate: walk.groupEvent.start_date_time,
    uploadAgain: false,
    attempts: entry.attempts + 1,
    problems: []
  })));
  const claimed = queued.filter((item, index) => claims[index]);
  if (claimed.length > 0) {
    try {
      const request = await uploads.createWalksUploadRequest(claimed.map(item => item.walkExport));
      debugLog(`${fileName}: uploading ${pluraliseWithCount(claimed.length, "walk")}`);
      await dispatchRamblersWalksUpload(detachedAuditSocket(), {...request, fileName});
    } catch (error: any) {
      debugLog(`${fileName}: could not be sent:`, error?.message);
      await recordQueueFailure(claimed.map(({entry}) => ({...entry, attempts: entry.attempts + 1})), `The upload could not be sent: ${error?.message}`);
    }
  }
}

function nextUpload(toUpload: QueuedWalkExport[]): QueuedWalkExport[] {
  const firstTries = toUpload.filter(item => item.entry.attempts === 0);
  return firstTries.length > 0 ? firstTries : toUpload.slice(0, 1);
}

async function processWaiting(queued: QueuedWalkExport[], uploads: ServerWalkUploads, settings: RamblersPublishSettings): Promise<void> {
  const now = dateTimeNowAsValue();
  const needsFixing = queued.filter(item => item.walkExport.validationMessages.length > 0);
  const ready = queued.filter(item => !needsFixing.includes(item));
  const listingPending = ready.filter(item => awaitingListing(item));
  const missing = ready.filter(item => !listingPending.includes(item) && missingFromRamblers(item));
  const listed = ready.filter(item => !listingPending.includes(item) && !missing.includes(item));
  const cancelledBeforePublishing = listed.filter(item => !item.walkExport.ramblersUrl && item.walk.groupEvent.status === WalkStatus.CANCELLED);
  const remaining = listed.filter(item => !cancelledBeforePublishing.includes(item));
  await Promise.all([
    ...needsFixing.map(item => updateQueueEntry(item.entry, {status: RamblersPublishQueueStatus.NEEDS_FIXING, problems: item.walkExport.validationMessages})),
    ...cancelledBeforePublishing.map(item => removeQueueEntry(item.entry)),
    ...listingPending.map(item => updateQueueEntry(item.entry, {dueAt: now + LISTING_RECHECK_MILLIS})),
    ...remaining.filter(item => !item.needsUpload).map(item => recordAlreadyOnRamblers(item, uploads)),
    stopMissingWalks(missing.map(item => item.entry), settings)
  ]);
  await uploadWalks(nextUpload(remaining.filter(item => item.needsUpload)), uploads);
}

async function processLinkChecks(queued: QueuedWalkExport[], settings: RamblersPublishSettings): Promise<void> {
  const now = dateTimeNowAsValue();
  const missing = queued.filter(item => !item.walkExport.ramblersUrl && now - item.entry.completedAt > RAMBLERS_LISTING_MILLIS);
  await Promise.all(queued.filter(item => !missing.includes(item)).map(item => updateQueueEntry(item.entry, item.walkExport.ramblersUrl
    ? {linkPending: false}
    : {dueAt: now + LISTING_RECHECK_MILLIS})));
  await stopMissingWalks(missing.map(item => item.entry), settings);
}

async function toQueuedExport(item: QueuedWalk, ramblersWalks: RamblersEventSummaryResponse[], uploads: ServerWalkUploads): Promise<QueuedWalkExport | QueuedWalkProblem> {
  try {
    const matched = uploads.localAndRamblersWalksFrom([item.walk], ramblersWalks)[0];
    const walkExport = uploads.toWalkExport(matched);
    const needsUpload = !uploads.matchesRamblers(walkExport) && walkExport.selected && await uploads.uploadActionCount(walkExport) > 0;
    return {...item, walkExport, needsUpload, undoesUpload: uploads.undoesUnlistedUpload(item.walk, matched.ramblersWalk)};
  } catch (error: any) {
    debugLog(`"${item.entry.title}" could not be prepared for Ramblers:`, error?.message);
    return {entry: item.entry, problem: `This walk could not be prepared for Ramblers: ${error?.message}`};
  }
}

async function entriesWithEmptyListingConfirmed(entries: RamblersPublishQueueEntry[]): Promise<RamblersPublishQueueEntry[]> {
  const now = dateTimeNowAsValue();
  const checked = entries.map(entry => ({
    entry,
    since: entry.ramblersEmptySince && now - (entry.ramblersEmptyCheckedAt || 0) < EMPTY_LISTING_GAP_MILLIS ? entry.ramblersEmptySince : now
  }));
  const confirmed = checked.filter(item => now - item.since >= RAMBLERS_LISTING_MILLIS);
  await Promise.all(checked.map(item => updateQueueEntry(item.entry, {
    ramblersEmptySince: item.since,
    ramblersEmptyCheckedAt: now,
    ...(confirmed.includes(item) ? {} : {
      dueAt: now + LISTING_RECHECK_MILLIS,
      ...(item.entry.status === RamblersPublishQueueStatus.WAITING ? {problems: [RAMBLERS_LISTS_NOTHING]} : {})
    })
  })));
  return confirmed.map(item => item.entry);
}

async function entriesWithListing(entries: RamblersPublishQueueEntry[]): Promise<RamblersPublishQueueEntry[]> {
  await Promise.all(entries.filter(entry => !!entry.ramblersEmptySince)
    .map(entry => updateQueueEntry(entry, {ramblersEmptySince: null, ramblersEmptyCheckedAt: null, problems: []})));
  return entries;
}

async function processDueEntries(dueEntries: RamblersPublishQueueEntry[], ramblersWalks: RamblersEventSummaryResponse[], settings: RamblersPublishSettings): Promise<void> {
  const localWalks = await futureLocalWalks();
  const nothingListed = ramblersWalks.length === 0 && localWalks.some(walk => !!walk.groupEvent.id);
  const entries = nothingListed ? await entriesWithEmptyListingConfirmed(dueEntries) : await entriesWithListing(dueEntries);
  const uploads = await serverWalkUploads(settings, uploaderFor(entries.filter(entry => entry.status === RamblersPublishQueueStatus.WAITING)), false, entries);
  if (entries.length > 0) {
    const reconciledAt = dateTimeNowAsValue();
    const changed = uploads.reconcileWithRamblers(ramblersWalks, localWalks);
    const queued: QueuedWalk[] = entries.map(entry => ({entry, walk: localWalks.find(walk => walk.id === entry.walkId) || null}));
    const current = queued.filter(item => item.walk && walkCanBePublished(item.walk));
    await Promise.all(queued.filter(item => !current.includes(item)).map(item => stillOnRamblers(item.walk)
      ? updateQueueEntry(item.entry, {status: RamblersPublishQueueStatus.NEEDS_FIXING, problems: [STILL_ON_RAMBLERS]})
      : removeQueueEntry(item.entry)));
    await Promise.all(current.filter(item => changed.includes(item.walk) && !!item.walk.groupEvent.id).map(item => saveRamblersLink(item.walk, reconciledAt)));
    const prepared = await Promise.all(current.map(item => toQueuedExport(item, ramblersWalks, uploads)));
    const problems = prepared.filter((item): item is QueuedWalkProblem => "problem" in item);
    const exported = prepared.filter((item): item is QueuedWalkExport => "walkExport" in item);
    await Promise.all(problems.map(item => recordQueueFailure([{...item.entry, attempts: item.entry.attempts + 1}], item.problem)));
    await processLinkChecks(exported.filter(item => item.entry.status === RamblersPublishQueueStatus.PUBLISHED), settings);
    await processWaiting(exported.filter(item => item.entry.status === RamblersPublishQueueStatus.WAITING), uploads, settings);
  }
}

export async function processRamblersPublishQueue(): Promise<void> {
  const [settings, state] = await Promise.all([ramblersPublishSettings(), queueState()]);
  if (settings.automatic) {
    await removePastWalks();
    await recoverAbandonedUploads();
    const entries = state.paused ? [] : await queueEntries({
      dueAt: {$lte: dateTimeNowAsValue()},
      $or: [{status: RamblersPublishQueueStatus.WAITING}, {status: RamblersPublishQueueStatus.PUBLISHED, linkPending: true}]
    });
    if (entries.length > 0 && downloadStatusManager.canStartNewDownload().allowed) {
      try {
        await processDueEntries(entries, await fetchRamblersWalkSummaries(settings.system), settings);
      } catch (error: any) {
        const problem = error?.message || "Ramblers could not be reached";
        debugLog("publishing queued walks failed:", problem);
        await recordQueueFailure(entries
          .filter(entry => entry.status === RamblersPublishQueueStatus.WAITING)
          .map(entry => ({...entry, attempts: entry.attempts + 1})), problem);
        await Promise.all(entries
          .filter(entry => entry.status === RamblersPublishQueueStatus.PUBLISHED)
          .map(entry => updateQueueEntry(entry, {dueAt: dateTimeNowAsValue() + LISTING_RECHECK_MILLIS})));
      }
    }
  }
}

export async function retryQueuedWalk(id: string): Promise<boolean> {
  const requeued = {status: RamblersPublishQueueStatus.WAITING, dueAt: dateTimeNowAsValue(), attempts: 0, problems: [], linkPending: false};
  const stopped = isValidObjectId(id) ? await ramblersPublishQueue.updateOne({_id: id, status: RamblersPublishQueueStatus.FAILED}, {
    $set: {...requeued, uploadAgain: true}
  }).exec() : null;
  const other = stopped?.matchedCount === 0 ? await ramblersPublishQueue.updateOne({_id: id, status: {$ne: RamblersPublishQueueStatus.UPLOADING}}, {
    $set: requeued
  }).exec() : null;
  return stopped?.matchedCount === 1 || other?.matchedCount === 1;
}

export async function removeQueuedWalk(id: string): Promise<boolean> {
  const result = isValidObjectId(id) ? await ramblersPublishQueue.deleteOne({_id: id, status: {$ne: RamblersPublishQueueStatus.UPLOADING}}).exec() : null;
  return result?.deletedCount === 1;
}
