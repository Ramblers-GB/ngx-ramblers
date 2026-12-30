import { Request, Response } from "express";
import { isValidObjectId } from "mongoose";
import { memberLeadsWalk } from "../../../projects/ngx-ramblers/src/app/functions/walks/walk-leader-fields";
import { ExtendedGroupEvent } from "../../../projects/ngx-ramblers/src/app/models/group-event.model";
import { MemberCookie } from "../../../projects/ngx-ramblers/src/app/models/member.model";
import { ApiAction } from "../../../projects/ngx-ramblers/src/app/models/api-response.model";
import { RamblersPublishQueueSummary } from "../../../projects/ngx-ramblers/src/app/models/ramblers-publish-queue.model";
import { ScheduledTaskId } from "../../../projects/ngx-ramblers/src/app/models/scheduled-task.model";
import { scheduledTaskTurnedOff } from "../cron/scheduled-task-registry";
import { extendedGroupEvent } from "../mongo/models/extended-group-event";
import { createErrorDebugLog } from "../shared/error-debug-log";
import { removeQueuedWalk, retryQueuedWalk } from "./ramblers-publish-queue-processor";
import { startPublishQueueTask } from "./ramblers-publish-queue-saves";
import { pauseQueue, publishStatusForWalk, queueEntries, queueState } from "./ramblers-publish-queue-store";
import { ramblersPublishSettings } from "./ramblers-publish-settings";

const errorDebugLog = createErrorDebugLog("ramblers-publish-queue");
const UPLOADING_OR_MISSING = "This walk is uploading now, or is no longer in the queue";

async function queueSummary(): Promise<RamblersPublishQueueSummary> {
  const [settings, state, entries, taskTurnedOff] = await Promise.all([
    ramblersPublishSettings(), queueState(), queueEntries(), scheduledTaskTurnedOff(ScheduledTaskId.RAMBLERS_PUBLISH_QUEUE)
  ]);
  return {...state, automatic: settings.automatic, taskTurnedOff, entries};
}

function failed(res: Response, message: string, error: any): void {
  errorDebugLog(message, error);
  res.status(500).json({message, error: error?.message});
}

export async function publishQueue(req: Request, res: Response): Promise<void> {
  try {
    res.json({action: ApiAction.QUERY, response: await queueSummary()});
  } catch (error) {
    failed(res, "The publish queue could not be read", error);
  }
}

async function canSeePublishStatus(member: Partial<MemberCookie>, walkId: string): Promise<boolean> {
  if (member?.walkAdmin) {
    return true;
  } else {
    const walk = member?.memberId && isValidObjectId(walkId) ? await extendedGroupEvent.findById(walkId).lean<ExtendedGroupEvent>().exec() : null;
    return memberLeadsWalk(member?.memberId, walk);
  }
}

export async function walkPublishStatus(req: Request, res: Response): Promise<void> {
  try {
    if (await canSeePublishStatus(req.user as Partial<MemberCookie>, req.params.walkId)) {
      res.json({action: ApiAction.QUERY, response: await publishStatusForWalk(req.params.walkId)});
    } else {
      res.status(403).json({message: "Only the walk's leader or a walk admin can see its publish status"});
    }
  } catch (error) {
    failed(res, "The publish status could not be read", error);
  }
}

export async function pausePublishQueue(req: Request, res: Response): Promise<void> {
  try {
    const member = req.user as Partial<MemberCookie>;
    await pauseQueue(req.body?.paused === true, [member?.firstName, member?.lastName].filter(Boolean).join(" "));
    res.json({action: ApiAction.UPDATE, response: await queueSummary()});
  } catch (error) {
    failed(res, "The publish queue could not be changed", error);
  }
}

export async function retryQueueEntry(req: Request, res: Response): Promise<void> {
  try {
    if (await retryQueuedWalk(req.params.id)) {
      await startPublishQueueTask();
      res.json({action: ApiAction.UPDATE, response: await queueSummary()});
    } else {
      res.status(409).json({message: UPLOADING_OR_MISSING});
    }
  } catch (error) {
    failed(res, "The walk could not be retried", error);
  }
}

export async function removeQueueEntryById(req: Request, res: Response): Promise<void> {
  try {
    if (await removeQueuedWalk(req.params.id)) {
      res.json({action: ApiAction.DELETE, response: await queueSummary()});
    } else {
      res.status(409).json({message: UPLOADING_OR_MISSING});
    }
  } catch (error) {
    failed(res, "The walk could not be removed from the queue", error);
  }
}
