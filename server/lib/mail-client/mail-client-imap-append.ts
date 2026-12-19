import { simpleParser } from "mailparser";
import { omit, uniq } from "es-toolkit/compat";
import { CommitteeMember } from "../../../projects/ngx-ramblers/src/app/models/committee.model";
import {
  InboxAddress,
  InboxAliasConfig,
  InboxAttachment,
  InboxMessage,
  InboxThread,
  InboxMessageDirection,
  InboxReaderProvider,
  InboxThreadFolder
} from "../../../projects/ngx-ramblers/src/app/models/inbox.model";
import { derivedAliasForEmail } from "../inbox/inbox-aliases";
import { permanentlyDeleteThread, recordThreadDeletion, restoreDeletedThread } from "../inbox/inbox-deleted";
import { recordOutboundMessage, storeInboundMessage } from "../inbox/inbox-message-import";
import { inboxMessage as inboxMessageModel } from "../mongo/models/inbox-message";
import { inboxThread as inboxThreadModel } from "../mongo/models/inbox-thread";
import { dateTimeNow } from "../shared/dates";
import { defaultTenantSlug } from "../inbox/inbox-aliases";
import { MailClientAppendResult, MailClientMailbox, MailClientStoredMessage, MailClientStoreOptions } from "./mail-client-imap.model";
import { storeMailClientAttachments } from "./mail-client-submit";
import { draftOnlyThread, mailboxUidState, mailboxMessageUid, mailboxByName, markThreadSeen } from "./mail-client-imap-mailbox";
import { Member } from "../../../projects/ngx-ramblers/src/app/models/member.model";
import { normaliseEmail } from "../../../projects/ngx-ramblers/src/app/functions/strings";
import { committeeSenderDisplayName } from "../../../projects/ngx-ramblers/src/app/functions/committee-senders";
import { memberFullName } from "../../../projects/ngx-ramblers/src/app/functions/member-names";
import { ParsedMailMessage } from "../../../projects/ngx-ramblers/src/app/models/inbox-import.model";
import { parsedMailMessage } from "./mail-client-parsed";

export async function appendMailClientRfc822(
  role: CommitteeMember,
  mailbox: MailClientMailbox,
  raw: Buffer,
  member: Member,
  flags: string[] = []
): Promise<MailClientAppendResult> {
  const stored = await storeMailClientRfc822(role, mailbox, raw, {flags, readByMemberIds: member?.id ? [member.id] : [], importId: null, quiet: false, sendingMemberName: memberFullName(member ?? null) || null});
  if (stored.placeholder) {
    const state = await mailboxUidState(role, mailbox);
    return {uidValidity: state.uidValidity, uid: state.uidNext};
  } else {
    return appendResult(role, mailbox, stored.messageId, stored.documentId, stored.redirectedToSent);
  }
}

async function markSeenFor(threadId: string | null | undefined, memberIds: string[]): Promise<void> {
  await memberIds.filter(Boolean).reduce<Promise<void>>(async (previous, memberId) => {
    await previous;
    if (threadId) {
      await markThreadSeen({id: threadId} as InboxThread, memberId, true);
    }
  }, Promise.resolve());
}

export async function storeMailClientRfc822(
  role: CommitteeMember,
  mailbox: MailClientMailbox,
  raw: Buffer,
  options: MailClientStoreOptions
): Promise<MailClientStoredMessage> {
  const parsed = await simpleParser(raw, {skipImageLinks: true});
  return storeParsedMailMessage(role, mailbox, parsedMailMessage(parsed), () => storeMailClientAttachments(parsed.attachments ?? []), options);
}

