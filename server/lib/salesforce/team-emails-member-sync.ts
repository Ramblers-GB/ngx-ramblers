import mongoose from "mongoose";
import debug from "debug";
import { uniq, uniqBy } from "es-toolkit/compat";
import { envConfig } from "../env-config/env-config";
import { dateTimeNowAsValue } from "../shared/dates";
import { pluraliseWithCount } from "../../../projects/ngx-ramblers/src/app/functions/strings";
import { runSalesforceSync } from "./salesforce-sync";
import { applyMemberBulkLoad } from "../mongo/controllers/member-bulk-apply";
import { filterSelectionFor, memberIdsForSelection } from "../mongo/controllers/email-composer-audience";
import { applyPostSendActionsToMembers } from "../mongo/controllers/member-bulk-delete";
import { sendNotificationToMembersUnattended } from "../brevo/transactional-mail/batch-transactional-send";
import { member } from "../mongo/models/member";
import { memberBulkLoadAudit } from "../mongo/models/member-bulk-load-audit";
import { memberUpdateAudit } from "../mongo/models/member-update-audit";
import { teamEmailsSyncRun } from "../mongo/models/team-emails-sync-run";
import { notificationConfig as notificationConfigModel } from "../mongo/models/notification-config";
import * as transforms from "../mongo/controllers/transforms";
import { NotificationConfig, PostSendActionsResult, SendPurpose } from "../../../projects/ngx-ramblers/src/app/models/mail.model";
import { memberBulkLoadSessionDigest, recordMemberBulkLoadSummarySent } from "../mongo/controllers/member-bulk-load-audit";
import { memberBulkLoadDigestEmailMapped, sendMemberBulkLoadDigestEmailToUsualRecipients } from "../brevo/transactional-mail/send-member-bulk-load-digest-email";
import { assertSendAllowed } from "../brevo/send-permission";
import { memberBulkLoadDigestHasChanges } from "../../../projects/ngx-ramblers/src/app/functions/member-bulk-load-digest";
import { MemberAction, MemberBulkLoadAudit, StatusMessage, SYSTEM_MEMBER_ID } from "../../../projects/ngx-ramblers/src/app/models/member.model";
import { BatchSendEntryStatus, BatchSendStatus, RecipientMode } from "../../../projects/ngx-ramblers/src/app/models/email-composer.model";
import {
  AUTOMATIC_REMOVAL_PROTECTING_PRIVILEGES,
  TeamEmailsConfigStep,
  TeamEmailsMemberSyncResult,
  TeamEmailsMemberSyncSettings,
  TeamEmailsSafeguardTrip,
  TeamEmailsStepOutcome,
  TeamEmailsSyncRun,
  TeamEmailsSyncRunOutcome
} from "../../../projects/ngx-ramblers/src/app/models/team-emails-member-sync.model";
import {
  failedSaveSafeguardTrip,
  fetchSafeguardTrip,
  removalShareSafeguardTrip,
  snapshotSafeguardTrip
} from "../../../projects/ngx-ramblers/src/app/functions/team-emails-member-sync";
import { notificationConfigChain } from "../../../projects/ngx-ramblers/src/app/functions/notification-config-chain";
import { priorSendExclusionApplies, workflowRemovesRecipients } from "../../../projects/ngx-ramblers/src/app/functions/email-composer-audience";

const debugLog = debug(envConfig.logNamespace("team-emails-member-sync"));
debugLog.enabled = true;

const NOTHING_CHANGED = "No members were loaded, removed or emailed.";

function info(message: string): StatusMessage {
  return {status: "info", message};
}

function error(message: string): StatusMessage {
  return {status: "error", message};
}

function subjectOf(config: NotificationConfig): string {
  return `"${config.subject?.text || config.id}"`;
}

function rememberSentBefore(config: NotificationConfig): boolean {
  return priorSendExclusionApplies(config, config.defaultMemberSelection);
}

async function latestBulkLoadBaseline(): Promise<TeamEmailsSyncRun | null> {
  const latest = await memberBulkLoadAudit.aggregate([
    {$match: {"members.0": {$exists: true}}},
    {$sort: {createdDate: -1}},
    {$limit: 1},
    {$project: {createdDate: 1, supporterCount: {$size: "$members"}}}
  ]).exec();
  return latest.length > 0
    ? {startedAt: latest[0].createdDate, completedAt: latest[0].createdDate, outcome: TeamEmailsSyncRunOutcome.LOADED, uploadSessionId: latest[0]._id.toString(), supporterCount: latest[0].supporterCount, teamCounts: {}, emailed: 0, removed: 0}
    : null;
}

