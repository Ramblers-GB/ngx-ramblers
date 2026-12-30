import { RamblersPublishQueueEntry, RamblersPublishQueueStatus } from "../../models/ramblers-publish-queue.model";
import { displayDateAndTime } from "../dates";

export const RAMBLERS_PUBLISH_STATUS_LABELS: Record<RamblersPublishQueueStatus, string> = {
  [RamblersPublishQueueStatus.WAITING]: "Waiting",
  [RamblersPublishQueueStatus.UPLOADING]: "Uploading",
  [RamblersPublishQueueStatus.PUBLISHED]: "Published",
  [RamblersPublishQueueStatus.NEEDS_FIXING]: "Needs fixing",
  [RamblersPublishQueueStatus.FAILED]: "Failed"
};

export function publishNeedsAttention(entry: RamblersPublishQueueEntry | null): boolean {
  return [RamblersPublishQueueStatus.NEEDS_FIXING, RamblersPublishQueueStatus.FAILED].includes(entry?.status);
}

export function publishStatusTitle(entry: RamblersPublishQueueEntry, paused: boolean): string {
  switch (entry.status) {
    case RamblersPublishQueueStatus.WAITING:
      return paused ? "Waiting to publish to Ramblers, but the queue is paused" : `Waiting to publish to Ramblers, due ${displayDateAndTime(entry.dueAt)}`;
    case RamblersPublishQueueStatus.UPLOADING:
      return `Uploading to Ramblers since ${displayDateAndTime(entry.uploadStartedAt)}`;
    case RamblersPublishQueueStatus.PUBLISHED:
      return `Published to Ramblers ${displayDateAndTime(entry.completedAt)}`;
    case RamblersPublishQueueStatus.NEEDS_FIXING:
      return "Not published to Ramblers until this is fixed";
    default:
      return `Publishing to Ramblers failed ${displayDateAndTime(entry.completedAt)}`;
  }
}