export async function storeParsedMailMessage(
  role: CommitteeMember,
  mailbox: MailClientMailbox,
  parsed: ParsedMailMessage,
  attachmentsToStore: () => Promise<InboxAttachment[]>,
  options: MailClientStoreOptions
): Promise<MailClientStoredMessage> {
  const flags = options.flags;
  const now = dateTimeNow().toMillis();
  const messageAt = mailClientMessageMillis(parsed.date, now);
  const seen = appendFlagsSeen(flags);
  const from = options.importId && parsed.from?.email ? parsed.from : fromAddressForRole(parsed.from, role, mailbox, options.sendingMemberName);
  const to = parsed.to;
  const cc = parsed.cc;
  const messageId = parsed.messageId || `<imap-append-${dateTimeNow().toMillis()}@mail-client.example.invalid>`;
  const existingById = await inboxMessageModel.findOne({messageId}).lean() as InboxMessage | null;
  const existingThread = existingById?.threadId
    ? await inboxThreadModel.findById(existingById.threadId).select("roleType folder").lean() as InboxThread | null
    : null;
  const existing = existingThread?.roleType === role.type && existingThread.folder !== InboxThreadFolder.DELETED ? existingById : null;
  const alias = aliasIncludingMailbox(await derivedAliasForEmail(role.email), options.mailboxAddress);
  if (!alias) {
    throw new Error("That role address is not mapped in the committee inbox");
  } else {
    const outbound: InboxMessage = {
      threadId: existing?.threadId || "",
      mailboxConnectionId: alias.mailboxConnectionId ?? null,
      direction: InboxMessageDirection.OUTBOUND,
      messageId,
      inReplyTo: parsed.inReplyTo,
      references: parsed.references,
      from: {name: from.name, email: from.email},
      to,
      cc,
      deliveryRecipients: [...to, ...cc, ...parsed.bcc],
      subject: parsed.subject || "(no subject)",
      bodyHtml: parsed.html,
      bodyText: parsed.text,
      receivedAt: mailbox.folder === InboxThreadFolder.INBOX ? messageAt : null,
      sentAt: mailbox.folder === InboxThreadFolder.DRAFTS ? now : messageAt,
      externalSource: InboxReaderProvider.MAIL_CLIENT,
      externalId: null,
      ...(options.importId ? {importId: options.importId} : {}),
      attachments: mailbox.folder !== InboxThreadFolder.DRAFTS && existingThread?.folder !== InboxThreadFolder.DRAFTS && existing ? existing.attachments : await attachmentsToStore()
    };
    const incomingEmpty = !mailClientAppendHasContent(parsed);
    if (mailbox.folder === InboxThreadFolder.DRAFTS) {
      const stored = await persistWithoutRecipients(alias.roleType, outbound, InboxThreadFolder.DRAFTS, null);
      if (existing?.threadId && existing.threadId !== stored.threadId) {
        await inboxMessageModel.deleteMany({threadId: existing.threadId});
        await inboxThreadModel.deleteMany({_id: existing.threadId});
      }
      return {messageId, documentId: stored.id, redirectedToSent: false, placeholder: false};
    } else {
      if (existing) {
        if ((!incomingEmpty && inboxMessageHasNoContent(existing))
          || existingThread?.folder === InboxThreadFolder.DRAFTS
          || (existing.direction === InboxMessageDirection.INBOUND && sentCopyOnInbox(mailbox, outbound, role))) {
          await inboxMessageModel.updateOne(
            {threadId: existing.threadId, messageId},
            {$set: omit(outbound, ["id", "_id", "threadId", "importId"])}
          );
        }
        await placeExistingInMailbox(existing, mailbox, outbound, role);
      } else if (incomingEmpty && (sentMailbox(mailbox) || sentCopyOnInbox(mailbox, outbound, role))) {
        return {messageId, documentId: null, redirectedToSent: false, placeholder: true};
      } else if (sentMailbox(mailbox) || sentCopyOnInbox(mailbox, outbound, role)) {
        const stored = outbound.deliveryRecipients?.length
          ? await recordOutboundMessage(alias, outbound)
          : await persistWithoutRecipients(alias.roleType, outbound, InboxThreadFolder.SENT, null);
        return {messageId: stored?.messageId || messageId, documentId: stored?.id || null, redirectedToSent: sentCopyOnInbox(mailbox, outbound, role), placeholder: false};
      } else if (mailbox.folder === InboxThreadFolder.INBOX) {
        const stored = await storeInboundMessage(alias, {...outbound, direction: InboxMessageDirection.INBOUND, receivedAt: messageAt}, InboxThreadFolder.INBOX, undefined, {notify: !options.quiet && !quietAppend(seen, messageAt, now)});
        if (seen) {
          await markSeenFor(stored?.threadId, options.readByMemberIds);
        }
      } else if (mailbox.userFolderId && !options.sentByMailbox && receivedByRole(outbound, role)) {
        const stored = await storeInboundMessage(alias, {...outbound, direction: InboxMessageDirection.INBOUND, receivedAt: messageAt}, InboxThreadFolder.INBOX, undefined, {notify: false});
        if (stored?.threadId) {
          await inboxThreadModel.updateOne({_id: stored.threadId}, {$set: {userFolderId: mailbox.userFolderId}});
        }
        if (seen) {
          await markSeenFor(stored?.threadId, options.readByMemberIds);
        }
      } else if (mailbox.userFolderId) {
        const stored = outbound.deliveryRecipients?.length
          ? await recordOutboundMessage(alias, outbound)
          : await persistWithoutRecipients(alias.roleType, outbound, InboxThreadFolder.INBOX, mailbox.userFolderId);
        const threadId = stored?.threadId || stored?.id;
        if (options.importId && stored && stored.importId !== options.importId) {
          return {messageId: stored.messageId, documentId: null, redirectedToSent: false, placeholder: false, alreadyHeld: true};
        } else if (threadId) {
          await inboxThreadModel.updateOne(
            {_id: threadId, ...(options.importId ? {folder: InboxThreadFolder.SENT} : {})},
            {$set: {userFolderId: mailbox.userFolderId, folder: InboxThreadFolder.INBOX}}
          );
        }
      } else {
        await persistWithoutRecipients(alias.roleType, outbound, mailbox.folder ?? InboxThreadFolder.INBOX, mailbox.userFolderId);
      }
      return {messageId, documentId: null, redirectedToSent: sentCopyOnInbox(mailbox, outbound, role), placeholder: false};
    }
  }
}