async function previousScheduledRun(): Promise<TeamEmailsSyncRun | null> {
  const run = await teamEmailsSyncRun.findOne({outcome: TeamEmailsSyncRunOutcome.LOADED}).sort({startedAt: -1}).lean().exec();
  return run ? transforms.toObjectWithId(run) as TeamEmailsSyncRun : null;
}

async function recordRun(run: TeamEmailsSyncRun): Promise<void> {
  await teamEmailsSyncRun.create(run);
}

async function stopRun(audit: MemberBulkLoadAudit, trip: TeamEmailsSafeguardTrip, startedAt: number, supporterCount: number, teamCounts: Record<string, number>, settings: TeamEmailsMemberSyncSettings): Promise<TeamEmailsMemberSyncResult> {
  const message = `Stopped by a safeguard: ${trip.reason} ${NOTHING_CHANGED}`;
  debugLog(message);
  const stopped = await memberBulkLoadAudit.create({...audit, members: [], auditLog: [...audit.auditLog, error(message)]});
  await recordSummary(stopped.id, settings);
  await recordRun({
    startedAt,
    completedAt: dateTimeNowAsValue(),
    outcome: TeamEmailsSyncRunOutcome.STOPPED,
    uploadSessionId: null,
    supporterCount,
    teamCounts,
    safeguard: trip.safeguard,
    reason: trip.reason,
    emailed: 0,
    removed: 0
  });
  return {loaded: false, trip, messages: [message], errors: []};
}

async function allNotificationConfigs(): Promise<NotificationConfig[]> {
  const documents = await notificationConfigModel.find({}).lean().exec();
  return documents.map(document => transforms.toObjectWithId(document) as NotificationConfig);
}

function configSteps(configIds: string[], configs: NotificationConfig[]): TeamEmailsConfigStep[] {
  const chained = configIds
    .map(configId => configs.find(config => config.id === configId))
    .filter(config => !!config)
    .flatMap(config => notificationConfigChain(config, configs));
  return uniqBy(chained, config => config.id).map(config => ({config, removesMembers: workflowRemovesRecipients(config)}));
}

async function memberIdsCreatedByMemberLoads(): Promise<mongoose.Types.ObjectId[]> {
  const memberIds: string[] = await memberUpdateAudit.distinct("memberId", {memberAction: MemberAction.created}).exec();
  return memberIds.filter(memberId => mongoose.isValidObjectId(memberId)).map(memberId => new mongoose.Types.ObjectId(memberId));
}

async function protectedMemberIds(): Promise<Set<string>> {
  const createdByMemberLoads = await memberIdsCreatedByMemberLoads();
  const documents: any[] = await member.find({$or: [
    ...AUTOMATIC_REMOVAL_PROTECTING_PRIVILEGES.map(privilege => ({[privilege]: true})),
    {_id: {$nin: createdByMemberLoads}}
  ]}, {_id: 1}).lean().exec();
  return new Set(documents.map(document => document._id.toString()));
}

async function selectedMemberIds(step: TeamEmailsConfigStep, excludedIds: Set<string>): Promise<string[]> {
  const selection = await filterSelectionFor({
    notificationConfigId: step.config.id,
    recipientMode: RecipientMode.SELECTED_MEMBERS,
    preFilterKey: step.config.defaultMemberSelection,
    narrowListId: null,
    includeAlreadySent: false,
    keepMemberIds: []
  });
  const eligibleIds = step.welcomeAfter && selection.memberIds.length > 0
    ? (await member.find({_id: {$in: selection.memberIds}, createdDate: {$gt: step.welcomeAfter}}, {_id: 1}).lean().exec()).map(document => document._id.toString())
    : selection.memberIds;
  return eligibleIds.filter(memberId => !excludedIds.has(memberId));
}

function removalExclusions(step: TeamEmailsConfigStep, protectedIds: Set<string>): Set<string> {
  return step.removesMembers ? protectedIds : new Set<string>();
}

async function removedMemberCount(memberIds: string[]): Promise<number> {
  const remaining = memberIds.length > 0 ? await member.countDocuments({_id: {$in: memberIds}, groupMember: true}).exec() : 0;
  return memberIds.length - remaining;
}

