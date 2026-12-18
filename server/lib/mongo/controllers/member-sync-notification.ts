import debug from "debug";
import { Request, Response } from "express";
import { chunk, uniq } from "es-toolkit/compat";
import { envConfig } from "../../env-config/env-config";
import { pluraliseWithCount } from "../../shared/string-utils";
import { memberSyncNotification } from "../models/member-sync-notification";
import { member } from "../models/member";
import { mailListAudit } from "../models/mail-list-audit";
import * as crudController from "./crud-controller";
import { parseError, toObjectWithId } from "./transforms";
import { ApiAction } from "../../../../projects/ngx-ramblers/src/app/models/api-response.model";
import { AuditStatus } from "../../../../projects/ngx-ramblers/src/app/models/audit.model";
import { Member } from "../../../../projects/ngx-ramblers/src/app/models/member.model";
import {
  MemberSyncNotification,
  MemberSyncNotificationCandidate,
  MemberSyncNotificationReconcileRequest,
  MemberSyncNotificationReconcileResult,
  MemberSyncNotificationResolution,
  MemberSyncNotificationSendResult,
  MemberSyncNotificationStatus,
  ReconcileOutcome
} from "../../../../projects/ngx-ramblers/src/app/models/member-sync-notification.model";
import { previewMemberSyncNotificationEmail, sendMemberSyncNotificationEmail } from "../../brevo/transactional-mail/send-member-sync-notification-email";
import { dateTimeNowAsValue } from "../../shared/dates";
import { assertSendAllowed, SendRefusedError } from "../../brevo/send-permission";
import { SendPurpose } from "../../../../projects/ngx-ramblers/src/app/models/mail.model";

const debugLog = debug(envConfig.logNamespace("member-sync-notification"));
debugLog.enabled = false;

const RECONCILE_BATCH_SIZE = 500;

const controller = crudController.create<MemberSyncNotification>(memberSyncNotification);
export const all = controller.all;
export const findByConditions = controller.findByConditions;
export const update = controller.update;
export const deleteOne = controller.deleteOne;

function actingUser(req: Request): string {
  return (req as any).user?.memberId ?? "system";
}

function normalisedValue(value: string | null | undefined): string | null {
  return value === undefined || value === null || value === "" ? null : value;
}

function sameHeadOfficeValue(left: string | null | undefined, right: string | null | undefined): boolean {
  return normalisedValue(left) === normalisedValue(right);
}

function reconcileKey(memberId: string, fieldName: string): string {
  return `${memberId}:${fieldName}`;
}

function insertOperation(candidate: MemberSyncNotificationCandidate, syncRunAt: number): any {
  return {
    insertOne: {
      document: {
        memberId: candidate.memberId,
        fieldName: candidate.fieldName,
        localValue: candidate.localValue,
        headOfficeValue: candidate.headOfficeValue,
        resolution: candidate.resolution,
        status: MemberSyncNotificationStatus.PENDING,
        firstSeenAt: syncRunAt,
        lastSeenInSyncRunAt: syncRunAt
      }
    }
  };
}

function updateOperation(id: unknown, changes: Partial<MemberSyncNotification>): any {
  return {updateOne: {filter: {_id: id}, update: {$set: changes}}};
}

export function plannedReconcile(candidate: MemberSyncNotificationCandidate, activeRow: any, syncRunAt: number): {outcome: ReconcileOutcome; operations: any[]} {
  const headOfficeMatches = sameHeadOfficeValue(activeRow?.headOfficeValue, candidate.headOfficeValue);
  if (!activeRow) {
    return {outcome: ReconcileOutcome.INSERTED, operations: [insertOperation(candidate, syncRunAt)]};
  } else if (activeRow.status === MemberSyncNotificationStatus.SENT && !headOfficeMatches) {
    return {
      outcome: ReconcileOutcome.SUPERSEDED_AND_INSERTED,
      operations: [updateOperation(activeRow._id, {status: MemberSyncNotificationStatus.SUPERSEDED}), insertOperation(candidate, syncRunAt)]
    };
  } else if (activeRow.status === MemberSyncNotificationStatus.PENDING && !headOfficeMatches) {
    return {
      outcome: ReconcileOutcome.UPDATED,
      operations: [updateOperation(activeRow._id, {
        localValue: candidate.localValue,
        headOfficeValue: candidate.headOfficeValue,
        resolution: candidate.resolution,
        lastSeenInSyncRunAt: syncRunAt
      })]
    };
  } else {
    return {outcome: ReconcileOutcome.UPDATED, operations: [updateOperation(activeRow._id, {lastSeenInSyncRunAt: syncRunAt})]};
  }
}

async function activeRowsByKey(candidates: MemberSyncNotificationCandidate[]): Promise<Map<string, any>> {
  const rows = candidates.length > 0 ? await memberSyncNotification.find({
    memberId: {$in: uniq(candidates.map(candidate => candidate.memberId))},
    status: {$in: [MemberSyncNotificationStatus.PENDING, MemberSyncNotificationStatus.SENT]}
  }).sort({_id: -1}).lean().exec() : [];
  return new Map(rows.map(row => [reconcileKey(row.memberId, row.fieldName), row]));
}