function aliasIncludingMailbox(alias: InboxAliasConfig | null, mailboxAddress: string | undefined): InboxAliasConfig | null {
  return alias && mailboxAddress?.includes("@")
    ? {...alias, additionalEmails: uniq([...(alias.additionalEmails ?? []), mailboxAddress])}
    : alias;
}

export function receivedByRole(message: InboxMessage, role: CommitteeMember): boolean {
  const from = normaliseEmail(message.from?.email || "");
  return Boolean(from) && from !== normaliseEmail(role.email || "");
}

export function discardsDraft(mailbox: MailClientMailbox, move: boolean, thread: Pick<InboxThread, "folder"> | null, threadMessages: Pick<InboxMessage, "direction">[]): boolean {
  return move && mailbox.folder === InboxThreadFolder.DELETED && !mailbox.userFolderId && draftOnlyThread(thread, threadMessages);
}

function leavesTheRole(role: CommitteeMember, mailbox: MailClientMailbox, thread: Pick<InboxThread, "roleType"> | null): boolean {
  return Boolean(thread) && thread.roleType !== role.type && !mailbox.userFolderId;
}

export async function copyMailClientMessage(role: CommitteeMember, mailbox: MailClientMailbox, message: InboxMessage, move = false): Promise<MailClientAppendResult> {
  const thread = message.threadId ? await inboxThreadModel.findById(message.threadId).lean() as InboxThread | null : null;
  const threadMessages = move && thread ? await inboxMessageModel.find({threadId: message.threadId}).select("direction").lean() as InboxMessage[] : [];
  if (discardsDraft(mailbox, move, thread, threadMessages)) {
    await permanentlyDeleteThread(message.threadId);
    const state = await mailboxUidState(role, mailbox);
    return {uidValidity: state.uidValidity, uid: null};
  } else {
    await fileThreadInMailbox(message.threadId, mailbox);
    if (leavesTheRole(role, mailbox, thread)) {
      const state = await mailboxUidState(role, mailbox);
      return {uidValidity: state.uidValidity, uid: null};
    } else {
      return appendResult(role, mailbox, message.messageId, message.id);
    }
  }
}

