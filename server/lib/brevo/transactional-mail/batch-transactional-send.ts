import { explicitRecipientBlockError, memberRecordsForBatch, resolveBatchRecipientAudiences } from "./batch-recipient-audiences";
import { batchSendJobs, publishBatchProgress } from "./batch-send-progress";
import { Request, Response } from "express";
import debug from "debug";
import { chunk, isArray, isString, uniq, uniqBy } from "es-toolkit/compat";
import { envConfig } from "../../env-config/env-config";
import { dateTimeFromMillis, dateTimeNow } from "../../shared/dates";
import { UIDateFormat } from "../../../../projects/ngx-ramblers/src/app/models/date-format.model";
import { handleError, successfulResponse } from "../common/messages";
import { sendTransactionalEmailRequest } from "./send-transactional-mail";
import { assertSendAllowed, SendRefusedError } from "../send-permission";
import {
  BLOCKED_CONTACT_REASON_LABELS,
  EmailAddress,
  MemberMergeField,
  MergeFieldParamsGroup,
  NotificationConfig,
  SendSmtpEmailParams,
  SendSmtpEmailRequest,
  SystemMergeField
} from "../../../../projects/ngx-ramblers/src/app/models/mail.model";
import {
  BatchSendProgress,
  BatchSendProgressEntry,
  BatchSendStatus,
  BatchSendEntryStatus,
  BatchSendStartResponse,
  BATCH_SEND_JOB_LOST_MESSAGE,
  BatchTransactionalSendRequest,
  AddresseeType,
  ComposerExternalRecipient,
  UNBRANDED_RECIPIENT_LIST_ERROR,
  ResolvedSenderAddresses
} from "../../../../projects/ngx-ramblers/src/app/models/email-composer.model";
import { MEMBER_SEND_BLOCK_REASON_DESCRIPTIONS, MemberSendBlockReason, RecipientMode } from "../../../../projects/ngx-ramblers/src/app/models/email-composer.model";
import { emailComposerAllowed, memberSendBlockReason } from "../../../../projects/ngx-ramblers/src/app/functions/member-send-eligibility";
import { BrandingMode, PostSendActionsResult, SendPurpose, WorkflowAction } from "../../../../projects/ngx-ramblers/src/app/models/mail.model";
import { recordMemberEmailSends, releaseMemberEmailSends, saveMemberEmailSends } from "../../mongo/controllers/member-email-send";
import { Member, MemberCookie, MemberEmailBlock } from "../../../../projects/ngx-ramblers/src/app/models/member.model";
import { applyPostSendActionsToMembers } from "../../mongo/controllers/member-bulk-delete";
import { CommitteeConfig, CommitteeMember, committeeRoleMatchingEmail, roleEmailAddresses } from "../../../../projects/ngx-ramblers/src/app/models/committee.model";
import { outboundEmailForMember } from "../../../../projects/ngx-ramblers/src/app/functions/committee-members";
import { committeeSenderNameFor, committeeSendingRoles, emailAddressesForRoles, emailAddressForRole } from "../../../../projects/ngx-ramblers/src/app/functions/committee-senders";
import { batchSendRecipientSplit, composerContentHasPersonalisation, composerRecipientKeepsOwnAddress, composerRecipientIsExpandableSet } from "../../../../projects/ngx-ramblers/src/app/functions/email-composer";
import { joinNotificationSubject } from "../../../../projects/ngx-ramblers/src/app/functions/notification-subject";
import { resolveAccentColor } from "../../../../projects/ngx-ramblers/src/app/models/email-accent-palette.model";
import { BannerConfig } from "../../../../projects/ngx-ramblers/src/app/models/banner-configuration.model";
import { bannerImageSource } from "./send-member-bulk-load-digest-email";
import { ADMIN_SET_PASSWORD_PATH, SystemConfig } from "../../../../projects/ngx-ramblers/src/app/models/system.model";
import { ConfigKey } from "../../../../projects/ngx-ramblers/src/app/models/config.model";
import * as transforms from "../../mongo/controllers/transforms";
import { volunteerAssignment } from "../../mongo/models/volunteer-assignment";
import { volunteerParish } from "../../mongo/models/volunteer-parish";
import {
  VolunteerAssignment,
  VolunteerAssignmentStatus,
  VolunteerParish,
  VolunteerSupporterIdentity
} from "../../../../projects/ngx-ramblers/src/app/models/volunteer-management.model";
import { volunteerMergeFieldsFor } from "../../../../projects/ngx-ramblers/src/app/functions/volunteer-management";

function formatVolunteerDate(value: number): string {
  return dateTimeFromMillis(value).toFormat(UIDateFormat.DISPLAY_DATE);
}
import * as config from "../../mongo/controllers/config";
import { notificationConfig as notificationConfigModel } from "../../mongo/models/notification-config";
import { banner } from "../../mongo/models/banner";
import { member as memberModel } from "../../mongo/models/member";
import { recordSendUsage } from "../../mongo/controllers/external-recipient";
import { randomUUID } from "crypto";
import { ramblersAccountMergeFields } from "../../../../projects/ngx-ramblers/src/app/models/ramblers-legal.model";
import { generatePasswordResetIdForMemberId } from "./send-forgot-password-email";
import { inboxMailboxConnection as inboxMailboxConnectionModel } from "../../mongo/models/inbox-mailbox-connection";
import { derivedAliasForRoleType, internalEmailsForConnection } from "../../inbox/inbox-aliases";
import { readableReplyRoleType, withStoredReplyHeaders } from "../../inbox/inbox-reply-role";
import {
  InboxAttachment,
  InboxMessage,
  InboxMessageDirection,
  InboxReaderProvider
} from "../../../../projects/ngx-ramblers/src/app/models/inbox.model";
import { insertSentCopy } from "../../inbox/gmail-inbox-reader";
import { recordOutboundMessage, recordOutboundReply } from "../../inbox/inbox-message-import";
import { compositionSenderEmail, inboxAttachmentsFromComposer } from "../../inbox/inbox-composition-sender";
import { inboxAttachmentsStoredForSentCopy } from "../../inbox/inbox-attachment-content";
import { normaliseEmail } from "../../../../projects/ngx-ramblers/src/app/functions/strings";
import { unbrandedRecipientListsAllowed } from "./unbranded-recipient-lists";
import { protectedEmailSendError } from "../../salesforce/salesforce-permissions";
import { batchSharesRecipientHeaders, sharedRecipientHeaders } from "./shared-recipient-headers";
import { createErrorDebugLog } from "../../shared/error-debug-log";
import { siteBaseUrl } from "../../config/site-base-url";
import { systemConfig } from "../../config/system-config";
import { eventPageMergeFields } from "../../../../projects/ngx-ramblers/src/app/functions/walks/event-areas";
import { memberFullName, MemberNameParts } from "../../../../projects/ngx-ramblers/src/app/functions/member-names";

interface AuthenticatedRequest extends Request {
  user?: { memberId?: string; userName?: string };
}

const messageType = "brevo:batch-transactional-send";
const debugLog: debug.Debugger = debug(envConfig.logNamespace(messageType));
debugLog.enabled = false;
const writebackErrorLog = createErrorDebugLog("inbox-writeback");

const SEND_DELAY_MS = 400;
const JOB_RETENTION_MS = 30 * 60 * 1000;
const MAX_RETAINED_JOBS = 100;
const jobs = batchSendJobs;
const cancelled: Set<string> = new Set();

function forgetJob(jobId: string): void {
  jobs.delete(jobId);
  cancelled.delete(jobId);
}

