import { Request, Response } from "express";
import debug from "debug";
import { createErrorDebugLog } from "../../shared/error-debug-log";
import { isString } from "es-toolkit/compat";
import { envConfig } from "../../env-config/env-config";
import { memberEmailSend, MemberEmailSendDocument, MemberEmailSendRecord } from "../models/member-email-send";
import { ApiAction } from "../../../../projects/ngx-ramblers/src/app/models/api-response.model";
import * as transforms from "./transforms";

const debugLog: debug.Debugger = debug(envConfig.logNamespace("database:member-email-send"));
debugLog.enabled = false;
const errorDebugLog = createErrorDebugLog("database:member-email-send");

export async function list(req: Request, res: Response): Promise<void> {
  try {
    const notificationConfigId = isString(req.query?.notificationConfigId) ? req.query.notificationConfigId : null;
    const criteria = notificationConfigId ? { notificationConfigId } : {};
    const docs = await memberEmailSend.find(criteria).sort({ sentAt: -1 }).exec();
    res.status(200).json({
      action: ApiAction.QUERY,
      response: docs.map(doc => transforms.toObjectWithId(doc))
    });
  } catch (error) {
    errorDebugLog("list error:", error);
    res.status(500).json({ message: "member-email-send list failed", error: transforms.parseError(error) });
  }
}

export async function saveMemberEmailSends(input: MemberEmailSendRecord): Promise<void> {
  const documents: MemberEmailSendDocument[] = input.entries.map(entry => ({
    memberId: entry.memberId,
    email: entry.email || undefined,
    fullName: entry.fullName || undefined,
    membershipNumber: entry.membershipNumber || undefined,
    notificationConfigId: input.notificationConfigId || undefined,
    subject: input.subject || undefined,
    jobId: input.jobId,
    sentAt: entry.sentAt,
    sentBy: input.sentBy || undefined
  }));
  if (documents.length > 0) {
    await memberEmailSend.bulkWrite(documents.map(document => ({
      updateOne: {filter: {jobId: document.jobId, memberId: document.memberId}, update: {$set: document}, upsert: true}
    })), { ordered: false });
  }
}

export async function recordMemberEmailSends(input: MemberEmailSendRecord): Promise<void> {
  try {
    await saveMemberEmailSends(input);
  } catch (error) {
    errorDebugLog("recordMemberEmailSends failed for job", input.jobId, error);
  }
}

export async function releaseMemberEmailSends(jobId: string, memberIds: string[]): Promise<void> {
  if (memberIds.length > 0) {
    await memberEmailSend.deleteMany({jobId, memberId: {$in: memberIds}}).exec();
  }
}
