import { ExtendedGroupEvent, InputSource } from "../../../projects/ngx-ramblers/src/app/models/group-event.model";
import { MemberCookie } from "../../../projects/ngx-ramblers/src/app/models/member.model";
import { ControllerRequest } from "../../../projects/ngx-ramblers/src/app/models/mongo.model";
import { RamblersPublishQueueEntry, RamblersPublishQueueStatus, RamblersWalkUploader } from "../../../projects/ngx-ramblers/src/app/models/ramblers-publish-queue.model";
import { RamblersEventType } from "../../../projects/ngx-ramblers/src/app/models/ramblers-walks-manager.model";
import { ScheduledTaskId } from "../../../projects/ngx-ramblers/src/app/models/scheduled-task.model";
import { EventType } from "../../../projects/ngx-ramblers/src/app/models/walk.model";
import { latestPublishedToRamblersData, walkStatusFor } from "../../../projects/ngx-ramblers/src/app/functions/walks/walk-history";
import { scheduledTasks, scheduledTaskTurnedOff, setScheduledTaskEnabled } from "../cron/scheduled-task-registry";
import { ramblersPublishQueue } from "../mongo/models/ramblers-publish-queue";
import { dateTimeFromIso, dateTimeNowAsValue } from "../shared/dates";
import { MINUTE_MILLIS } from "./ramblers-publish-queue-store";
import { RamblersPublishSettings } from "./ramblers-publish-queue.model";
import { ramblersPublishSettings } from "./ramblers-publish-settings";
import { ServerWalkUploads, serverWalkUploads } from "./server-walk-uploads";

export const STILL_ON_RAMBLERS = "This walk is no longer published from here, but Ramblers still shows it. If it should not be there, untick Publish to Ramblers and delete it from Walk Export, or delete it in Walks Manager";

function uploaderFrom(member: Partial<MemberCookie> | null): RamblersWalkUploader {
  const name = [member?.firstName, member?.lastName].filter(Boolean).join(" ") || member?.userName || "";
  return {name, memberId: member?.memberId || "system"};
}

export function walkCanBePublished(walk: ExtendedGroupEvent): boolean {
  return walk?.groupEvent?.item_type === RamblersEventType.GROUP_WALK
    && walk.fields?.inputSource !== InputSource.WALKS_MANAGER_CACHE
    && !!walk.fields?.publishing?.ramblers?.publish
    && !!walk.groupEvent.title
    && walkStatusFor(walk) === EventType.APPROVED
    && dateTimeFromIso(walk.groupEvent.start_date_time).toMillis() > dateTimeNowAsValue();
}

function uploadedToRamblers(walk: ExtendedGroupEvent): boolean {
  const upload = walk.fields?.ramblersUpload;
  return !!walk.groupEvent.id || (!!upload?.succeeded && !upload.removed);
}

export function stillOnRamblers(walk: ExtendedGroupEvent): boolean {
  return walk?.groupEvent?.item_type === RamblersEventType.GROUP_WALK
    && walk.fields?.inputSource !== InputSource.WALKS_MANAGER_CACHE
    && uploadedToRamblers(walk)
    && dateTimeFromIso(walk.groupEvent.start_date_time).toMillis() > dateTimeNowAsValue();
}

async function saveQueueEntry(walk: ExtendedGroupEvent, saved: Partial<RamblersPublishQueueEntry>, status: RamblersPublishQueueStatus): Promise<void> {
  const uploading = await ramblersPublishQueue.updateOne({walkId: walk.id, status: RamblersPublishQueueStatus.UPLOADING}, {$set: saved}).exec();
  if (uploading.matchedCount === 0) {
    await ramblersPublishQueue.updateOne({walkId: walk.id}, {$set: {...saved, status, attempts: 0, linkPending: false, uploadAgain: false}}, {upsert: true}).exec();
  }
}

function entryFrom(walk: ExtendedGroupEvent, savedBy: RamblersWalkUploader, problems: string[], dueAt: number): Partial<RamblersPublishQueueEntry> {
  return {
    title: walk.groupEvent.title,
    walkDate: walk.groupEvent.start_date_time,
    savedAt: dateTimeNowAsValue(),
    savedByMemberId: savedBy.memberId,
    savedByName: savedBy.name,
    problems,
    dueAt
  };
}

async function queueWalk(walk: ExtendedGroupEvent, uploads: ServerWalkUploads, savedBy: RamblersWalkUploader, settings: RamblersPublishSettings): Promise<void> {
  const validationMessages = uploads.toWalkExport({localWalk: walk, ramblersWalk: null}).validationMessages;
  const status = validationMessages.length > 0 && !walk.groupEvent.id ? RamblersPublishQueueStatus.NEEDS_FIXING : RamblersPublishQueueStatus.WAITING;
  await saveQueueEntry(walk, entryFrom(walk, savedBy, validationMessages, dateTimeNowAsValue() + settings.waitMinutes * MINUTE_MILLIS), status);
}

export async function startPublishQueueTask(): Promise<void> {
  const task = scheduledTasks().find(item => item.id === ScheduledTaskId.RAMBLERS_PUBLISH_QUEUE);
  if (task && !task.enabled && !await scheduledTaskTurnedOff(ScheduledTaskId.RAMBLERS_PUBLISH_QUEUE)) {
    await setScheduledTaskEnabled(ScheduledTaskId.RAMBLERS_PUBLISH_QUEUE, true);
  }
}

export async function queueSavedWalks(walks: ExtendedGroupEvent[], req: ControllerRequest): Promise<void> {
  const settings = await ramblersPublishSettings();
  if (settings.automatic) {
    const member = (req as ControllerRequest & {user?: Partial<MemberCookie>}).user || null;
    const savedBy = uploaderFrom(member);
    const publishable = walks.filter(walk => walkCanBePublished(walk));
    const leftOnRamblers = walks.filter(walk => !publishable.includes(walk) && stillOnRamblers(walk));
    const withdrawn = walks.filter(walk => !publishable.includes(walk) && !leftOnRamblers.includes(walk)).map(walk => walk?.id).filter(Boolean);
    await ramblersPublishQueue.deleteMany({walkId: {$in: withdrawn}, status: {$ne: RamblersPublishQueueStatus.UPLOADING}}).exec();
    await Promise.all(leftOnRamblers.map(walk => saveQueueEntry(walk, entryFrom(walk, savedBy, [STILL_ON_RAMBLERS], dateTimeNowAsValue()), RamblersPublishQueueStatus.NEEDS_FIXING)));
    if (publishable.length > 0) {
      const uploads = await serverWalkUploads(settings, savedBy, !!member?.walkAdmin);
      const pending = publishable.filter(walk => uploads.needsRamblersPublish(walk) || !latestPublishedToRamblersData(walk));
      const unchanged = publishable.filter(walk => !pending.includes(walk)).map(walk => walk.id);
      await ramblersPublishQueue.deleteMany({walkId: {$in: unchanged}, status: RamblersPublishQueueStatus.NEEDS_FIXING}).exec();
      await Promise.all(pending.map(walk => queueWalk(walk, uploads, savedBy, settings)));
      if (pending.length > 0) {
        await startPublishQueueTask();
      }
    }
  }
}
