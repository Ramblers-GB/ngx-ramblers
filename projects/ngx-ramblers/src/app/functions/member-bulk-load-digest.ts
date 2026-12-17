import { startCase, isString, uniq } from "es-toolkit/compat";
import {
  Member,
  MemberAction,
  MemberAuditFieldChange,
  MemberAuditFieldChangeDetail,
  MemberBulkLoadAudit,
  MemberBulkLoadDigest,
  MemberBulkLoadDigestEmailSends,
  MemberBulkLoadDigestMember,
  MemberBulkLoadExpiryConfigIds,
  NO_CHANGES_OR_DIFFERENCES,
  MemberUpdateAudit,
  UNAPPLIED_FIELD_RESOLUTIONS
} from "../models/member.model";
import { EmailTemplateName, NotificationConfig, WorkflowAction } from "../models/mail.model";
import { memberForUpdateAudit, memberUpdateAuditRows } from "./member-bulk-load-rows";
import { memberFullName } from "./member-names";
import { escapeHtml } from "./strings";
import { notificationConfigChain } from "./notification-config-chain";
import { AUDIT_FIELDS } from "../models/ramblers-insight-hub.model";
import { isRamblersTeamEmailsBulkLoadSource, MemberBulkLoadSource } from "../models/salesforce.model";

const BLANK_VALUE = "(blank)";

export function changedFieldNames(fieldChanges: MemberAuditFieldChange[]): string[] {
  return (fieldChanges ?? []).map(change => startCase(change.fieldName));
}

export function summariseFieldChanges(fieldChanges: MemberAuditFieldChange[]): string {
  if (!fieldChanges?.length) {
    return NO_CHANGES_OR_DIFFERENCES;
  } else {
    const fields = changedFieldNames(fieldChanges);
    return `${fields.length === 1 ? "1 field" : `${fields.length} fields`}: ${fields.join(", ")}`;
  }
}

const FIELDS_WORKED_OUT_BY_LOAD = ["mailSubscriptions", "teamEmailsIgnoredReason", ...AUDIT_FIELDS.filter(field => !!field.memberDerivedValue).map(field => field.fieldName)];

export function memberBulkLoadValueLabel(source: string | null | undefined): string {
  if (isRamblersTeamEmailsBulkLoadSource(source)) {
    return "Team Emails";
  } else if (source === MemberBulkLoadSource.INSIGHT_HUB_XLSX) {
    return "Insight Hub";
  } else {
    return "load";
  }
}

export function fieldChangeDetails(fieldChanges: MemberAuditFieldChange[], source: string | null = null): MemberAuditFieldChangeDetail[] {
  const shown = (value: string) => value?.trim() ? value : BLANK_VALUE;
  return (fieldChanges ?? []).map(change => {
    const workedOut = FIELDS_WORKED_OUT_BY_LOAD.includes(change.fieldName);
    return {
      fieldLabel: startCase(change.fieldName),
      siteLabel: workedOut ? "was" : "site",
      siteValue: shown(change.from),
      incomingLabel: workedOut ? "now" : memberBulkLoadValueLabel(source),
      incomingValue: shown(change.to),
      resolution: change.resolution
    };
  });
}

export function memberUpdateAuditHasChanges(audit: MemberUpdateAudit): boolean {
  return (audit?.fieldChanges?.length ?? 0) > 0 || !!audit?.auditErrorMessage;
}

export function appliedFieldChanges(fieldChanges: MemberAuditFieldChange[]): MemberAuditFieldChange[] {
  return (fieldChanges ?? []).filter(change => !UNAPPLIED_FIELD_RESOLUTIONS.includes(change.resolution));
}

export function memberBulkLoadDigestErrorText(audit: MemberUpdateAudit): string | null {
  const errorMessage = audit?.auditErrorMessage as {error?: string; message?: string} | string | null;
  if (!errorMessage) {
    return null;
  } else if (isString(errorMessage)) {
    return errorMessage;
  } else {
    const detail = errorMessage.error || errorMessage.message;
    return isString(detail) ? detail.replace(/^ValidationError:\s*/i, "") : null;
  }
}

export function memberBulkLoadDigestStatus(member: Member, now?: number): string {
  if (!member) {
    return "";
  } else if (member.teamEmailsIgnoredReason) {
    return `Ignored: ${member.teamEmailsIgnoredReason}`;
  } else if (member.groupMember === false) {
    return "Not a group member";
  } else if (now && member.membershipExpiryDate && member.membershipExpiryDate < now) {
    return "Membership expired";
  } else {
    return "Active";
  }
}

function digestMember(audit: MemberUpdateAudit, members: Member[], now?: number): MemberBulkLoadDigestMember {
  const member = memberForUpdateAudit(audit, members);
  return {
    name: memberFullName(member, "Unknown member"),
    membershipNumber: member?.membershipNumber || "",
    errorText: memberBulkLoadDigestErrorText(audit),
    status: memberBulkLoadDigestStatus(member, now)
  };
}

function updatedDigestMember(audit: MemberUpdateAudit, members: Member[], now?: number): MemberBulkLoadDigestMember {
  return {...digestMember(audit, members, now), changedFields: changedFieldNames(appliedFieldChanges(audit.fieldChanges)).join(", ")};
}