async function recordSummary(uploadSessionId: string, settings: TeamEmailsMemberSyncSettings): Promise<StatusMessage[]> {
  const summaryMessages = settings.emailSummaryWhenChanged ? await emailRunSummary(uploadSessionId) : [];
  if (summaryMessages.length > 0) {
    await memberBulkLoadAudit.updateOne({_id: uploadSessionId}, {$push: {auditLog: {$each: summaryMessages}}}).exec();
  }
  return summaryMessages;
}

async function runStep(step: TeamEmailsConfigStep, protectedIds: Set<string>, emailedThisRun: Set<string>, failedIds: Set<string>): Promise<TeamEmailsStepOutcome> {
  const label = subjectOf(step.config);
  if (!rememberSentBefore(step.config)) {
    return {emailed: 0, removed: 0, emailedMemberIds: [], messages: [error(`${label} was not sent: its email configuration needs a default member selection that skips members who have already received it.`)]};
  } else {
    const memberIds = await selectedMemberIds(step, new Set([...removalExclusions(step, protectedIds), ...emailedThisRun, ...failedIds]));
    if (memberIds.length === 0) {
      return {emailed: 0, removed: 0, emailedMemberIds: [], messages: [info(`Nobody is due ${label}.`)]};
    } else {
      try {
        const progress = await sendNotificationToMembersUnattended(step.config, memberIds);
        const removed = step.removesMembers ? await removedMemberCount(memberIds) : 0;
        return {
          emailed: progress.sentCount,
          removed,
          emailedMemberIds: progress.entries.filter(entry => entry.status === BatchSendEntryStatus.Sent).map(entry => entry.memberId),
          messages: [
            info(`Sent ${label} to ${pluraliseWithCount(progress.sentCount, "member")}${progress.skippedCount > 0 ? `; ${progress.skippedCount} could not be emailed because of their email settings` : ""}.`),
            ...(removed > 0 ? [info(`${label} removed ${pluraliseWithCount(removed, "member")} from the group, as its post-send actions say.`)] : []),
            ...(progress.status === BatchSendStatus.FAILED ? [error(`${label} stopped early: ${progress.errorMessage}. Members it had not reached will be tried again at the next load.`)] : []),
            ...(progress.failedCount > 0 ? [error(`${label} failed for ${pluraliseWithCount(progress.failedCount, "member")}. To avoid sending it twice they will not be sent it again automatically; send it from the email composer if they still need it.`)] : [])
          ]
        };
      } catch (sendError: any) {
        debugLog("runStep failed:", step.config.id, sendError?.message ?? sendError);
        return {emailed: 0, removed: 0, emailedMemberIds: [], messages: [error(`${label} could not be sent: ${sendError?.message ?? sendError}. It will be tried again at the next load.`)]};
      }
    }
  }
}

async function runSteps(steps: TeamEmailsConfigStep[], protectedIds: Set<string>, failedIds: Set<string>): Promise<TeamEmailsStepOutcome> {
  return steps.reduce(async (previousOutcome, step) => {
    const outcome = await previousOutcome;
    const stepOutcome = await runStep(step, protectedIds, new Set(outcome.emailedMemberIds), failedIds);
    return {
      emailed: outcome.emailed + stepOutcome.emailed,
      removed: outcome.removed + stepOutcome.removed,
      emailedMemberIds: [...outcome.emailedMemberIds, ...stepOutcome.emailedMemberIds],
      messages: [...outcome.messages, ...stepOutcome.messages]
    };
  }, Promise.resolve<TeamEmailsStepOutcome>({emailed: 0, removed: 0, emailedMemberIds: [], messages: []}));
}

async function withoutEmailMemberIds(settings: TeamEmailsMemberSyncSettings, protectedIds: Set<string>, failedIds: Set<string>): Promise<string[]> {
  const memberIds = settings.withoutEmail ? await memberIdsForSelection(settings.withoutEmail) : [];
  const excludedIds = workflowRemovesRecipients(settings.withoutEmail) ? protectedIds : new Set<string>();
  return memberIds.filter(memberId => !excludedIds.has(memberId) && !failedIds.has(memberId));
}

function withoutEmailMessage(result: PostSendActionsResult, actedOn: number): string {
  const parts = [
    ...(result.deleted > 0 ? [`deleted ${pluraliseWithCount(result.deleted, "member")}`] : []),
    ...(result.disabled > 0 ? [`removed ${pluraliseWithCount(result.disabled, "member")} from the group`] : [])
  ];
  return `Without emailing them: ${parts.length > 0 ? parts.join(" and ") : `acted on ${pluraliseWithCount(actedOn, "member")}`}.`;
}

