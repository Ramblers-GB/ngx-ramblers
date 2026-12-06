import { MemberPrivileges, StatusMessage } from "./member.model";
import { NotificationConfig } from "./mail.model";


export interface TeamEmailsMemberSyncSettings {
  welcomeNotificationConfigId: string | null;
  expiryNotificationConfigId: string | null;
  maximumDropPercent: number;
  maximumRemovalPercent: number;
  allowNextLargeChange: boolean;
  emailSummaryWhenChanged: boolean;
}

export const DEFAULT_TEAM_EMAILS_MEMBER_SYNC_SETTINGS: TeamEmailsMemberSyncSettings = {
  welcomeNotificationConfigId: null,
  expiryNotificationConfigId: null,
  maximumDropPercent: 10,
  maximumRemovalPercent: 5,
  allowNextLargeChange: false,
  emailSummaryWhenChanged: true
};

export const TEAM_EMAILS_MEMBER_SYNC_LIMITS = {
  maximumDropPercent: {minimum: 1, maximum: 50},
  maximumRemovalPercent: {minimum: 1, maximum: 50}
};

export enum TeamEmailsSyncRunOutcome {
  LOADED = "loaded",
  STOPPED = "stopped"
}

export enum TeamEmailsSafeguard {
  FETCH_FAILED = "fetch-failed",
  EMPTY_SNAPSHOT = "empty-snapshot",
  PARTIAL_SNAPSHOT = "partial-snapshot",
  SHARP_DROP = "sharp-drop",
  TOO_MANY_REMOVALS = "too-many-removals"
}

export interface TeamEmailsSafeguardTrip {
  safeguard: TeamEmailsSafeguard;
  reason: string;
}

export interface TeamEmailsSyncRun {
  id?: string;
  startedAt: number;
  completedAt: number;
  welcomeBaselineAt?: number | null;
  outcome: TeamEmailsSyncRunOutcome;
  uploadSessionId: string | null;
  supporterCount: number;
  teamCounts: Record<string, number>;
  safeguard?: TeamEmailsSafeguard | null;
  reason?: string | null;
  emailed: number;
  removed: number;
}

export const AUTOMATIC_REMOVAL_PROTECTING_PRIVILEGES: (keyof MemberPrivileges)[] = [
  "memberAdmin",
  "userAdmin",
  "walkAdmin",
  "volunteerAdmin",
  "socialAdmin",
  "contentAdmin",
  "financeAdmin",
  "treasuryAdmin",
  "fileAdmin",
  "committee"
];

export interface TeamEmailsMemberSyncResult {
  loaded: boolean;
  trip: TeamEmailsSafeguardTrip | null;
  messages: string[];
  errors: string[];
}

export interface TeamEmailsConfigStep {
  config: NotificationConfig;
  removesMembers: boolean;
  welcomeAfter?: number | null;
}

export interface TeamEmailsStepOutcome {
  emailed: number;
  removed: number;
  emailedMemberIds: string[];
  messages: StatusMessage[];
}