export function memberBulkLoadDigest(
  session: MemberBulkLoadAudit,
  audits: MemberUpdateAudit[],
  members: Member[],
  uploadedByName: string,
  emailSends: MemberBulkLoadDigestEmailSends = {emailsSent: [], removed: []},
  now?: number
): MemberBulkLoadDigest {
  const rows = memberUpdateAuditRows(audits, members);
  return {
    sessionId: session?.id || "",
    uploadedOn: session?.createdDate || 0,
    uploadedByName,
    dataFileName: session?.files?.data || "",
    created: rows.filter(row => row.memberAction === MemberAction.created).map(row => digestMember(row, members, now)),
    updated: rows.filter(row => row.memberAction === MemberAction.updated).map(row => updatedDigestMember(row, members, now)),
    errors: rows.filter(row => row.memberAction === MemberAction.error).map(row => digestMember(row, members, now)),
    skippedCount: session?.applySummary?.skipped ?? rows.filter(row => row.memberAction === MemberAction.skipped).length,
    totalAudits: session?.applySummary?.total ?? rows.length,
    problems: (session?.auditLog || []).filter(entry => entry.status === "error").map(entry => entry.message),
    emailsSent: emailSends.emailsSent,
    removed: emailSends.removed
  };
}

export function expiryNotificationConfigIds(configs: NotificationConfig[]): MemberBulkLoadExpiryConfigIds {
  const removesMember = (config: NotificationConfig) => (config.postSendActions || [])
    .some(action => action === WorkflowAction.BULK_DELETE_GROUP_MEMBER || action === WorkflowAction.DISABLE_GROUP_MEMBER);
  const expiryConfigs = configs.filter(config => removesMember(config) || config.templateName === EmailTemplateName.MEMBERSHIP_EXPIRY);
  const expiryIds = expiryConfigs.map(config => config.id);
  const linkedWarningIds = expiryConfigs.map(config => config.nextNotificationConfigId).filter(id => !!id);
  const warningIds = configs
    .filter(config => !expiryIds.includes(config.id))
    .filter(config => config.templateName === EmailTemplateName.MEMBERSHIP_EXPIRY_WARNING || linkedWarningIds.includes(config.id))
    .map(config => config.id);
  return {warningIds, expiryIds};
}

export function memberLoadEmailConfigIds(configs: NotificationConfig[], scheduledConfigIds: string[]): string[] {
  const {warningIds, expiryIds} = expiryNotificationConfigIds(configs);
  const scheduled = scheduledConfigIds
    .map(configId => configs.find(config => config.id === configId))
    .filter(config => !!config)
    .flatMap(config => notificationConfigChain(config, configs))
    .map(config => config.id);
  return uniq([...scheduled, ...warningIds, ...expiryIds]);
}

function emailedCount(digest: MemberBulkLoadDigest): number {
  return digest.emailsSent.reduce((total, group) => total + group.members.length, 0);
}

export function memberBulkLoadDigestHasChanges(digest: MemberBulkLoadDigest): boolean {
  return digest.problems.length + digest.created.length + digest.updated.length + digest.errors.length + digest.removed.length + emailedCount(digest) > 0;
}

export function memberBulkLoadDigestCountsLabel(digest: MemberBulkLoadDigest): string {
  return [
    `${digest.created.length} created`,
    `${digest.updated.length} updated`,
    `${digest.skippedCount} skipped`,
    `${digest.errors.length} failed`,
    `${emailedCount(digest)} emailed`,
    `${digest.removed.length} removed`
  ].join(", ");
}

function memberListHtml(title: string, members: MemberBulkLoadDigestMember[]): string {
  if (members.length === 0) {
    return "";
  } else {
    const rows = members.map(member => {
      const name = escapeHtml(member.name);
      const number = member.membershipNumber ? ` (${escapeHtml(member.membershipNumber)})` : "";
      const status = member.status ? ` <span style="color:#6c757d;">· ${escapeHtml(member.status)}</span>` : "";
      const detail = member.errorText || member.changedFields;
      const extra = detail ? `<br><span style="color:#6c757d;font-size:90%;">${escapeHtml(detail)}</span>` : "";
      return `<li>${name}${number}${status}${extra}</li>`;
    }).join("");
    return `<h3 style="margin:16px 0 8px;">${escapeHtml(title)}</h3><ul>${rows}</ul>`;
  }
}

function problemsHtml(problems: string[]): string {
  return problems.length === 0
    ? ""
    : `<h3 style="margin:16px 0 8px;color:#b02a37;">Needs attention</h3><ul>${problems.map(problem => `<li>${escapeHtml(problem)}</li>`).join("")}</ul>`;
}

export function memberBulkLoadDigestHtml(digest: MemberBulkLoadDigest, uploadedOnLabel: string, historyUrl: string): string {
  const fileLine = digest.dataFileName ? ` from ${escapeHtml(digest.dataFileName)}` : "";
  const byLine = digest.uploadedByName ? ` by ${escapeHtml(digest.uploadedByName)}` : "";
  return `
    <p>Here is a summary of the member bulk load on ${escapeHtml(uploadedOnLabel)}${byLine}${fileLine}.</p>
    ${problemsHtml(digest.problems)}
    <p><strong>${escapeHtml(memberBulkLoadDigestCountsLabel(digest))}</strong> (${digest.totalAudits} member actions in total).</p>
    ${memberListHtml("New members", digest.created)}
    ${memberListHtml("Updated members", digest.updated)}
    ${digest.emailsSent.map(group => memberListHtml(`Sent "${group.subject}"`, group.members)).join("")}
    ${memberListHtml("Removed from the site", digest.removed)}
    ${memberListHtml("Failed to save", digest.errors)}
    <p style="margin:18px 0;">
      <a href="${escapeHtml(historyUrl)}" style="display:inline-block;padding:10px 18px;background-color:#ec6a09;color:#ffffff;text-decoration:none;border-radius:4px;">Open upload history</a>
    </p>`;
}