async function runWithoutEmail(settings: TeamEmailsMemberSyncSettings, protectedIds: Set<string>, failedIds: Set<string>): Promise<TeamEmailsStepOutcome> {
  if (!settings.withoutEmail) {
    return {emailed: 0, removed: 0, emailedMemberIds: [], messages: []};
  } else {
    const memberIds = await withoutEmailMemberIds(settings, protectedIds, failedIds);
    if (memberIds.length === 0) {
      return {emailed: 0, removed: 0, emailedMemberIds: [], messages: [info("Nobody needed acting on without an email.")]};
    } else {
      const result = await applyPostSendActionsToMembers(memberIds, settings.withoutEmail.postSendActions ?? [], SYSTEM_MEMBER_ID);
      return {emailed: 0, removed: result.deleted + result.disabled, emailedMemberIds: [], messages: [info(withoutEmailMessage(result, memberIds.length))]};
    }
  }
}

async function runStepsThenWithoutEmail(steps: TeamEmailsConfigStep[], protectedIds: Set<string>, failedIds: Set<string>, settings: TeamEmailsMemberSyncSettings): Promise<TeamEmailsStepOutcome> {
  const emailOutcome = await runSteps(steps, protectedIds, failedIds);
  const withoutEmailOutcome = await runWithoutEmail(settings, protectedIds, failedIds);
  return {
    emailed: emailOutcome.emailed,
    removed: emailOutcome.removed + withoutEmailOutcome.removed,
    emailedMemberIds: emailOutcome.emailedMemberIds,
    messages: [...emailOutcome.messages, ...withoutEmailOutcome.messages]
  };
}

async function removalTrip(steps: TeamEmailsConfigStep[], protectedIds: Set<string>, settings: TeamEmailsMemberSyncSettings): Promise<TeamEmailsSafeguardTrip | null> {
  const removingSteps = steps.filter(step => step.removesMembers && rememberSentBefore(step.config));
  const withoutEmailRemoves = workflowRemovesRecipients(settings.withoutEmail);
  const selections = [
    ...await Promise.all(removingSteps.map(step => selectedMemberIds(step, protectedIds))),
    withoutEmailRemoves ? await withoutEmailMemberIds(settings, protectedIds, new Set<string>()) : []
  ];
  const groupMemberCount = removingSteps.length > 0 || withoutEmailRemoves ? await member.countDocuments({groupMember: true}).exec() : 0;
  return removalShareSafeguardTrip(uniq(selections.flat()).length, groupMemberCount, settings);
}

async function emailRunSummary(uploadSessionId: string): Promise<StatusMessage[]> {
  try {
    const digest = await memberBulkLoadSessionDigest(uploadSessionId);
    if (!digest || !memberBulkLoadDigestHasChanges(digest)) {
      return [info("Nothing changed, so no summary email was sent.")];
    } else if (!await memberBulkLoadDigestEmailMapped()) {
      return [info("No summary email is set up in Mail Settings → Built-in Processes, so no summary was sent.")];
    } else {
      await assertSendAllowed(SendPurpose.BULK_LOAD_DIGEST, {requestedBy: SYSTEM_MEMBER_ID});
      const summary = await sendMemberBulkLoadDigestEmailToUsualRecipients(digest);
      if (summary.sent) {
        await recordMemberBulkLoadSummarySent(digest, SYSTEM_MEMBER_ID, summary.recipients);
        return [info(`Summary emailed to ${summary.recipients.map(recipient => recipient.name || recipient.email).join(", ")}.`)];
      } else {
        return [error(`The summary email was not sent: ${summary.problem}`)];
      }
    }
  } catch (summaryError: any) {
    debugLog("emailRunSummary failed:", summaryError?.message ?? summaryError);
    return [error(`The summary email was not sent: ${summaryError?.message ?? summaryError}`)];
  }
}

