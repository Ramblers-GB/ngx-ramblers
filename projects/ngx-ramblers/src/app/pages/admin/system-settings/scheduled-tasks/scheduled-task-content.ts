import { ScheduledTaskId } from "../../../../models/scheduled-task.model";
import { ScheduledTaskContent } from "../../../../models/scheduled-task-content.model";
import { MailCampaignQueueComponent } from "../mail/mail-campaign-queue";
import { BackupsTaskSettingsComponent } from "./backups-task-settings";
import { TeamEmailsMemberSyncTaskSettingsComponent } from "./team-emails-member-sync-task-settings";
import { MemberLoadHistoryTaskSettingsComponent } from "./member-load-history-task-settings";

export const SCHEDULED_TASK_CONTENT: Partial<Record<ScheduledTaskId, ScheduledTaskContent>> = {
  [ScheduledTaskId.BREVO_CAMPAIGN_RELEASE]: {title: "Campaign queue", component: MailCampaignQueueComponent, inputs: () => ({embedded: true})},
  [ScheduledTaskId.BACKUPS]: {title: "Backup settings", component: BackupsTaskSettingsComponent, inputs: task => ({taskValue: task})},
  [ScheduledTaskId.TEAM_EMAILS_MEMBER_SYNC]: {title: "Member sync settings", component: TeamEmailsMemberSyncTaskSettingsComponent, inputs: task => ({taskValue: task})},
  [ScheduledTaskId.MEMBER_LOAD_HISTORY_CLEANUP]: {title: "Clean-up settings", component: MemberLoadHistoryTaskSettingsComponent, inputs: task => ({taskValue: task})}
};
