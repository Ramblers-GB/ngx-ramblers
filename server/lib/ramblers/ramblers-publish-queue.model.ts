import { CommitteeMember } from "../../../projects/ngx-ramblers/src/app/models/committee.model";
import { RamblersPublishConfig, RamblersPublishQueueEntry } from "../../../projects/ngx-ramblers/src/app/models/ramblers-publish-queue.model";
import { SystemConfig } from "../../../projects/ngx-ramblers/src/app/models/system.model";
import { WalksConfig } from "../../../projects/ngx-ramblers/src/app/models/walks-config.model";
import { WalkExportData } from "../../../projects/ngx-ramblers/src/app/models/walk.model";
import { ExtendedGroupEvent } from "../../../projects/ngx-ramblers/src/app/models/group-event.model";

export interface RamblersPublishSettings extends RamblersPublishConfig {
  automatic: boolean;
  system: SystemConfig;
  walks: WalksConfig;
}

export interface RamblersPublishUploadContext {
  settings: RamblersPublishSettings;
  coordinator: CommitteeMember | null;
  baseUrl: string;
  walkAdmin: boolean;
  entries: RamblersPublishQueueEntry[];
}

export interface QueuedWalk {
  entry: RamblersPublishQueueEntry;
  walk: ExtendedGroupEvent | null;
}

export interface QueuedWalkExport extends QueuedWalk {
  walkExport: WalkExportData;
  needsUpload: boolean;
  undoesUpload: boolean;
}

export interface QueuedWalkProblem {
  entry: RamblersPublishQueueEntry;
  problem: string;
}