export async function runTeamEmailsMemberSync(settings: TeamEmailsMemberSyncSettings): Promise<TeamEmailsMemberSyncResult> {
  const startedAt = dateTimeNowAsValue();
  const outcome = await runSalesforceSync({createdBy: SYSTEM_MEMBER_ID});
  const supporterCount = outcome.audit.members?.length ?? 0;
  const teamCounts = outcome.teamCounts ?? {};
  const previousScheduled = await previousScheduledRun();
  const previous = previousScheduled ?? await latestBulkLoadBaseline();
  const snapshotTrip = fetchSafeguardTrip(outcome.errorCode, outcome.errorMessage) ?? snapshotSafeguardTrip(supporterCount, teamCounts, previous, settings);
  if (snapshotTrip) {
    return stopRun(outcome.audit, snapshotTrip, startedAt, supporterCount, teamCounts, settings);
  } else {
    const saved = await memberBulkLoadAudit.create(outcome.audit);
    const uploadSessionId: string = saved.id;
    const applyResult = await applyMemberBulkLoad({uploadSessionId}, SYSTEM_MEMBER_ID);
    const failedSaveTrip = failedSaveSafeguardTrip(applyResult.failed, applyResult.total, settings);
    if (failedSaveTrip) {
      const message = `Stopped by a safeguard: ${failedSaveTrip.reason} No emails or post-send actions were run; resolve the load errors before retrying.`;
      await memberBulkLoadAudit.updateOne({_id: uploadSessionId}, {$push: {auditLog: error(message)}}).exec();
      const summaryMessages = await recordSummary(uploadSessionId, settings);
      await recordRun({startedAt, completedAt: dateTimeNowAsValue(), outcome: TeamEmailsSyncRunOutcome.STOPPED, uploadSessionId, supporterCount, teamCounts, safeguard: failedSaveTrip.safeguard, reason: failedSaveTrip.reason, emailed: 0, removed: 0});
      return {loaded: false, trip: failedSaveTrip, messages: [message, ...summaryMessages.map(summary => summary.message)], errors: [message]};
    } else {
      const failedIds = new Set(applyResult.failedMemberIds);
      const configs = await allNotificationConfigs();
      const welcomeIds = previousScheduled ? [settings.welcomeNotificationConfigId] : [];
      const welcomeAfter = previousScheduled?.welcomeBaselineAt ?? previousScheduled?.completedAt ?? dateTimeNowAsValue();
      const welcomeSteps = configSteps(welcomeIds.filter(configId => !!configId), configs).map(step => ({...step, welcomeAfter}));
      const steps = uniqBy([...welcomeSteps, ...configSteps([settings.expiryNotificationConfigId].filter(configId => !!configId), configs)], step => step.config.id);
      const protectedIds = await protectedMemberIds();
      const trip = await removalTrip(steps, protectedIds, settings);
      const stepOutcome: TeamEmailsStepOutcome = trip
        ? {emailed: 0, removed: 0, emailedMemberIds: [], messages: [error(`Stopped by a safeguard: ${trip.reason} No members were removed or emailed.`)]}
        : await runStepsThenWithoutEmail(steps, protectedIds, failedIds, settings);
      const messages: StatusMessage[] = [
        info(`Members loaded: ${applyResult.created} created, ${applyResult.updated} updated, ${applyResult.skipped} unchanged.`),
        ...(applyResult.failed > 0 ? [error(`${pluraliseWithCount(applyResult.failed, "member")} could not be saved, so ${applyResult.failed === 1 ? "was" : "were"} left out of the emails and post-send actions in this run. See Member Bulk Load → Upload History for details.`)] : []),
        ...(settings.welcomeNotificationConfigId && !previousScheduled ? [info("This is the first automatic load, so no welcome emails were sent; new members from the next load onwards will be welcomed.")] : []),
        ...stepOutcome.messages
      ];
      await memberBulkLoadAudit.updateOne({_id: uploadSessionId}, {$push: {auditLog: {$each: messages}}}).exec();
      const summaryMessages = await recordSummary(uploadSessionId, settings);
      await recordRun({
        startedAt,
        completedAt: dateTimeNowAsValue(),
        outcome: TeamEmailsSyncRunOutcome.LOADED,
        welcomeBaselineAt: welcomeAfter,
        uploadSessionId,
        supporterCount,
        teamCounts,
        safeguard: trip?.safeguard ?? null,
        reason: trip?.reason ?? null,
        emailed: stepOutcome.emailed,
        removed: stepOutcome.removed
      });
      debugLog("runTeamEmailsMemberSync:", uploadSessionId, stepOutcome.emailed, "emailed", stepOutcome.removed, "removed", applyResult.failed, "failed", trip?.reason ?? "no safeguard tripped");
      const reported = [...messages, ...summaryMessages];
      return {loaded: true, trip, messages: reported.map(message => message.message), errors: reported.filter(message => message.status === "error").map(message => message.message)};
    }
  }
}
