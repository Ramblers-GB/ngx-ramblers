import debug from "debug";
import { envConfig } from "../env-config/env-config";
import { extendedGroupEvent } from "../mongo/models/extended-group-event";
import { dateTimeNowAsValue } from "../shared/dates";
import { Status } from "../../../projects/ngx-ramblers/src/app/models/ramblers-upload-audit.model";
import { EventField, RamblersUploadOutcome } from "../../../projects/ngx-ramblers/src/app/models/walk.model";
import { ExtendedGroupEvent } from "../../../projects/ngx-ramblers/src/app/models/group-event.model";
import { publishedToRamblersEvent } from "../../../projects/ngx-ramblers/src/app/functions/walks/walk-event-snapshot";
import { WalkUploadFailure } from "../../../projects/ngx-ramblers/src/app/models/ramblers-walks-manager.model";
import { RamblersUploadWalks } from "../models/ramblers-upload-execution.model";
import { completeQueuedUpload } from "./ramblers-publish-queue-store";

const debugLog = debug(envConfig.logNamespace("ramblers-upload-outcome"));
debugLog.enabled = true;

const uploadsAwaitingOutcome = new Map<string, RamblersUploadWalks>();

export function rememberRamblersUploadWalks(jobId: string, walks: RamblersUploadWalks): void {
  if (walks.localWalkIds.length > 0) {
    uploadsAwaitingOutcome.set(jobId, walks);
  }
}

function failedWalkIds(walks: RamblersUploadWalks, status: Status, failures: WalkUploadFailure[] | null): string[] {
  if (status === Status.SUCCESS) {
    return [];
  } else if (failures?.every(failure => !!failure.localWalkId)) {
    return failures.map(failure => failure.localWalkId);
  } else {
    return walks.localWalkIds;
  }
}

export async function recordRamblersUploadOutcome(jobId: string, status: Status, failures: WalkUploadFailure[] | null = null): Promise<void> {
  const walks = uploadsAwaitingOutcome.get(jobId);
  uploadsAwaitingOutcome.delete(jobId);
  if (walks) {
    const at = dateTimeNowAsValue();
    const failed = failedWalkIds(walks, status, failures);
    const outcomeFor = (succeeded: boolean): RamblersUploadOutcome => ({fileName: walks.fileName, succeeded, at});
    const uploaded = await extendedGroupEvent.find({_id: {$in: walks.localWalkIds}}).lean<(ExtendedGroupEvent & {_id: unknown})[]>().exec();
    await Promise.all(uploaded.map(walk => {
      const succeeded = !failed.includes(String(walk._id));
      return extendedGroupEvent.updateOne({_id: walk._id}, {
        $set: {[EventField.RAMBLERS_UPLOAD]: outcomeFor(succeeded)},
        ...(succeeded ? {$push: {events: publishedToRamblersEvent(walk, at, walks.memberId)}} : {})
      }).exec();
    }));
    await completeQueuedUpload(walks.fileName, failed);
    debugLog(`${walks.fileName}: recorded upload on ${uploaded.length} walks, ${failed.length} failed`);
  }
}
