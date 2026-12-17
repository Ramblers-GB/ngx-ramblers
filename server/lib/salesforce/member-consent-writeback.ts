import debug from "debug";
import { friendlyDuration } from "../../../projects/ngx-ramblers/src/app/functions/durations";
import { isString } from "es-toolkit/compat";
import { Member } from "../../../projects/ngx-ramblers/src/app/models/member.model";
import { MailListAuditListType, MailListAuditSource, MailSubscription } from "../../../projects/ngx-ramblers/src/app/models/mail.model";
import { AuditStatus } from "../../../projects/ngx-ramblers/src/app/models/audit.model";
import { envConfig } from "../env-config/env-config";
import { mailListAudit } from "../mongo/models/mail-list-audit";
import { dateTimeNowAsValue } from "../shared/dates";
import { notifySalesforceFullyOptedOut } from "./salesforce-consent";

const debugLog = debug(envConfig.logNamespace("salesforce:member-consent-writeback"));
debugLog.enabled = true;

const FULL_OPT_OUT_REASON = "all-list-subscriptions-removed";

export interface EmailBlockConsentWritebackMember {
  id?: string;
  _id?: { toString(): string } | string;
  email?: string;
  salesforceMemberRef?: string;
  membershipNumber?: string;
}

function activeSubscribedCount(subscriptions: MailSubscription[] | undefined): number {
  return (subscriptions ?? []).filter(subscription => subscription.subscribed).length;
}

export function becameFullyUnsubscribed(prior: MailSubscription[] | undefined, next: MailSubscription[] | undefined): boolean {
  return activeSubscribedCount(prior) > 0 && activeSubscribedCount(next) === 0;
}

export function membersToReportAsFullyOptedOut(savedMembers: Member[], priorSubscriptionsById: Map<string, MailSubscription[]>): Member[] {
  return savedMembers.filter(member =>
    !!member.salesforceMemberRef && !!member.email && !member.teamEmailsIgnoredReason && becameFullyUnsubscribed(priorSubscriptionsById.get(member.id ?? ""), member.mail?.subscriptions));
}

export async function writeBackFullOptOuts(savedMembers: Member[], priorSubscriptionsById: Map<string, MailSubscription[]>, createdBy: string): Promise<void> {
  await Promise.all(membersToReportAsFullyOptedOut(savedMembers, priorSubscriptionsById).map(member => writeBackOne(member, createdBy)));
}

export async function writeBackOptOutsForRemovedMembers(removedMembers: Member[], createdBy: string): Promise<void> {
  const optOuts = removedMembers.filter(member => !!member.salesforceMemberRef && !!member.email && activeSubscribedCount(member.mail?.subscriptions) > 0);
  await Promise.all(optOuts.map(member => writeBackOne(member, createdBy)));
}

export async function writeBackConsentForEmailBlock(
  memberDoc: EmailBlockConsentWritebackMember,
  reasonCode: string,
  createdBy: string = MailListAuditSource.BREVO_EVENTS_WEBHOOK
): Promise<void> {
  const memberRef = memberDoc.salesforceMemberRef;
  const email = memberDoc.email;
  if (!memberRef || !email) {
    debugLog("writeBackConsentForEmailBlock:skip-missing-scope", memberDoc.membershipNumber, !!memberRef, !!email);
  } else {
    try {
      const outcome = await notifySalesforceFullyOptedOut({
        memberRef,
        email,
        membershipNumber: memberDoc.membershipNumber,
        reason: reasonCode || "email-block"
      });
      if (!outcome.attempted) {
        debugLog("writeBackConsentForEmailBlock:not-attempted", memberDoc.membershipNumber, outcome.skippedReason);
      } else {
        const memberId = memberDoc.id || (isString(memberDoc._id) ? memberDoc._id : memberDoc._id?.toString());
        const auditMessage = outcome.success
          ? `Salesforce consent writeback succeeded after email block (${friendlyDuration(outcome.latencyMs)}, reason ${reasonCode})`
          : `Salesforce consent writeback failed after email block: ${outcome.errorCode || "UNKNOWN"} - ${outcome.errorMessage || "no detail"} (HTTP ${outcome.status || "n/a"}, ${friendlyDuration(outcome.latencyMs)})`;
        await mailListAudit.create({
          memberId,
          listId: 0,
          timestamp: dateTimeNowAsValue(),
          createdBy,
          listType: MailListAuditListType.BREVO_BLOCKED,
          status: outcome.success ? AuditStatus.info : AuditStatus.error,
          audit: auditMessage
        });
      }
    } catch (error: any) {
      debugLog("writeBackConsentForEmailBlock:failed", memberDoc.membershipNumber, error?.message || error);
    }
  }
}

async function writeBackOne(member: Member, createdBy: string): Promise<void> {
  try {
    const outcome = await notifySalesforceFullyOptedOut({memberRef: member.salesforceMemberRef, email: member.email, reason: FULL_OPT_OUT_REASON});
    if (!outcome.attempted) {
      return;
    }
    debugLog("writeBackOne:outcome", member.membershipNumber, outcome.success ? "success" : "failed", `HTTP ${outcome.status ?? "n/a"}`, friendlyDuration(outcome.latencyMs), outcome.errorCode ?? "", outcome.errorMessage ?? "");
    const auditMessage = outcome.success
      ? `Email marketing consent withdrawal sent to Ramblers Head Office after all mailing list subscriptions were removed (${friendlyDuration(outcome.latencyMs)}).`
      : `Email marketing consent withdrawal could not be sent to Ramblers Head Office after all mailing list subscriptions were removed (${friendlyDuration(outcome.latencyMs)})${outcome.errorMessage ? `: ${outcome.errorMessage}` : ""}.`;
    await mailListAudit.create({
      memberId: member.id,
      listId: 0,
      timestamp: dateTimeNowAsValue(),
      createdBy,
      listType: MailListAuditListType.USER_INITIATED,
      status: outcome.success ? AuditStatus.info : AuditStatus.warning,
      audit: auditMessage
    });
  } catch (error: any) {
    debugLog("writeBackOne:failed", member.membershipNumber, error?.message ?? error);
  }
}
