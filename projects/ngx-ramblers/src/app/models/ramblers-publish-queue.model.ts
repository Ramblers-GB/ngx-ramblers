import { ApiResponse, Identifiable } from "./api-response.model";

export interface RamblersWalkUploader {
  name: string;
  memberId: string;
}

export enum RamblersPublishMode {
  MANUAL = "manual",
  AUTOMATIC = "automatic"
}

export interface RamblersPublishConfig {
  mode: RamblersPublishMode;
  waitMinutes: number;
  retries: number;
  emailOnFailure: boolean;
}

export const DEFAULT_RAMBLERS_PUBLISH_CONFIG: RamblersPublishConfig = {
  mode: RamblersPublishMode.MANUAL,
  waitMinutes: 5,
  retries: 3,
  emailOnFailure: true
};

export enum RamblersPublishQueueStatus {
  WAITING = "waiting",
  UPLOADING = "uploading",
  PUBLISHED = "published",
  NEEDS_FIXING = "needs-fixing",
  FAILED = "failed"
}

export enum RamblersPublishQueueSortField {
  WALK_DATE = "walkDate",
  TITLE = "title",
  STATUS = "status",
  DUE_AT = "dueAt",
  COMPLETED_AT = "completedAt",
  SAVED_BY = "savedByName"
}

export interface RamblersPublishQueueEntry extends Identifiable {
  walkId: string;
  title: string;
  walkDate: string;
  status: RamblersPublishQueueStatus;
  dueAt: number;
  savedAt: number;
  savedByMemberId: string;
  savedByName: string;
  attempts: number;
  problems: string[];
  fileName: string | null;
  uploadStartedAt: number | null;
  completedAt: number | null;
  linkPending: boolean;
  uploadedTitle: string | null;
  uploadedWalkDate: string | null;
  uploadAgain: boolean;
  ramblersEmptySince?: number | null;
  ramblersEmptyCheckedAt?: number | null;
}

export interface RamblersPublishQueueState {
  paused: boolean;
  pausedBy: string | null;
  pausedAt: number | null;
}

export interface RamblersPublishQueueSummary extends RamblersPublishQueueState {
  automatic: boolean;
  taskTurnedOff: boolean;
  entries: RamblersPublishQueueEntry[];
}

export interface RamblersPublishQueueSummaryApiResponse extends ApiResponse {
  response?: RamblersPublishQueueSummary;
}

export interface RamblersPublishWalkStatus {
  automatic: boolean;
  paused: boolean;
  entry: RamblersPublishQueueEntry | null;
}

export interface RamblersPublishWalkStatusApiResponse extends ApiResponse {
  response?: RamblersPublishWalkStatus;
}