function pruneCompletedJobs(): void {
  const now = dateTimeNow().toMillis();
  const terminalJobs = [...jobs.entries()].filter(([, progress]) => progress.status !== BatchSendStatus.RUNNING);
  terminalJobs
    .filter(([, progress]) => now - (progress.completedAt ?? progress.startedAt) > JOB_RETENTION_MS)
    .forEach(([jobId]) => forgetJob(jobId));
  if (jobs.size > MAX_RETAINED_JOBS) {
    [...jobs.entries()]
      .filter(([, progress]) => progress.status !== BatchSendStatus.RUNNING)
      .sort((left, right) => (left[1].completedAt ?? left[1].startedAt) - (right[1].completedAt ?? right[1].startedAt))
      .slice(0, jobs.size - MAX_RETAINED_JOBS)
      .forEach(([jobId]) => forgetJob(jobId));
  }
}

function committeeMemberForRole(roles: CommitteeMember[], role: string): CommitteeMember | undefined {
  return roles?.find(item => item.type === role);
}

function describeBrevoError(error: any): string {
  if (!error) return "Unknown error";
  const statusCode = error?.statusCode ?? error?.response?.statusCode;
  const body = error?.body ?? error?.response?.body;
  if (statusCode || body) {
    const bodyText = isString(body) ? body : body?.message ?? (body ? JSON.stringify(body) : "");
    return [statusCode ? `Brevo ${statusCode}` : "Brevo", bodyText].filter(Boolean).join(": ").trim();
  }
  return error?.message ?? String(error);
}

function validateSenderRole(senderRole: string | undefined, committeeRoles: CommitteeMember[], context: string): string | null {
  const member = senderRole ? committeeMemberForRole(committeeRoles, senderRole) : undefined;
  const label = member?.description || senderRole;
  if (!senderRole) {
    return `${context} has no sender role configured`;
  } else if (!member) {
    return `Sender role "${label}" is not assigned to a committee member - assign someone to that role in Mail Settings`;
  } else if (!emailAddressForRole(committeeRoles, senderRole)?.email) {
    return `Sender role "${label}" has no email address - set one in Mail Settings before sending`;
  } else {
    return null;
  }
}

function addressLineFor(addresseeType: AddresseeType): string {
  if (addresseeType === AddresseeType.HI_ALL) return "Hi all,";
  if (addresseeType === AddresseeType.NONE) return "";
  return "Hi {{params.memberMergeFields.FNAME}},";
}

function memberMergeFields(member: Member, memberExpiry: string): SendSmtpEmailParams["memberMergeFields"] {
  return {
    [MemberMergeField.FULL_NAME]: memberFullName(member ?? null),
    [MemberMergeField.EMAIL]: member.email ?? "",
    [MemberMergeField.FNAME]: member.firstName ?? "",
    [MemberMergeField.LNAME]: member.lastName ?? "",
    [MemberMergeField.MEMBER_NUM]: member.membershipNumber ?? "",
    [MemberMergeField.USERNAME]: member.userName ?? "",
    [MemberMergeField.PW_RESET]: member.passwordResetId ?? "",
    [MemberMergeField.MEMBER_EXP]: memberExpiry
  };
}

function systemMergeFields(systemCfg: SystemConfig, groupHref: string, passwordResetLink: string = ""): SendSmtpEmailParams["systemMergeFields"] {
  return {
    [SystemMergeField.APP_SHORTNAME]: systemCfg?.group?.shortName ?? "",
    [SystemMergeField.APP_LONGNAME]: systemCfg?.group?.longName ?? "",
    [SystemMergeField.APP_URL]: groupHref,
    ...eventPageMergeFields(systemCfg?.group, groupHref),
    [SystemMergeField.PW_RESET_LINK]: passwordResetLink,
    [SystemMergeField.FACEBOOK_URL]: systemCfg?.externalSystems?.facebook?.groupUrl ?? "",
    [SystemMergeField.TWITTER_URL]: systemCfg?.externalSystems?.twitter?.groupUrl ?? "",
    [SystemMergeField.INSTAGRAM_URL]: systemCfg?.externalSystems?.instagram?.groupUrl ?? ""
  };
}

function passwordResetLinkFor(member: Member, groupHref: string): string {
  return member.passwordResetId ? `${groupHref}/${ADMIN_SET_PASSWORD_PATH}/${member.passwordResetId}` : "";
}

function buildSubject(notifConfig: NotificationConfig, suppliedSubject: string, params: SendSmtpEmailParams): string {
  const prefix = notifConfig.subject?.prefixParameter
    ? resolveParameter(notifConfig.subject.prefixParameter, params)
    : null;
  const suffix = notifConfig.subject?.suffixParameter
    ? resolveParameter(notifConfig.subject.suffixParameter, params)
    : null;
  return joinNotificationSubject([prefix, suppliedSubject, suffix]);
}

function resolveParameter(path: string, params: SendSmtpEmailParams): string {
  return path.split(".").reduce<any>((value, key) => value?.[key], params) as string;
}

