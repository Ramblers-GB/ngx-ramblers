import debug from "debug";
import {
  RamblersPublishQueueEntry,
  RamblersPublishQueueState,
  RamblersPublishQueueStatus,
  RamblersPublishWalkStatus
} from "../../../projects/ngx-ramblers/src/app/models/ramblers-publish-queue.model";
import { ConfigKey } from "../../../projects/ngx-ramblers/src/app/models/config.model";
import { pluraliseWithCount } from "../../../projects/ngx-ramblers/src/app/functions/strings";
import { displayDate } from "../../../projects/ngx-ramblers/src/app/functions/dates";
import { notifyAdminIncident } from "../alerts/admin-alerts";
import { siteBaseUrl } from "../config/site-base-url";
import { envConfig } from "../env-config/env-config";
import { createOrUpdateKey, queryKey } from "../mongo/controllers/config";
import { toObjectWithId } from "../mongo/controllers/transforms";
import { ramblersPublishQueue } from "../mongo/models/ramblers-publish-queue";
import { dateTimeNowAsValue } from "../shared/dates";
import { eventAreaFor } from "../../../projects/ngx-ramblers/src/app/functions/walks/event-areas";
import { RamblersEventType } from "../../../projects/ngx-ramblers/src/app/models/ramblers-walks-manager.model";
import { RamblersPublishSettings } from "./ramblers-publish-queue.model";
import { ramblersPublishSettings, walksCoordinator } from "./ramblers-publish-settings";

const debugLog = debug(envConfig.logNamespace("ramblers-publish-queue"));
debugLog.enabled = true;

export const MINUTE_MILLIS = 60 * 1000;
const LINK_CHECK_MILLIS = 2 * MINUTE_MILLIS;
const UPLOAD_FAILED = "The upload to Ramblers failed";
const NOT_PAUSED: RamblersPublishQueueState = {paused: false, pausedBy: null, pausedAt: null};

export async function queueEntries(criteria: object = {}): Promise<RamblersPublishQueueEntry[]> {
  const entries = await ramblersPublishQueue.find(criteria).sort({dueAt: 1}).lean().exec();
  return entries.map(entry => toObjectWithId(entry));
}

export async function updateQueueEntry(entry: RamblersPublishQueueEntry, changes: Partial<RamblersPublishQueueEntry>): Promise<boolean> {
  const result = await ramblersPublishQueue.updateOne({_id: entry.id, savedAt: entry.savedAt}, {$set: changes}).exec();
  return result.matchedCount === 1;
}

export async function removeQueueEntry(entry: RamblersPublishQueueEntry): Promise<void> {
  await ramblersPublishQueue.deleteOne({_id: entry.id, savedAt: entry.savedAt}).exec();
}

export async function queueState(): Promise<RamblersPublishQueueState> {
  return (await queryKey(ConfigKey.RAMBLERS_PUBLISH_QUEUE))?.value || NOT_PAUSED;
}

export async function pauseQueue(paused: boolean, pausedBy: string): Promise<RamblersPublishQueueState> {
  const state: RamblersPublishQueueState = paused ? {paused, pausedBy, pausedAt: dateTimeNowAsValue()} : NOT_PAUSED;
  await createOrUpdateKey(ConfigKey.RAMBLERS_PUBLISH_QUEUE, state);
  return state;
}

export async function publishStatusForWalk(walkId: string): Promise<RamblersPublishWalkStatus> {
  const [settings, state, entries] = await Promise.all([ramblersPublishSettings(), queueState(), queueEntries({walkId})]);
  return {automatic: settings.automatic, paused: state.paused, entry: entries[0] || null};
}

async function emailFailures(entries: RamblersPublishQueueEntry[], settings: RamblersPublishSettings, intro: string): Promise<void> {
  const [coordinator, baseUrl] = await Promise.all([walksCoordinator(), siteBaseUrl()]);
  const walksArea = eventAreaFor(settings.system?.group, RamblersEventType.GROUP_WALK)?.area;
  await notifyAdminIncident({
    subject: `${pluraliseWithCount(entries.length, "walk")} could not be published to Ramblers`,
    category: "ramblers-publish-queue",
    title: "Walks not published to Ramblers",
    intro,
    items: entries.map(entry => ({label: displayDate(entry.walkDate), value: entry.title})),
    message: "Open Walk Export to see what went wrong, then use Retry on the Publish queue tab.",
    actionUrl: walksArea && baseUrl ? `${baseUrl}/${walksArea}/admin/export?tab=publish-queue` : null,
    actionLabel: "Open Walk Export",
    recipients: coordinator?.email ? [{email: coordinator.email, name: coordinator.fullName}] : []
  });
}

export async function stopQueuedWalks(entries: RamblersPublishQueueEntry[], settings: RamblersPublishSettings, problem: string, intro: string): Promise<void> {
  const now = dateTimeNowAsValue();
  const stopped = await Promise.all(entries.map(entry => updateQueueEntry(entry, {
    status: RamblersPublishQueueStatus.FAILED, problems: [problem], completedAt: now, linkPending: false
  })));
  const toReport = entries.filter((entry, index) => stopped[index]);
  if (toReport.length > 0 && settings.emailOnFailure) {
    await emailFailures(toReport, settings, intro).catch(error => debugLog("emailing stopped uploads failed:", error.message));
  }
}

export async function recordQueueFailure(entries: RamblersPublishQueueEntry[], problem: string = UPLOAD_FAILED): Promise<void> {
  if (entries.length > 0) {
    const settings = await ramblersPublishSettings();
    const now = dateTimeNowAsValue();
    const exhausted = entries.filter(entry => entry.attempts > settings.retries);
    await Promise.all(entries.filter(entry => !exhausted.includes(entry)).map(entry => updateQueueEntry(entry, {
      status: RamblersPublishQueueStatus.WAITING, attempts: entry.attempts, problems: [problem], dueAt: now + Math.max(settings.waitMinutes, 1) * MINUTE_MILLIS
    })));
    await stopQueuedWalks(exhausted, settings, problem, `${pluraliseWithCount(exhausted.length, "walk")} could not be published to Ramblers after ${pluraliseWithCount(settings.retries + 1, "try", "tries")}.`);
  }
}

export async function completeQueuedUpload(fileName: string, failedWalkIds: string[]): Promise<void> {
  const entries = await queueEntries({fileName, status: RamblersPublishQueueStatus.UPLOADING});
  const savedDuringUpload = entries.filter(entry => entry.savedAt > entry.uploadStartedAt);
  const now = dateTimeNowAsValue();
  await Promise.all(savedDuringUpload.map(entry => updateQueueEntry(entry, {status: RamblersPublishQueueStatus.WAITING, attempts: 0})));
  const unchanged = entries.filter(entry => !savedDuringUpload.includes(entry));
  const failed = unchanged.filter(entry => failedWalkIds.includes(entry.walkId));
  await Promise.all(unchanged.filter(entry => !failed.includes(entry)).map(entry => updateQueueEntry(entry, {
    status: RamblersPublishQueueStatus.PUBLISHED,
    completedAt: now,
    problems: [],
    attempts: 0,
    linkPending: true,
    dueAt: now + LINK_CHECK_MILLIS
  })));
  await recordQueueFailure(failed);
}
