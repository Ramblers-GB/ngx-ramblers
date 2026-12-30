import { SectionToggleTab } from "./section-toggle.model";

export enum ScheduledTaskRunStatus {
  RUNNING = "running",
  SUCCEEDED = "succeeded",
  FAILED = "failed"
}

export enum ScheduledTaskScheduleFrequency {
  EVERY_MINUTES = "every-minutes",
  HOURLY = "hourly",
  EVERY_HOURS = "every-hours",
  DAILY = "daily",
  WEEKLY = "weekly",
  MONTHLY = "monthly",
  CUSTOM = "custom"
}

export enum ScheduledTaskId {
  BOOKING_REMINDERS = "booking-reminders",
  WALKS_MANAGER_SYNC = "walks-manager-sync",
  RAMBLERS_PUBLISH_QUEUE = "ramblers-publish-queue",
  TEAM_EMAILS_MEMBER_SYNC = "team-emails-member-sync",
  MEMBER_LOAD_HISTORY_CLEANUP = "member-load-history-cleanup",
  INBOX_MESSAGE_DIGEST = "inbox-message-digest",
  INBOX_TOKEN_HEALTH_CHECK = "inbox-token-health-check",
  INBOX_DELETED_PURGE = "inbox-deleted-purge",
  BREVO_UNSUBSCRIBES_SYNC = "brevo-unsubscribes-sync",
  BREVO_CAMPAIGN_RELEASE = "brevo-campaign-release",
  BREVO_SMTP_KEEPALIVE = "brevo-smtp-keepalive",
  SITE_REGISTRATION = "site-registration",
  BACKUPS = "backups",
  ATLAS_CONNECTIONS_CHECK = "atlas-connections-check"
}

export enum ScheduledTaskSubTab {
  MEMBERS = "members",
  WALKS_AND_EVENTS = "walks-and-events",
  INBOX = "inbox",
  BREVO = "brevo",
  PLATFORM = "platform",
  ALL = "all"
}

export const SCHEDULED_TASK_SUB_TABS: SectionToggleTab[] = [
  {value: ScheduledTaskSubTab.MEMBERS, label: "Members"},
  {value: ScheduledTaskSubTab.WALKS_AND_EVENTS, label: "Walks and events"},
  {value: ScheduledTaskSubTab.INBOX, label: "Inbox"},
  {value: ScheduledTaskSubTab.BREVO, label: "Brevo"},
  {value: ScheduledTaskSubTab.PLATFORM, label: "Platform"},
  {value: ScheduledTaskSubTab.ALL, label: "All"}
];

export const BACKUPS_TASK_NAME = "All-environments backup";

export interface BackupsTaskSettings {
  mongoDumpConcurrency: number;
  s3ObjectBackupConcurrency: number;
  uploadMongoDumpToS3ByDefault: boolean;
  includeS3ObjectsByDefault: boolean;
  perEnvironmentTimeoutMinutes: number;
  maxRetries: number;
  retryDelaySeconds: number;
}

export const DEFAULT_BACKUPS_TASK_SETTINGS: BackupsTaskSettings = {
  mongoDumpConcurrency: 1,
  s3ObjectBackupConcurrency: 1,
  uploadMongoDumpToS3ByDefault: true,
  includeS3ObjectsByDefault: true,
  perEnvironmentTimeoutMinutes: 45,
  maxRetries: 1,
  retryDelaySeconds: 60
};

export const SCHEDULED_TASK_SUB_TAB_GROUPS: Record<Exclude<ScheduledTaskSubTab, ScheduledTaskSubTab.ALL>, ScheduledTaskId[]> = {
  [ScheduledTaskSubTab.MEMBERS]: [
    ScheduledTaskId.TEAM_EMAILS_MEMBER_SYNC,
    ScheduledTaskId.MEMBER_LOAD_HISTORY_CLEANUP
  ],
  [ScheduledTaskSubTab.WALKS_AND_EVENTS]: [
    ScheduledTaskId.WALKS_MANAGER_SYNC,
    ScheduledTaskId.RAMBLERS_PUBLISH_QUEUE,
    ScheduledTaskId.BOOKING_REMINDERS
  ],
  [ScheduledTaskSubTab.INBOX]: [
    ScheduledTaskId.INBOX_MESSAGE_DIGEST,
    ScheduledTaskId.INBOX_TOKEN_HEALTH_CHECK,
    ScheduledTaskId.INBOX_DELETED_PURGE
  ],
  [ScheduledTaskSubTab.BREVO]: [
    ScheduledTaskId.BREVO_UNSUBSCRIBES_SYNC,
    ScheduledTaskId.BREVO_CAMPAIGN_RELEASE,
    ScheduledTaskId.BREVO_SMTP_KEEPALIVE
  ],
  [ScheduledTaskSubTab.PLATFORM]: [
    ScheduledTaskId.SITE_REGISTRATION,
    ScheduledTaskId.BACKUPS,
    ScheduledTaskId.ATLAS_CONNECTIONS_CHECK
  ]
};

export interface ScheduledTaskScheduleEdit {
  frequency: ScheduledTaskScheduleFrequency;
  minuteInterval: number;
  hourInterval: number;
  time: string;
  dayOfWeek: string;
  dayOfMonth: number;
}

export interface ScheduledTaskRun {
  startedAt: string;
  completedAt: string | null;
  status: ScheduledTaskRunStatus;
  message: string | null;
}

export interface ScheduledTaskRunRecord extends ScheduledTaskRun {
  taskId: string;
}

export interface ScheduledTaskClaim {
  _id: string;
  slot: string;
  holder: string;
  running: boolean;
  expiresAt: number;
}

export interface ScheduledTaskHistoryRow extends ScheduledTaskRun {
  rowKey: string;
  startedAtValue: number;
  completedAtValue: number;
  durationMillis: number;
  startedLabel: string;
  completedLabel: string;
  durationLabel: string;
  messageText: string;
}

export interface ScheduledTaskSummary {
  id: string;
  name: string;
  description: string;
  cronExpression: string;
  defaultCronExpression: string;
  scheduleDescription: string;
  enabled: boolean;
  nextRunAt: string | null;
  lastRun: ScheduledTaskRun | null;
  history: ScheduledTaskRun[];
  settings?: unknown;
}

export interface ScheduledTasksConfiguration {
  enabled: Record<string, boolean>;
  cronExpressions: Record<string, string>;
  settings?: Record<string, unknown>;
}