function delay(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

type WorkItem =
  | { kind: "member"; memberRecord: Member; entry: BatchSendProgressEntry }
  | { kind: "external"; recipient: ComposerExternalRecipient; entry: BatchSendProgressEntry };

function blockSkipReason(emailBlock: MemberEmailBlock): string {
  const label = BLOCKED_CONTACT_REASON_LABELS[emailBlock.reasonCode] || "Blocked from email";
  return emailBlock.reasonMessage ? `${label} - "${emailBlock.reasonMessage}"` : label;
}

function keepPersonalAddress(notifConfig: NotificationConfig | null): boolean {
  return !!notifConfig?.preSendActions?.includes(WorkflowAction.GENERATE_GROUP_MEMBER_PASSWORD_RESET_ID);
}

function recipientEmailForMember(member: Member, committeeRoles: CommitteeMember[], notifConfig: NotificationConfig | null, useCommitteeRoleAddresses: boolean): string {
  return keepPersonalAddress(notifConfig) || !useCommitteeRoleAddresses ? (member.email ?? "") : outboundEmailForMember(member, committeeRoles);
}

function applyMemberSendEligibility(
  entry: BatchSendProgressEntry,
  memberRecord: Member | undefined,
  committeeRoles: CommitteeMember[],
  notifConfig: NotificationConfig | null,
  useCommitteeRoleAddresses: boolean,
  referenceListId: number | null,
  respectEmailBlocks: boolean,
  respectHeadOfficeConsent: boolean,
  progress: BatchSendProgress
): boolean {
  if (!memberRecord) {
    entry.status = BatchSendEntryStatus.Failed;
    entry.errorMessage = "Member not found";
    progress.failedCount += 1;
    return false;
  } else {
    const memberRecipientEmail = recipientEmailForMember(memberRecord, committeeRoles, notifConfig, useCommitteeRoleAddresses);
    if (!memberRecipientEmail) {
      entry.status = BatchSendEntryStatus.Skipped;
      entry.errorMessage = "No email address";
      entry.notEmailable = true;
      progress.skippedCount += 1;
      return false;
    } else {
      const suppressionReason = memberSkipReason(memberRecord, referenceListId, respectEmailBlocks, respectHeadOfficeConsent);
      if (suppressionReason) {
        entry.status = BatchSendEntryStatus.Skipped;
        entry.errorMessage = suppressionReason;
        if (memberRecord.emailBlock) {
          entry.notEmailable = true;
        }
        progress.skippedCount += 1;
        return false;
      } else {
        return true;
      }
    }
  }
}

function memberSkipReason(member: Member, referenceListId: number | null, respectEmailBlocks: boolean, respectHeadOfficeConsent: boolean): string | null {
  const reason = memberSendBlockReason(member, {respectEmailBlocks, respectDoNotEmail: true, respectHeadOfficeConsent, referenceListId});
  if (reason === MemberSendBlockReason.BLOCKED) {
    return blockSkipReason(member.emailBlock);
  } else {
    return reason ? MEMBER_SEND_BLOCK_REASON_DESCRIPTIONS[reason] : null;
  }
}

function externalRecipientName(recipient: ComposerExternalRecipient): { full: string; first: string; last: string } {
  const trimmed = recipient.name?.trim() ?? "";
  if (!trimmed) {
    const localPart = recipient.email.split("@")[0] ?? "";
    return { full: recipient.email, first: localPart, last: "" };
  }
  const parts = trimmed.split(/\s+/);
  const first = parts[0] ?? "";
  const last = parts.slice(1).join(" ");
  return { full: trimmed, first, last };
}

function resolveUnbrandedRole(request: BatchTransactionalSendRequest, committeeRoles: CommitteeMember[], currentMemberId: string | null, replyRoleType: string | null): CommitteeMember | undefined {
  return request.unbrandedSenderRoleType
    ? committeeSendingRoles(committeeRoles, currentMemberId, replyRoleType).find(role => role.type === request.unbrandedSenderRoleType)
    : committeeSendingRoles(committeeRoles, currentMemberId)[0];
}

function resolveUnbrandedSenderEmail(request: BatchTransactionalSendRequest, role: CommitteeMember): string {
  const requested = (request.unbrandedSenderEmail ?? "").trim().toLowerCase();
  const matched = requested ? roleEmailAddresses(role).find(address => address.toLowerCase() === requested) : undefined;
  return matched ?? role.email;
}

export function resolveSenderAddresses(request: BatchTransactionalSendRequest, committeeRoles: CommitteeMember[], notifConfig: NotificationConfig | null, currentMemberId: string | null, sendingMemberName = "", replyRoleType: string | null = null): ResolvedSenderAddresses | { error: string } {
  if (request.brandingMode === BrandingMode.UNBRANDED) {
    const role = resolveUnbrandedRole(request, committeeRoles, currentMemberId, replyRoleType);
    if (!role?.email) {
      return { error: "Cannot send unbranded email - you are not linked to a committee role with a valid email on this site. Unbranded sends must come from a verified committee role address." };
    } else {
      const fromAddress: EmailAddress = {name: committeeSenderNameFor(role, request.senderNameOverride, sendingMemberName), email: resolveUnbrandedSenderEmail(request, role)};
      return { sender: fromAddress, replyTo: fromAddress, bcc: [], senderRoleType: role.type ?? null };
    }
  } else {
    const senderRole = request.senderRoleOverride || notifConfig!.senderRole;
    const replyToRole = (request.replyToRoleOverride ?? notifConfig!.replyToRole)?.trim() || null;
    const bccRoles = isArray(request.bccRolesOverride)
      ? request.bccRolesOverride
      : (notifConfig!.bccRoles?.length > 0 ? notifConfig!.bccRoles : notifConfig!.ccRoles ?? []);
    const replyToAddress = replyToRole ? emailAddressForRole(committeeRoles, replyToRole) : null;
    const overrideEmail = (request.senderEmailOverride ?? "").trim();
    const overrideRole = overrideEmail ? committeeRoleMatchingEmail(committeeRoles, overrideEmail) : null;
    if (overrideEmail && !overrideRole?.email) {
      return { error: "Cannot send from a personal email address. Mail must go from a committee role address on this site." };
    } else {
      const sender = overrideRole?.email
        ? {email: overrideRole.email, name: committeeSenderNameFor(overrideRole, request.senderNameOverride, sendingMemberName)}
        : emailAddressForRole(committeeRoles, senderRole);
      if (!sender?.email) {
        return { error: "Cannot send email - no committee role address is available as the sender." };
      } else {
        return {
          sender,
          replyTo: replyToAddress?.email ? replyToAddress : null,
          bcc: emailAddressesForRoles(committeeRoles, bccRoles),
          senderRoleType: overrideRole?.type ?? senderRole ?? null
        };
      }
    }
  }
}

function externalMemberMergeFields(recipient: ComposerExternalRecipient): SendSmtpEmailParams["memberMergeFields"] {
  const names = externalRecipientName(recipient);
  return {
    [MemberMergeField.FULL_NAME]: names.full,
    [MemberMergeField.EMAIL]: recipient.email,
    [MemberMergeField.FNAME]: names.first,
    [MemberMergeField.LNAME]: names.last,
    [MemberMergeField.MEMBER_NUM]: "",
    [MemberMergeField.USERNAME]: "",
    [MemberMergeField.PW_RESET]: "",
    [MemberMergeField.MEMBER_EXP]: ""
  };
}

function contentHasMemberMergeFields(request: BatchTransactionalSendRequest): boolean {
  return composerContentHasPersonalisation(
    [request.subject, request.htmlBody, request.htmlBodyTop, request.htmlBodyBottom],
    request.addresseeType
  );
}

function contentHasVolunteerMergeFields(request: BatchTransactionalSendRequest): boolean {
  return [request.subject, request.htmlBody, request.htmlBodyTop, request.htmlBodyBottom]
    .filter(Boolean)
    .some(value => String(value).includes(MergeFieldParamsGroup.VOLUNTEER));
}

async function volunteerMergeFieldSource(request: BatchTransactionalSendRequest): Promise<{assignments: VolunteerAssignment[]; parishes: VolunteerParish[]; supporters: VolunteerSupporterIdentity[]} | null> {
  if (contentHasVolunteerMergeFields(request)) {
    try {
      const [assignmentDocuments, parishDocuments, memberDocuments] = await Promise.all([
        volunteerAssignment.find({status: VolunteerAssignmentStatus.ACTIVE}).exec(),
        volunteerParish.find({}).exec(),
        memberModel.find({}, {firstName: 1, lastName: 1, displayName: 1, email: 1}).exec()
      ]);
      return {
        assignments: assignmentDocuments.map(document => transforms.toObjectWithId(document)) as VolunteerAssignment[],
        parishes: parishDocuments.map(document => transforms.toObjectWithId(document)) as VolunteerParish[],
        supporters: memberDocuments.map(document => transforms.toObjectWithId(document)) as VolunteerSupporterIdentity[]
      };
    } catch (error) {
      return null;
    }
  } else {
    return null;
  }
}

async function recordedSenderEmail(request: BatchTransactionalSendRequest, sentAddress: string, mailboxAccountEmail: string | null, aliasEmail: string, currentMemberId: string | null): Promise<string> {
  if (!mailboxAccountEmail || normaliseEmail(sentAddress) !== normaliseEmail(mailboxAccountEmail)) {
    return sentAddress;
  } else {
    const owner = currentMemberId ? await memberModel.findById(currentMemberId).select("email").lean() as {email?: string} | null : null;
    const sentUnbranded = request.brandingMode === BrandingMode.UNBRANDED;
    return compositionSenderEmail({
      brandingMode: request.brandingMode,
      brandedSenderEmail: sentUnbranded ? request.senderEmailOverride : sentAddress,
      unbrandedSenderEmail: sentUnbranded ? sentAddress : request.unbrandedSenderEmail,
      ownerEmail: owner?.email,
      aliasEmail,
      mailboxAccountEmail
    });
  }
}

async function performInboxWriteback(request: BatchTransactionalSendRequest, emailRequest: SendSmtpEmailRequest, renderedHtmlContent: string, brevoMessageId: string | null, senderRoleType: string | null, currentMemberId: string | null, sentCopyAttachments: InboxAttachment[]): Promise<void> {
  const context = request.inboxReplyContext;
  const mailboxRoleType = senderRoleType || context?.senderRoleType || null;
  if (!mailboxRoleType) {
    writebackErrorLog("inbox writeback skipped: no sender role type on send", emailRequest.subject);
  } else {
    try {
      const alias = await derivedAliasForRoleType(mailboxRoleType);
      if (!alias) {
        writebackErrorLog("inbox writeback: no mailbox for role type", mailboxRoleType, emailRequest.subject);
      } else {
        const mailboxConnectionId = context?.mailboxConnectionId ?? alias.mailboxConnectionId ?? null;
        const mailboxConnectionDoc = mailboxConnectionId
          ? await inboxMailboxConnectionModel.findById(mailboxConnectionId).lean()
          : null;
        const outboundMessageId = brevoMessageId
          ? (brevoMessageId.startsWith("<") ? brevoMessageId : `<${brevoMessageId}>`)
          : `<${randomUUID()}@ngx-ramblers.org.uk>`;
        const sentAt = dateTimeNow().toMillis();
        const gmailInsert = {id: null as string | null};
        if (mailboxConnectionDoc?.oauthRefreshTokenEncrypted && mailboxConnectionDoc.provider === InboxReaderProvider.GMAIL_API) {
          try {
            const rfc822 = buildRfc822(emailRequest, renderedHtmlContent, outboundMessageId, context?.inReplyTo ?? "", context?.references ?? [], sentAt);
            gmailInsert.id = await insertSentCopy(mailboxConnectionDoc, rfc822);
          } catch (writeBackError) {
            writebackErrorLog("inbox writeback: insertSentCopy failed", (writeBackError as Error).message);
          }
        }
        const senderEmail = await recordedSenderEmail(request, emailRequest.sender?.email ?? "", mailboxConnectionDoc?.gmailAccountEmail ?? null, alias.roleEmail, currentMemberId);
        const outboundMessage: InboxMessage = {
          threadId: context?.threadId ?? "",
          mailboxConnectionId,
          direction: InboxMessageDirection.OUTBOUND,
          messageId: outboundMessageId,
          inReplyTo: context?.inReplyTo ?? null,
          references: context?.references ?? [],
          from: {name: emailRequest.sender?.name ?? null, email: senderEmail},
          to: (emailRequest.to ?? []).map(address => ({name: address.name ?? null, email: address.email})),
          cc: (emailRequest.cc ?? []).map(address => ({name: address.name ?? null, email: address.email})),
          subject: emailRequest.subject,
          bodyHtml: renderedHtmlContent || null,
          bodyText: null,
          receivedAt: null,
          sentAt,
          externalSource: mailboxConnectionDoc?.provider ?? InboxReaderProvider.GMAIL_API,
          externalId: gmailInsert.id,
          attachments: sentCopyAttachments
        };
        if (context) {
          await recordOutboundReply(alias, outboundMessage, context.threadId);
        } else {
          const internalEmails = mailboxConnectionDoc ? await internalEmailsForConnection(mailboxConnectionDoc) : undefined;
          await recordOutboundMessage(alias, outboundMessage, internalEmails);
        }
      }
    } catch (error) {
      writebackErrorLog("inbox writeback failed:", (error as Error).message, emailRequest.subject);
    }
  }
}

function buildRfc822(emailRequest: SendSmtpEmailRequest, renderedHtmlContent: string, messageId: string, inReplyTo: string, references: string[], sentAt: number): string {
  const senderName = emailRequest.sender?.name ?? "";
  const fromHeader = senderName.length > 0
    ? `From: ${escapeHeaderName(senderName)} <${emailRequest.sender?.email}>`
    : `From: ${emailRequest.sender?.email}`;
  const recipients = emailRequest.to ?? [];
  const toHeader = recipients.length
    ? `To: ${recipients.map(recipient => recipient.name ? `${escapeHeaderName(recipient.name)} <${recipient.email}>` : recipient.email).join(", ")}`
    : "";
  const ccRecipients = emailRequest.cc ?? [];
  const ccHeader = ccRecipients.length
    ? `Cc: ${ccRecipients.map(recipient => recipient.name ? `${escapeHeaderName(recipient.name)} <${recipient.email}>` : recipient.email).join(", ")}`
    : "";
  const lines = [
    fromHeader,
    toHeader,
    ccHeader,
    `Subject: ${emailRequest.subject}`,
    `Date: ${dateTimeFromMillis(sentAt).toUTC().toRFC2822()}`,
    `Message-ID: ${messageId}`,
    ...(inReplyTo ? [`In-Reply-To: ${inReplyTo}`] : []),
    ...(references.length ? [`References: ${references.join(" ")}`] : []),
    "MIME-Version: 1.0",
    "Content-Type: text/html; charset=UTF-8",
    "",
    renderedHtmlContent
  ];
  return lines.filter(line => line.length > 0 || line === "").join("\r\n");
}

function escapeHeaderName(raw: string): string {
  if (/[",<>]/.test(raw)) {
    return `"${raw.replace(/"/g, "\\\"")}"`;
  }
  return raw;
}

async function applyPostSendActions(notifConfig: NotificationConfig | null, memberIds: string[], currentMemberId: string | null, log: debug.Debugger): Promise<PostSendActionsResult> {
  const result = await applyPostSendActionsToMembers(memberIds, notifConfig?.postSendActions ?? [], currentMemberId ?? "");
  if (result.disabled || result.deleted) {
    log("applyPostSendActions: disabled", result.disabled, "and deleted", result.deleted, "of", memberIds.length, "in-scope members");
  }
  return result;
}

export function workflowActionNote(memberId: string, postSendActions: WorkflowAction[], passwordResetGenerated: boolean, result: PostSendActionsResult): string {
  const notes: string[] = [];
  if (passwordResetGenerated) {
    notes.push("Password reset link generated");
  }
  if (postSendActions.includes(WorkflowAction.DISABLE_GROUP_MEMBER)) {
    notes.push(result.disabledMemberIds.includes(memberId) ? "Removed from group" : "Not removed from group");
  }
  if (postSendActions.includes(WorkflowAction.BULK_DELETE_GROUP_MEMBER)) {
    notes.push(result.deletedMemberIds.includes(memberId) ? "Deleted from database" : "Not deleted from database");
  }
  return notes.join("; ");
}

function annotateWorkflowActionNotes(entries: BatchSendProgressEntry[], notifConfig: NotificationConfig | null, passwordResetGenerated: boolean, result: PostSendActionsResult): void {
  const postSendActions = notifConfig?.postSendActions ?? [];
  entries.forEach(entry => {
    const note = workflowActionNote(entry.memberId, postSendActions, passwordResetGenerated, result);
    if (note) {
      entry.note = note;
    }
  });
}

function contentNeedsPasswordResetLink(request: BatchTransactionalSendRequest): boolean {
  return [request.subject, request.htmlBody, request.htmlBodyTop, request.htmlBodyBottom]
    .some(value => String(value || "").includes(SystemMergeField.PW_RESET_LINK));
}

function uniqueMembers(members: Member[]): Member[] {
  return uniqBy(members.filter(member => !!member.id), member => member.id);
}

async function resolveMembersForBatchSend(request: BatchTransactionalSendRequest): Promise<{
  memberIds: string[];
  members: Member[];
  externalRecipients: ComposerExternalRecipient[];
  memberIdsMatchedByEmail: Set<string>;
  namedMemberIds: Set<string>;
}> {
  const suppliedExternal = (request.externalRecipients ?? []).filter(item => !!item?.email?.trim());
  const idsFromHeaders = batchSendRecipientSplit(suppliedExternal).memberIds;
  const memberIds = uniq([...(request.memberIds ?? []), ...idsFromHeaders].filter(Boolean));
  const emailsToMatch = request.brandingMode === BrandingMode.UNBRANDED
    ? []
    : suppliedExternal.filter(item => !item.memberId && !composerRecipientKeepsOwnAddress(item)).map(item => item.email.trim());
  const [byId, byEmail] = await Promise.all([
    memberRecordsForBatch(memberIds),
    emailsToMatch.length ? memberModel.find({email: {$in: emailsToMatch}}).lean() : Promise.resolve([])
  ]);
  const members = uniqueMembers([...byId, ...(byEmail as any[]).map(transforms.toObjectWithId)] as Member[]);
  const requestedIds = new Set(memberIds);
  const matchedIds = new Set(members.map(member => member.id).filter(Boolean));
  const matchedEmails = new Set(members.map(member => (member.email || "").trim().toLowerCase()).filter(Boolean));
  const externalRecipients = suppliedExternal.filter(item => {
    if (composerRecipientKeepsOwnAddress(item)) {
      return true;
    } else if (item.memberId && matchedIds.has(item.memberId)) {
      return false;
    } else if (matchedEmails.has(item.email.trim().toLowerCase())) {
      return false;
    } else {
      return true;
    }
  });
  return {
    memberIds: members.map(member => member.id).filter((id): id is string => !!id),
    members,
    externalRecipients,
    memberIdsMatchedByEmail: new Set(members.map(member => member.id).filter((id): id is string => !!id && !requestedIds.has(id))),
    namedMemberIds: new Set([
      ...batchSendRecipientSplit(suppliedExternal.filter(item => !item.fromBulkAudience)).memberIds,
      ...(request.recipientMode ? members.map(member => member.id).filter((id): id is string => !!id && !requestedIds.has(id)) : [])
    ])
  };
}

async function processBatch(jobId: string, request: BatchTransactionalSendRequest, shareTo: boolean, baseUrl: string, currentMemberId: string | null): Promise<void> {
  const progress = jobs.get(jobId);
  if (!progress) return;
  try {
    const isUnbrandedRequest = request.brandingMode === BrandingMode.UNBRANDED;
    const notifConfig: NotificationConfig | null = request.notificationConfigId
      ? await notificationConfigModel.findById(request.notificationConfigId)
        .lean()
        .then((doc: any) => doc ? transforms.toObjectWithId(doc) as NotificationConfig : null)
      : null;
    if (!notifConfig && !isUnbrandedRequest) {
      progress.status = BatchSendStatus.FAILED;
      progress.errorMessage = "Notification config not found";
      progress.completedAt = dateTimeNow().toMillis();
      return;
    }

    const systemCfg: SystemConfig = await systemConfig();
    const committeeConfigDoc = await config.queryKey(ConfigKey.COMMITTEE);
    const committeeCfg: CommitteeConfig = committeeConfigDoc?.value;
    const brevoConfigDoc = await config.queryKey(ConfigKey.BREVO);
    const respectEmailBlocks: boolean = brevoConfigDoc?.value?.respectEmailBlocks === true;
    const respectHeadOfficeConsent: boolean = request.recipientMode !== RecipientMode.ENTIRE_LIST && brevoConfigDoc?.value?.respectHeadOfficeConsent !== false;
    const allBanners: BannerConfig[] = await banner.find({}).lean().then((docs: any[]) => docs.map(transforms.toObjectWithId) as BannerConfig[]);
    const groupHref = systemCfg?.group?.href ?? baseUrl;
    const committeeRoles = committeeCfg?.roles ?? [];
    const isUnbranded = request.brandingMode === BrandingMode.UNBRANDED;
    const resolvedRecipients = await resolveMembersForBatchSend(request);
    const generatePasswordResetIds = !!notifConfig?.preSendActions?.includes(WorkflowAction.GENERATE_GROUP_MEMBER_PASSWORD_RESET_ID)
      || contentNeedsPasswordResetLink(request);
    const memberDocs: Member[] = generatePasswordResetIds
      ? await chunk(resolvedRecipients.members, 10).reduce(async (pending, batch) => [
        ...await pending,
        ...await Promise.all(batch.map(async doc => doc.id ? (await generatePasswordResetIdForMemberId(doc.id)) ?? doc : doc))
      ], Promise.resolve([] as Member[]))
      : resolvedRecipients.members;
    const membersById = new Map(memberDocs.map(item => [item.id ?? "", item]));
    const sendingMember = currentMemberId ? await memberModel.findById(currentMemberId).select("firstName lastName title displayName").lean() as MemberNameParts | null : null;
    const replyRoleType = await readableReplyRoleType(request.inboxReplyContext?.threadId, currentMemberId);
    const addresses = resolveSenderAddresses(request, committeeRoles, notifConfig, currentMemberId, memberFullName(sendingMember), replyRoleType);
    if ("error" in addresses) {
      progress.status = BatchSendStatus.FAILED;
      progress.errorMessage = addresses.error;
      progress.completedAt = dateTimeNow().toMillis();
      return;
    }
    const { sender, replyTo, bcc, senderRoleType } = addresses;
    const consentAppliesTo = (memberId: string) => respectHeadOfficeConsent && !resolvedRecipients.namedMemberIds.has(memberId);
    const useCommitteeRoleAddressFor = (memberId: string) => request.useCommitteeRoleAddresses === true && !resolvedRecipients.memberIdsMatchedByEmail.has(memberId);
    const bannerImageSrc = bannerImageSource(allBanners, request.bannerId, groupHref);
    const accountFields = ramblersAccountMergeFields();
    const volunteerSource = await volunteerMergeFieldSource(request);
    const externalRecipients = resolvedRecipients.externalRecipients.filter(item => !!item?.email?.trim());
    const ccAddresses: EmailAddress[] = (request.ccRecipients ?? []).filter(item => !!item?.email?.trim())
      .map(item => ({email: item.email, name: externalRecipientName(item).full}));
    const privateUnbranded = isUnbranded && !shareTo;
    const explicitBcc = (request.bccRecipients ?? []).filter(item => !!item?.email?.trim());
    const privateBccEmails = new Set(privateUnbranded ? explicitBcc.map(recipient => normaliseEmail(recipient.email)) : []);
    const privateBccMemberIds = new Set(privateUnbranded ? batchSendRecipientSplit(explicitBcc).memberIds : []);
    const combinedBcc: EmailAddress[] = privateUnbranded ? [] : [...bcc, ...explicitBcc
      .map(item => ({email: item.email, name: externalRecipientName(item).full}))];
    const memberEntries: BatchSendProgressEntry[] = resolvedRecipients.memberIds.map(id => {
      const memberRecord = membersById.get(id);
      return {
        memberId: id,
        email: memberRecord ? recipientEmailForMember(memberRecord, committeeRoles, notifConfig, useCommitteeRoleAddressFor(id)) : "",
        fullName: memberFullName(memberRecord ?? null),
        status: BatchSendEntryStatus.Pending
      } satisfies BatchSendProgressEntry;
    });
    const externalEntries: BatchSendProgressEntry[] = externalRecipients.map((recipient, idx) => ({
      memberId: `external:${idx}`,
      email: recipient.email,
      fullName: externalRecipientName(recipient).full,
      status: BatchSendEntryStatus.Pending
    } satisfies BatchSendProgressEntry));

    const workItems: WorkItem[] = [
      ...memberEntries.map(entry => ({ kind: "member" as const, memberRecord: membersById.get(entry.memberId)!, entry })),
      ...externalEntries.map((entry, idx) => ({ kind: "external" as const, recipient: externalRecipients[idx], entry }))
    ];

    progress.entries = [...memberEntries, ...externalEntries];
    progress.totalRecipients = progress.entries.length;
    publishBatchProgress(jobId);
    progress.startedAt = dateTimeNow().toMillis();
    const sentCopyAttachments = await inboxAttachmentsStoredForSentCopy(inboxAttachmentsFromComposer(request.attachments));
    const referenceListId = request.narrowListId ?? notifConfig?.defaultListId ?? null;
    if (shareTo) {
      const eligibleMemberAddresses: EmailAddress[] = [];
      memberEntries.forEach(entry => {
        const memberRecord = membersById.get(entry.memberId);
        if (applyMemberSendEligibility(entry, memberRecord, committeeRoles, notifConfig, useCommitteeRoleAddressFor(entry.memberId), referenceListId, respectEmailBlocks, consentAppliesTo(entry.memberId), progress) && memberRecord) {
          eligibleMemberAddresses.push({
            email: recipientEmailForMember(memberRecord, committeeRoles, notifConfig, useCommitteeRoleAddressFor(entry.memberId)),
            name: entry.fullName
          });
        }
      });
      const validExternalAddresses: EmailAddress[] = [];
      externalRecipients.forEach((recipient, idx) => {
        const entry = externalEntries[idx];
        if (!recipient.email) {
          entry.status = BatchSendEntryStatus.Failed;
          entry.errorMessage = "Recipient missing email";
          progress.failedCount += 1;
        } else {
          validExternalAddresses.push({ email: recipient.email, name: entry.fullName });
        }
      });
      const sharedHeaders = sharedRecipientHeaders({
        memberRecipients: eligibleMemberAddresses,
        externalToRecipients: validExternalAddresses,
        existingBccRecipients: combinedBcc,
        memberRecipientsAsBcc: request.sharedMemberRecipientsAsBcc === true
      });
      const sharedTo = sharedHeaders.to;
      if (sharedTo.length === 0) {
        progress.completedAt = dateTimeNow().toMillis();
        progress.status = progress.failedCount === 0 ? BatchSendStatus.COMPLETED : BatchSendStatus.COMPLETED_WITH_ERRORS;
      } else {
        try {
          const sharedParams: SendSmtpEmailParams = {
            messageMergeFields: {
              subject: null as unknown as string,
              BANNER_IMAGE_SOURCE: bannerImageSrc,
              ADDRESS_LINE: addressLineFor(request.addresseeType),
              BODY_CONTENT: request.htmlBody,
              BODY_CONTENT_TOP: request.htmlBodyTop ?? "",
              BODY_CONTENT_BOTTOM: request.htmlBodyBottom ?? "",
              ACCENT_COLOR: resolveAccentColor(notifConfig?.accentColor)
            },
            memberMergeFields: externalMemberMergeFields({ email: "", name: "" } as ComposerExternalRecipient),
            systemMergeFields: systemMergeFields(systemCfg, groupHref, ""),
            accountMergeFields: accountFields
          };
          const sharedSubject = notifConfig ? buildSubject(notifConfig, request.subject, sharedParams) : request.subject;
          sharedParams.messageMergeFields.subject = sharedSubject;
          const sharedReplyHeaders = request.inboxReplyContext
            ? {"In-Reply-To": request.inboxReplyContext.inReplyTo, "References": request.inboxReplyContext.references.join(" ")}
            : undefined;
          const sharedEmailRequest: SendSmtpEmailRequest = {
            subject: sharedSubject,
            sender,
            to: sharedTo,
            replyTo: replyTo || undefined,
            cc: ccAddresses.length > 0 ? ccAddresses : undefined,
            bcc: sharedHeaders.bcc.length > 0 ? sharedHeaders.bcc : undefined,
            listId: notifConfig?.defaultListId,
            params: sharedParams,
            headers: sharedReplyHeaders,
            attachments: request.attachments,
            brandingMode: request.brandingMode,
            showTitle: request.showTitle,
            htmlContent: request.htmlBody
          };
          const sharedSendResult = await sendTransactionalEmailRequest(sharedEmailRequest, debugLog, baseUrl, SendPurpose.BATCH);
          const sentAt = dateTimeNow().toMillis();
          memberEntries.filter(entry => entry.status === BatchSendEntryStatus.Pending).forEach(entry => {
            entry.status = BatchSendEntryStatus.Sent;
            entry.sentAt = sentAt;
          });
          externalEntries.filter(entry => entry.status === BatchSendEntryStatus.Pending).forEach(entry => {
            entry.status = BatchSendEntryStatus.Sent;
            entry.sentAt = sentAt;
          });
          progress.sentCount += sharedTo.length;
          await performInboxWriteback(request, sharedEmailRequest, sharedSendResult.renderedHtmlContent, sharedSendResult?.body?.messageId ?? null, senderRoleType, currentMemberId, sentCopyAttachments);
          if (currentMemberId) {
            await externalRecipients.reduce<Promise<void>>(async (acc, recipient) => {
              await acc;
              if (recipient.email) {
                await recordSendUsage({ email: recipient.email, name: recipient.name, createdBy: currentMemberId, saveForReuse: recipient.saveForReuse !== false });
              }
            }, Promise.resolve());
          }
        } catch (error: any) {
          const failureMessage = describeBrevoError(error);
          memberEntries.filter(entry => entry.status === BatchSendEntryStatus.Pending).forEach(entry => {
            entry.status = BatchSendEntryStatus.Failed;
            entry.errorMessage = failureMessage;
          });
          externalEntries.filter(entry => entry.status === BatchSendEntryStatus.Pending).forEach(entry => {
            entry.status = BatchSendEntryStatus.Failed;
            entry.errorMessage = failureMessage;
          });
          progress.failedCount += sharedTo.length;
          debugLog("shared To send failed:", failureMessage, "raw:", error);
        }
      }
    } else {
    for (const item of workItems) {
      if (cancelled.has(jobId)) {
        progress.status = BatchSendStatus.CANCELLED;
        progress.completedAt = dateTimeNow().toMillis();
        cancelled.delete(jobId);
        break;
      } else {
      const entry = item.entry;
      progress.currentEntry = entry;
      publishBatchProgress(jobId);
      const skippedMember = item.kind === "member"
        && !applyMemberSendEligibility(entry, membersById.get(entry.memberId), committeeRoles, notifConfig, useCommitteeRoleAddressFor(entry.memberId), referenceListId, respectEmailBlocks, consentAppliesTo(entry.memberId), progress);
      if (item.kind === "external" && !item.recipient.email) {
        entry.status = BatchSendEntryStatus.Failed;
        entry.errorMessage = "Recipient missing email";
        progress.failedCount += 1;
      } else if (!skippedMember && entry.status === BatchSendEntryStatus.Pending) {
      try {
        const memberMergeFieldsValue = item.kind === "member"
          ? memberMergeFields(item.memberRecord, item.memberRecord.membershipExpiryDate ? dateTimeFromMillis(item.memberRecord.membershipExpiryDate).toFormat(UIDateFormat.DISPLAY_DATE) : "")
          : externalMemberMergeFields(item.recipient);
        const params: SendSmtpEmailParams = {
          messageMergeFields: {
            subject: null as unknown as string,
            BANNER_IMAGE_SOURCE: bannerImageSrc,
            ADDRESS_LINE: addressLineFor(request.addresseeType),
            BODY_CONTENT: request.htmlBody,
            BODY_CONTENT_TOP: request.htmlBodyTop ?? "",
            BODY_CONTENT_BOTTOM: request.htmlBodyBottom ?? "",
            ACCENT_COLOR: resolveAccentColor(notifConfig?.accentColor)
          },
          memberMergeFields: memberMergeFieldsValue,
          systemMergeFields: systemMergeFields(systemCfg, groupHref, item.kind === "member" ? passwordResetLinkFor(item.memberRecord, groupHref) : ""),
          accountMergeFields: accountFields,
          volunteerMergeFields: volunteerSource && item.kind === "member"
            ? volunteerMergeFieldsFor(item.memberRecord.id, volunteerSource.assignments, volunteerSource.parishes, volunteerSource.supporters, formatVolunteerDate)
            : undefined
        };
        const subject = notifConfig ? buildSubject(notifConfig, request.subject, params) : request.subject;
        params.messageMergeFields.subject = subject;
        const recipientEmail = item.kind === "member"
          ? recipientEmailForMember(item.memberRecord, committeeRoles, notifConfig, useCommitteeRoleAddressFor(entry.memberId))
          : item.recipient.email;
        const replyHeaders = request.inboxReplyContext
          ? {"In-Reply-To": request.inboxReplyContext.inReplyTo, "References": request.inboxReplyContext.references.join(" ")}
          : undefined;
        const emailRequest: SendSmtpEmailRequest = {
          subject,
          sender,
          to: [{ email: recipientEmail, name: entry.fullName }],
          replyTo: replyTo || undefined,
          cc: ccAddresses.length > 0 ? ccAddresses : undefined,
          bcc: combinedBcc.length > 0 ? combinedBcc : undefined,
          listId: notifConfig?.defaultListId,
          params,
          headers: replyHeaders,
          attachments: request.attachments,
          brandingMode: request.brandingMode,
          showTitle: request.showTitle,
          ...(isUnbranded
            ? { htmlContent: request.htmlBody }
            : { templateName: notifConfig!.templateName, templateOverrides: notifConfig!.templateOverrides, body: notifConfig!.body })
        };
        const sendResult = await sendTransactionalEmailRequest(emailRequest, debugLog, baseUrl, SendPurpose.BATCH);
        entry.status = BatchSendEntryStatus.Sent;
        entry.sentAt = dateTimeNow().toMillis();
        progress.sentCount += 1;
        if (!privateBccEmails.has(normaliseEmail(recipientEmail)) && !privateBccMemberIds.has(entry.memberId)) {
          await performInboxWriteback(request, emailRequest, sendResult.renderedHtmlContent, sendResult?.body?.messageId ?? null, senderRoleType, currentMemberId, sentCopyAttachments);
        }
        if (item.kind === "external" && currentMemberId) {
          await recordSendUsage({
            email: item.recipient.email,
            name: item.recipient.name,
            createdBy: currentMemberId,
            saveForReuse: item.recipient.saveForReuse !== false
          });
        }
      } catch (error: any) {
        entry.status = BatchSendEntryStatus.Failed;
        entry.errorMessage = describeBrevoError(error);
        debugLog("send to", entry.email, "failed:", entry.errorMessage, "raw:", error);
        progress.failedCount += 1;
      }
      publishBatchProgress(jobId, entry);
      await delay(SEND_DELAY_MS);
      }
      if (skippedMember) {
        publishBatchProgress(jobId, entry);
      }
      }
    }
    }

    const sentEntries = memberEntries.filter(entry => entry.status === BatchSendEntryStatus.Sent);
    const sentMemberIds = sentEntries.map(entry => entry.memberId);
    await recordMemberEmailSends({
      jobId,
      notificationConfigId: notifConfig?.id ?? null,
      subject: request.subject,
      sentBy: currentMemberId,
      entries: sentEntries.map(entry => ({
        memberId: entry.memberId,
        email: entry.email,
        fullName: entry.fullName,
        membershipNumber: membersById.get(entry.memberId)?.membershipNumber,
        sentAt: entry.sentAt ?? dateTimeNow().toMillis()
      }))
    });
    const otherEntries = memberEntries.filter(entry => entry.status !== BatchSendEntryStatus.Sent);
    const postSendMemberIds = progress.status === BatchSendStatus.CANCELLED ? sentMemberIds : Array.from(new Set(memberEntries.map(entry => entry.memberId)));
    const postSendResult = await applyPostSendActions(notifConfig, postSendMemberIds, currentMemberId, debugLog);
    annotateWorkflowActionNotes(sentEntries, notifConfig, generatePasswordResetIds, postSendResult);
    annotateWorkflowActionNotes(otherEntries, notifConfig, false, postSendResult);
    progress.completedAt = dateTimeNow().toMillis();
    progress.status = progress.status === BatchSendStatus.CANCELLED ? BatchSendStatus.CANCELLED
      : progress.failedCount === 0 ? BatchSendStatus.COMPLETED : BatchSendStatus.COMPLETED_WITH_ERRORS;
  } catch (error: any) {
    progress.status = BatchSendStatus.FAILED;
    progress.errorMessage = error?.message ?? String(error);
    progress.completedAt = dateTimeNow().toMillis();
  } finally {
    progress.currentEntry = null;
    publishBatchProgress(jobId);
  }
}

export async function startBatchTransactionalSend(req: Request, res: Response): Promise<void> {
  const request: BatchTransactionalSendRequest = req.body;
  const unresolvedRecipients = [...(request?.externalRecipients ?? []), ...(request?.ccRecipients ?? []), ...(request?.bccRecipients ?? [])]
    .some(composerRecipientIsExpandableSet);
  if (request?.audiences && !emailComposerAllowed(req.user as MemberCookie)) {
    res.status(403).json({request: {messageType}, error: {message: "Email composer access required"}});
  } else if (unresolvedRecipients) {
    res.status(400).json({request: {messageType}, error: {message: "Recipient lists and filters must be expanded into individual addresses before sending"}});
  } else {
    try {
      req.body = await resolveBatchRecipientAudiences(request);
      const blockError = await explicitRecipientBlockError(req.body);
      if (blockError) {
        res.status(400).json({request: {messageType}, error: {message: blockError}});
      } else {
        await startValidatedBatchTransactionalSend(req, res);
      }
    } catch (error) {
      handleError(req, res, messageType, debugLog, error);
    }
  }
}

async function startValidatedBatchTransactionalSend(req: Request, res: Response): Promise<void> {
  try {
    const request = await withStoredReplyHeaders(req.body);
    const externalCount = request?.externalRecipients?.filter(item => !!item?.email?.trim()).length ?? 0;
    const memberCount = request?.memberIds?.length ?? 0;
    if (memberCount === 0 && externalCount === 0) {
      res.status(400).json({ request: { messageType }, error: { message: "No recipients supplied" } });
      return;
    }
    const isUnbranded = request.brandingMode === BrandingMode.UNBRANDED;
    const currentMemberIdForValidation = (req as AuthenticatedRequest).user?.memberId ?? null;
    const recipientListError = await unbrandedRecipientListsAllowed(request)
      ? null
      : UNBRANDED_RECIPIENT_LIST_ERROR;
    const permissionError = recipientListError ?? await protectedEmailSendError(currentMemberIdForValidation, request.memberIds ?? []);
    if (permissionError) {
      res.status(403).json({ request: { messageType }, error: { message: permissionError } });
      return;
    }
    const routing = {request, shareTo: false};
    if (isUnbranded) {
      const committeeConfigDoc = await config.queryKey(ConfigKey.COMMITTEE);
      const committeeRoles: CommitteeMember[] = committeeConfigDoc?.value?.roles ?? [];
      const replyRoleType = await readableReplyRoleType(request.inboxReplyContext?.threadId, currentMemberIdForValidation);
      const role = resolveUnbrandedRole(request, committeeRoles, currentMemberIdForValidation, replyRoleType);
      if (!role?.email) {
        const requestedType = request.unbrandedSenderRoleType;
        const errorMessage = requestedType
          ? `Cannot send unbranded email - the role "${requestedType}" you chose is not one of your committee roles with a valid email. Pick another or contact a site administrator.`
          : "Cannot send unbranded email - you are not linked to a committee role with a valid email on this site. Unbranded sends must come from a verified committee role address.";
        res.status(400).json({ request: { messageType }, error: { message: errorMessage } });
        return;
      }
      routing.shareTo = await batchSharesRecipientHeaders(request, contentHasMemberMergeFields(request) || contentHasVolunteerMergeFields(request), committeeRoles);
      if (!routing.shareTo && (request.ccRecipients?.length || request.bccRecipients?.length)) {
        const visibleRecipients = uniqBy(
          [...(request.externalRecipients ?? []), ...(request.ccRecipients ?? [])].filter(recipient => !!recipient?.email?.trim()),
          recipient => normaliseEmail(recipient.email)
        );
        const visibleEmails = new Set(visibleRecipients.map(recipient => normaliseEmail(recipient.email)));
        const visibleMemberIds = new Set([...(request.memberIds ?? []), ...batchSendRecipientSplit(visibleRecipients).memberIds]);
        const privateBccRecipients = uniqBy((request.bccRecipients ?? []).filter(recipient => !!recipient?.email?.trim()
          && !visibleEmails.has(normaliseEmail(recipient.email)) && !visibleMemberIds.has(recipient.memberId)),
          recipient => normaliseEmail(recipient.email));
        routing.request = {
          ...request,
          externalRecipients: [...visibleRecipients, ...privateBccRecipients],
          ccRecipients: [],
          bccRecipients: privateBccRecipients
        };
      }
    } else {
      const notifConfig: NotificationConfig | null = request.notificationConfigId
        ? await notificationConfigModel.findById(request.notificationConfigId)
          .lean()
          .then((doc: any) => doc ? transforms.toObjectWithId(doc) as NotificationConfig : null)
        : null;
      if (!notifConfig) {
        res.status(400).json({ request: { messageType }, error: { message: `Notification config ${request.notificationConfigId} not found` } });
        return;
      }
      const committeeConfigDoc = await config.queryKey(ConfigKey.COMMITTEE);
      const committeeRoles: CommitteeMember[] = committeeConfigDoc?.value?.roles ?? [];
      const effectiveSenderRole = request.senderRoleOverride || notifConfig.senderRole;
      const senderContext = `Email type "${notifConfig.subject?.text ?? notifConfig.id}"`;
      const senderError = validateSenderRole(effectiveSenderRole, committeeRoles, senderContext);
      if (senderError) {
        res.status(400).json({ request: { messageType }, error: { message: senderError } });
        return;
      }
    }
    const privateCopyMemberIds = routing.request === request ? [] : batchSendRecipientSplit([...(request.ccRecipients ?? []), ...(routing.request.bccRecipients ?? [])]).memberIds;
    const privateCopyPermissionError = privateCopyMemberIds.length > 0
      ? await protectedEmailSendError(currentMemberIdForValidation, privateCopyMemberIds)
      : null;
    if (privateCopyPermissionError) {
      res.status(403).json({ request: { messageType }, error: { message: privateCopyPermissionError } });
    } else {
      const totalRecipients = memberCount + (routing.request.externalRecipients?.filter(item => !!item?.email?.trim()).length ?? 0);
      try {
        await assertSendAllowed(SendPurpose.BATCH, {subject: request.subject, recipientCount: totalRecipients, requestedBy: currentMemberIdForValidation});
      } catch (error) {
        if (error instanceof SendRefusedError) {
          res.status(409).json({ request: { messageType }, error: { message: error.message } });
          return;
        } else {
          throw error;
        }
      }
      const jobId = randomUUID();
      registerBatchJob(jobId, request, totalRecipients, currentMemberIdForValidation);
      const baseUrl = `${req.protocol}://${req.get("host")}`;
      const currentMemberId = (req as AuthenticatedRequest).user?.memberId ?? null;
      void processBatch(jobId, routing.request, routing.shareTo, baseUrl, currentMemberId);
      const response: BatchSendStartResponse = { jobId, totalRecipients };
      successfulResponse({ req, res, response, messageType, debugLog });
    }
  } catch (error) {
    handleError(req, res, messageType, debugLog, error);
  }
}

function registerBatchJob(jobId: string, request: BatchTransactionalSendRequest, totalRecipients: number, requestedBy: string | null): BatchSendProgress {
  const progress: BatchSendProgress = {
    ccRecipients: request.ccRecipients ?? [],
    bccRecipients: request.bccRecipients ?? [],
    requestedBy,
    jobId,
    status: BatchSendStatus.RUNNING,
    totalRecipients,
    sentCount: 0,
    failedCount: 0,
    skippedCount: 0,
    startedAt: dateTimeNow().toMillis(),
    entries: []
  };
  pruneCompletedJobs();
  jobs.set(jobId, progress);
  return progress;
}

export async function sendNotificationToMembersUnattended(notifConfig: NotificationConfig, memberIds: string[]): Promise<BatchSendProgress> {
  const committeeConfigDoc = await config.queryKey(ConfigKey.COMMITTEE);
  const committeeRoles: CommitteeMember[] = committeeConfigDoc?.value?.roles ?? [];
  const senderError = validateSenderRole(notifConfig.senderRole, committeeRoles, `Email type "${notifConfig.subject?.text ?? notifConfig.id}"`);
  if (senderError) {
    throw new Error(senderError);
  } else {
    const request: BatchTransactionalSendRequest = {
      notificationConfigId: notifConfig.id,
      bannerId: notifConfig.bannerId ?? null,
      subject: notifConfig.subject?.text ?? "",
      addresseeType: AddresseeType.FIRST_NAME,
      signoffRoles: notifConfig.signOffRoles ?? [],
      htmlBody: "",
      memberIds,
      brandingMode: BrandingMode.BRANDED
    };
    await assertSendAllowed(SendPurpose.BATCH, {subject: request.subject, recipientCount: memberIds.length, requestedBy: null});
    const jobId = randomUUID();
    await saveMemberEmailSends({
      jobId,
      notificationConfigId: notifConfig.id,
      subject: request.subject,
      sentBy: null,
      entries: memberIds.map(memberId => ({memberId, email: "", sentAt: dateTimeNow().toMillis()}))
    });
    const progress = registerBatchJob(jobId, request, memberIds.length, null);
    await processBatch(jobId, request, false, await siteBaseUrl(), null);
    const attemptedMemberIds = new Set(progress.entries
      .filter(entry => entry.status === BatchSendEntryStatus.Sent || entry.status === BatchSendEntryStatus.Failed)
      .map(entry => entry.memberId));
    await releaseMemberEmailSends(jobId, memberIds.filter(memberId => !attemptedMemberIds.has(memberId)));
    return progress;
  }
}

export async function batchTransactionalStatus(req: Request, res: Response): Promise<void> {
  try {
    const jobId = req.params["jobId"];
    const progress = jobs.get(jobId);
    if (!progress) {
      res.status(404).json({ request: { messageType }, error: { message: BATCH_SEND_JOB_LOST_MESSAGE } });
    } else {
      successfulResponse({ req, res, response: progress, messageType, debugLog });
    }
  } catch (error) {
    handleError(req, res, messageType, debugLog, error);
  }
}

export async function cancelBatchTransactional(req: Request, res: Response): Promise<void> {
  try {
    const jobId = req.params["jobId"];
    const progress = jobs.get(jobId);
    if (!progress) {
      res.status(404).json({ request: { messageType }, error: { message: BATCH_SEND_JOB_LOST_MESSAGE } });
    } else {
      cancelled.add(jobId);
      successfulResponse({ req, res, response: progress, messageType, debugLog });
    }
  } catch (error) {
    handleError(req, res, messageType, debugLog, error);
  }
}