export async function fileThreadInMailbox(threadId: string, mailbox: MailClientMailbox): Promise<void> {
  if (!threadId) {
    throw new Error("Message has no conversation");
  } else if (mailbox.folder === InboxThreadFolder.DELETED && !mailbox.userFolderId) {
    const thread = await inboxThreadModel.findById(threadId).lean() as InboxThread | null;
    const messages = thread ? await inboxMessageModel.find({threadId}).lean() as InboxMessage[] : [];
    if (!thread) {
      throw new Error("Message has no conversation");
    } else {
      await recordThreadDeletion(thread, messages, threadId);
    }
  } else {
    await restoreDeletedThread(threadId);
    if (mailbox.userFolderId) {
      await inboxThreadModel.updateOne({_id: threadId}, {$set: {userFolderId: mailbox.userFolderId, folder: InboxThreadFolder.INBOX}});
    } else if (mailbox.folder === InboxThreadFolder.INBOX) {
      await inboxThreadModel.updateOne({_id: threadId, userFolderId: {$ne: null}}, {$unset: {userFolderId: 1}});
    } else if (mailbox.folder) {
      await inboxThreadModel.updateOne({_id: threadId}, {$set: {folder: mailbox.folder}, $unset: {userFolderId: 1}});
    }
  }
}

async function appendResult(role: CommitteeMember, mailbox: MailClientMailbox, messageId: string, documentId: string | null = null, redirectedToSent = false): Promise<MailClientAppendResult> {
  const uid = await mailboxMessageUid(role, mailbox, messageId, documentId);
  const state = await mailboxUidState(role, mailbox);
  if (!uid && !redirectedToSent) {
    throw new Error("Message was stored without an IMAP identifier");
  } else {
    return {uidValidity: state.uidValidity, uid};
  }
}

async function placeExistingInMailbox(existing: InboxMessage, mailbox: MailClientMailbox, outbound: InboxMessage, role: CommitteeMember): Promise<void> {
  if ((sentMailbox(mailbox) || sentCopyOnInbox(mailbox, outbound, role)) && existing.threadId) {
    const inboundCount = await inboxMessageModel.countDocuments({threadId: existing.threadId, direction: InboxMessageDirection.INBOUND});
    if (inboundCount === 0) {
      await inboxThreadModel.updateOne(
        {_id: existing.threadId, folder: {$in: [InboxThreadFolder.INBOX, InboxThreadFolder.DRAFTS]}, userFolderId: null},
        {$set: {folder: InboxThreadFolder.SENT}, $unset: {userFolderId: 1}}
      );
    }
  } else if (mailbox.userFolderId && existing.threadId) {
    await inboxThreadModel.updateOne({_id: existing.threadId}, {$set: {userFolderId: mailbox.userFolderId, folder: InboxThreadFolder.INBOX}});
  } else if (mailbox.folder === InboxThreadFolder.DRAFTS && existing.threadId) {
    await inboxThreadModel.updateOne({_id: existing.threadId}, {$set: {folder: InboxThreadFolder.DRAFTS}});
  }
}