export async function reconcileMemberSyncNotifications(request: MemberSyncNotificationReconcileRequest): Promise<MemberSyncNotificationReconcileResult> {
  const syncRunAt = request?.syncRunAt || dateTimeNowAsValue();
  const candidates: MemberSyncNotificationCandidate[] = request?.candidates || [];
  const processedMemberIds: string[] = request?.processedMemberIds || [];
  const activeRows = await activeRowsByKey(candidates);
  const planned = candidates.map(candidate => plannedReconcile(candidate, activeRows.get(reconcileKey(candidate.memberId, candidate.fieldName)), syncRunAt));
  await chunk(planned.flatMap(item => item.operations), RECONCILE_BATCH_SIZE).reduce(async (previous: Promise<void>, batch: any[]) => {
    await previous;
    await memberSyncNotification.bulkWrite(batch);
  }, Promise.resolve());
  const staleResolved = processedMemberIds.length > 0
    ? (await memberSyncNotification.updateMany({
      memberId: {$in: processedMemberIds},
      status: MemberSyncNotificationStatus.PENDING,
      lastSeenInSyncRunAt: {$ne: syncRunAt}
    }, {$set: {status: MemberSyncNotificationStatus.SUPERSEDED}})).modifiedCount
    : 0;
  const outcomes = planned.map(item => item.outcome);
  const superseded = outcomes.filter(outcome => outcome === ReconcileOutcome.SUPERSEDED_AND_INSERTED).length;
  const result: MemberSyncNotificationReconcileResult = {
    inserted: outcomes.filter(outcome => outcome === ReconcileOutcome.INSERTED).length + superseded,
    updated: outcomes.filter(outcome => outcome === ReconcileOutcome.UPDATED).length,
    superseded: superseded + staleResolved
  };
  debugLog("reconcile:result", result);
  return result;
}

export async function reconcile(req: Request, res: Response): Promise<void> {
  try {
    const result = await reconcileMemberSyncNotifications(req.body);
    res.status(200).json({action: ApiAction.UPDATE, response: result});
  } catch (error) {
    debugLog("reconcile:error", error);
    res.status(500).json({message: "Member sync notification reconcile failed", error: parseError(error)});
  }
}

function statusesToSend(resend: boolean): MemberSyncNotificationStatus[] {
  return resend
    ? [MemberSyncNotificationStatus.PENDING, MemberSyncNotificationStatus.SENT]
    : [MemberSyncNotificationStatus.PENDING];
}

async function notificationRowsFor(memberId: string, resend: boolean) {
  return memberSyncNotification.find({memberId, status: {$in: statusesToSend(resend)}});
}

async function memberRecordFor(memberId: string): Promise<Member | null> {
  const memberDoc = await member.findById(memberId).lean();
  return memberDoc ? toObjectWithId(memberDoc) as unknown as Member : null;
}

async function sendForMember(memberId: string, sentBy: string, resend: boolean): Promise<"sent" | "skipped-no-email" | "failed" | "none"> {
  const rows = await notificationRowsFor(memberId, resend);
  if (rows.length === 0) {
    return "none";
  }
  const memberRecord = await memberRecordFor(memberId);
  if (!memberRecord?.email) {
    return "skipped-no-email";
  }
  const notifications: MemberSyncNotification[] = rows.map(row => toObjectWithId(row));
  const sent = await sendMemberSyncNotificationEmail(memberRecord, notifications);
  if (!sent) {
    return "failed";
  }
  const sentAt = dateTimeNowAsValue();
  await memberSyncNotification.updateMany(
    {_id: {$in: rows.map(row => row._id)}},
    {status: MemberSyncNotificationStatus.SENT, sentAt, sentBy}
  );
  const appliedCount = notifications.filter(notification => notification.resolution === MemberSyncNotificationResolution.APPLIED_FROM_HEAD_OFFICE).length;
  const keptCount = notifications.filter(notification => notification.resolution === MemberSyncNotificationResolution.KEPT_LOCAL_DIVERGENCE).length;
  await mailListAudit.create({
    memberId,
    listId: 0,
    createdBy: sentBy,
    listType: "member-sync-notification",
    timestamp: sentAt,
    status: AuditStatus.info,
    audit: `Member sync notification sent to ${memberRecord.email} for ${pluraliseWithCount(notifications.length, "field")} (${appliedCount} applied from Head Office, ${keptCount} kept): ${notifications.map(notification => notification.fieldName).join(", ")}`
  });
  return "sent";
}

export async function send(req: Request, res: Response): Promise<void> {
  const memberIds: string[] = req.body?.memberIds || [];
  const resend = !!req.body?.resend;
  const sentBy = actingUser(req);
  try {
    await assertSendAllowed(SendPurpose.MEMBER_SYNC_NOTIFICATION, {recipientCount: memberIds.length, requestedBy: sentBy});
    const outcomes = await Promise.all(memberIds.map(memberId => sendForMember(memberId, sentBy, resend)));
    const result: MemberSyncNotificationSendResult = {
      sent: outcomes.filter(outcome => outcome === "sent").length,
      skippedNoEmail: outcomes.filter(outcome => outcome === "skipped-no-email").length,
      failed: outcomes.filter(outcome => outcome === "failed").length
    };
    debugLog("send:result", result);
    res.status(200).json({action: ApiAction.UPDATE, response: result});
  } catch (error) {
    debugLog("send:error", error);
    if (error instanceof SendRefusedError) {
      res.status(409).json({message: error.message, error: parseError(error)});
    } else {
      res.status(500).json({message: "Member sync notification send failed", error: parseError(error)});
    }
  }
}

export async function preview(req: Request, res: Response): Promise<void> {
  const memberId = req.params.memberId;
  const resend = req.query.resend === "true";
  try {
    const rows = await notificationRowsFor(memberId, resend);
    const memberRecord = await memberRecordFor(memberId);
    const notifications: MemberSyncNotification[] = rows.map(row => toObjectWithId(row));
    const response = await previewMemberSyncNotificationEmail(memberRecord, notifications);
    res.status(200).json({action: ApiAction.QUERY, response});
  } catch (error) {
    debugLog("preview:error", error);
    res.status(500).json({message: "Member sync notification preview failed", error: parseError(error)});
  }
}