function fromAddressForRole(from: InboxAddress | null, role: CommitteeMember, mailbox: MailClientMailbox, sendingMemberName: string | null): InboxAddress {
  const roleEmail = normaliseEmail(role.email);
  const parsedEmail = normaliseEmail(from?.email || "");
  const nameLooksLikeRole = normaliseEmail(from?.name || "") === roleEmail;
  if (sentMailbox(mailbox) || !parsedEmail || parsedEmail === roleEmail) {
    return {
      name: committeeSenderDisplayName(role, sendingMemberName || (nameLooksLikeRole ? role.fullName : (from?.name || role.fullName))),
      email: role.email
    };
  } else {
    return {
      name: from?.name || "",
      email: from?.email || ""
    };
  }
}

function mailClientAppendHasContent(parsed: ParsedMailMessage): boolean {
  const subject = (parsed.subject || "").trim();
  const html = (parsed.html || "").trim();
  const text = (parsed.text || "").trim();
  return Boolean(subject) || Boolean(html) || Boolean(text) || parsed.attachmentCount > 0;
}

function inboxMessageHasNoContent(message: InboxMessage): boolean {
  const subject = (message.subject || "").trim();
  const html = (message.bodyHtml || "").trim();
  const text = (message.bodyText || "").trim();
  const placeholderSubject = !subject || subject === "(no subject)";
  return placeholderSubject && !html && !text && !(message.attachments?.length);
}

function sentMailbox(mailbox: MailClientMailbox): boolean {
  return mailbox.folder === InboxThreadFolder.SENT
    || (!mailbox.userFolderId && mailboxByName([{name: "Sent", folder: InboxThreadFolder.SENT, userFolderId: null}], mailbox.name) !== null);
}

function sentCopyOnInbox(mailbox: MailClientMailbox, outbound: InboxMessage, role: CommitteeMember): boolean {
  const from = (outbound.from?.email || "").trim().toLowerCase();
  const roleEmail = (role.email || "").trim().toLowerCase();
  return mailbox.folder === InboxThreadFolder.INBOX
    && !mailbox.userFolderId
    && !outbound.importId
    && Boolean(from)
    && from === roleEmail
    && (outbound.deliveryRecipients?.length ?? 0) > 0;
}

async function persistWithoutRecipients(roleType: string, outbound: InboxMessage, folder: InboxThreadFolder, userFolderId: string | null): Promise<InboxMessage> {
  const now = dateTimeNow().toMillis();
  const createdThread = await inboxThreadModel.create({
    tenantSlug: defaultTenantSlug(),
    roleType,
    folder,
    userFolderId,
    subject: outbound.subject,
    normalisedSubject: (outbound.subject || "").trim().toLowerCase(),
    slug: `imap-append-${now}`,
    firstSeenAt: outbound.sentAt ?? now,
    lastSeenAt: outbound.sentAt ?? now,
    lastDirection: outbound.direction,
    unread: false,
    messageIds: [outbound.messageId],
    sentFrom: outbound.from,
    externalAddress: outbound.to?.[0] || outbound.from
  });
  const threadId = createdThread.id ?? createdThread._id?.toString() ?? "";
  const created = await inboxMessageModel.create({...omit(outbound, ["id", "_id"]), threadId});
  return {...created.toObject(), id: created.id ?? created._id?.toString(), threadId};
}

const QUIET_APPEND_AGE_MS = 24 * 60 * 60 * 1000;
const FUTURE_DATE_TOLERANCE_MS = 5 * 60 * 1000;

export function mailClientMessageMillis(millis: number | null, now: number): number {
  return Number.isFinite(millis) && millis > 0 && millis <= now + FUTURE_DATE_TOLERANCE_MS ? Math.min(millis, now) : now;
}

export function mailClientMessageDate(date: Date | undefined, now: number): number {
  return mailClientMessageMillis(date instanceof Date ? date.getTime() : null, now);
}

export function appendFlagsSeen(flags: string[]): boolean {
  return flags.some(flag => flag.toLowerCase() === "\\seen");
}

export function quietAppend(seen: boolean, messageAt: number, now: number): boolean {
  return seen || now - messageAt > QUIET_APPEND_AGE_MS;
}
