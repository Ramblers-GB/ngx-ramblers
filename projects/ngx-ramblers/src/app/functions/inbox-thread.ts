import { kebabCase, uniqBy } from "es-toolkit/compat";
import { InboxAddress, InboxAliasConfig, InboxColumnShare, InboxFolderTreeNode, InboxJunkReason, InboxJunkSweepSenderCount, InboxMessage, InboxMessageDirection, InboxAddressSearch, InboxAddressSearchField, InboxAddressSearchScope, InboxReplyComposeResponse, InboxThread, InboxTrashMailboxParent, InboxUserFolderView, INBOX_FOLDER_SLUG_DELIMITER, INBOX_USER_FOLDER_VIEW_PREFIX, isInboxGeneralRoleType } from "../models/inbox.model";
import { enumValues } from "./enums";
import { inboxFolderPathNames } from "./inbox-folder-tree";
import { emailDomain, normaliseEmail, transliterated } from "./strings";

export const INBOX_SEND_COLLAPSE_WINDOW_MS = 5 * 60 * 1000;

export function validatedInboxColumnShare(candidate: Partial<InboxColumnShare>, fallback: InboxColumnShare): InboxColumnShare {
  const location = Number.isFinite(candidate.location) ? candidate.location as number : fallback.location;
  const values = [candidate.from, candidate.to, location, candidate.subject, candidate.date];
  const valid = values.every(value => Number.isFinite(value) && (value ?? 0) >= 0.1 && (value ?? 0) <= 20);
  if (valid) {
    return {
      from: candidate.from as number,
      to: candidate.to as number,
      location,
      subject: candidate.subject as number,
      date: candidate.date as number
    };
  } else {
    return {...fallback};
  }
}

export function inboxThreadLocationLabel(
  folderName: string | null,
  roleName: string
): string {
  if (folderName) {
    return folderName;
  } else {
    return roleName;
  }
}

export function inboxThreadId(thread: InboxThread): string {
  return (thread?.id ?? (thread as unknown as { _id: { toString(): string } })?._id ?? "").toString();
}

export function inboxThreadSlug(thread: InboxThread): string {
  return kebabCase(thread?.normalisedSubject || thread?.subject || "");
}

export function inboxThreadUrlSlug(thread: InboxThread): string {
  return thread?.slug || inboxThreadSlug(thread) || inboxThreadId(thread);
}

export function isInboxThreadMongoId(value: string): boolean {
  return /^[a-f0-9]{24}$/i.test(value);
}

export function inboxFolderSlug(name: string | null | undefined): string {
  return kebabCase(transliterated(name || "")) || "folder";
}

export function inboxFolderMovedToTrash(name: string | null | undefined): boolean {
  const slash = (name || "").indexOf("/");
  if (slash <= 0) {
    return false;
  } else {
    return enumValues(InboxTrashMailboxParent).includes((name || "").slice(0, slash).trim().toLowerCase());
  }
}

export function uniqueInboxFolderSlug(preferred: string, takenSlugs: string[]): string {
  const base = preferred || "folder";
  const taken = (takenSlugs || []).filter(Boolean);
  if (!taken.includes(base)) {
    return base;
  } else {
    const numbered = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]
      .map(n => `${base}-${n}`)
      .find(candidate => !taken.includes(candidate));
    return numbered ?? `${base}-${taken.length + 1}`;
  }
}

export function inboxUserFolderView(folder: Pick<InboxUserFolderView, "id" | "name"> & {slug?: string}): string {
  return `${INBOX_USER_FOLDER_VIEW_PREFIX}${folder.slug || inboxFolderSlug(folder.name) || folder.id}`;
}

export function inboxFolderPathSlug(folder: InboxFolderTreeNode, folders: InboxFolderTreeNode[]): string {
  return inboxFolderPathNames(folder, folders).map(name => inboxFolderSlug(name)).join(INBOX_FOLDER_SLUG_DELIMITER);
}

export function inboxFolderViewParamKey(folder: InboxUserFolderView, folders: InboxUserFolderView[]): string {
  const pathSlug = inboxFolderPathSlug(folder, folders);
  const matchesAnother = folders.some(other => other.id !== folder.id && (inboxFolderPathSlug(other, folders) === pathSlug || storedFolderSlug(other) === pathSlug));
  return matchesAnother ? storedFolderSlug(folder) : pathSlug;
}

function storedFolderSlug(folder: {name: string; slug?: string}): string {
  return folder.slug || inboxFolderSlug(folder.name);
}

export function inboxUserFolderKeyFromView(view: string | null): string | null {
  if (view && view.startsWith(INBOX_USER_FOLDER_VIEW_PREFIX)) {
    const key = view.slice(INBOX_USER_FOLDER_VIEW_PREFIX.length);
    if (key) {
      return key;
    } else {
      return null;
    }
  } else {
    return null;
  }
}

export function isInboxUserFolderView(view: string | null): boolean {
  return !!inboxUserFolderKeyFromView(view);
}

export function inboxUserFolderIdFromView(view: string | null, folders: InboxUserFolderView[] = []): string | null {
  const key = inboxUserFolderKeyFromView(view);
  if (!key) {
    return null;
  } else {
    const bySlug = (folders || []).find(folder => storedFolderSlug(folder) === key) ?? (folders || []).find(folder => inboxFolderPathSlug(folder, folders) === key);
    if (bySlug) {
      return bySlug.id;
    } else {
      const byId = (folders || []).find(folder => folder.id === key);
      if (byId) {
        return byId.id;
      } else if (isInboxThreadMongoId(key)) {
        return key;
      } else {
        return null;
      }
    }
  }
}

export function aliasMailboxAddresses(alias: Pick<InboxAliasConfig, "roleEmail" | "additionalEmails">): string[] {
  return [alias.roleEmail, ...(alias.additionalEmails ?? [])]
    .map(address => (address ?? "").trim())
    .filter(address => address.length > 0)
    .reduce<string[]>((unique, address) => unique.some(existing => existing.toLowerCase() === address.toLowerCase()) ? unique : unique.concat(address), []);
}

export function aliasMailboxHeading(alias: Pick<InboxAliasConfig, "roleType" | "roleEmail">): string {
  if (isInboxGeneralRoleType(alias.roleType)) {
    return "Other inbox mail";
  } else {
    return alias.roleEmail;
  }
}

export function aliasMailboxExtraAddresses(alias: Pick<InboxAliasConfig, "roleType" | "roleEmail" | "additionalEmails">): string[] {
  if (isInboxGeneralRoleType(alias.roleType)) {
    return [];
  } else {
    return aliasMailboxAddresses(alias)
      .filter(address => normaliseEmail(address) !== normaliseEmail(alias.roleEmail));
  }
}

export function aliasMailboxLabel(alias: Pick<InboxAliasConfig, "roleType" | "roleEmail" | "additionalEmails">): string {
  const extras = aliasMailboxExtraAddresses(alias);
  if (extras.length === 0) {
    return aliasMailboxHeading(alias);
  } else {
    return `${aliasMailboxHeading(alias)} + ${extras.length} more`;
  }
}

export function deliveredToFromMessage(message: InboxMessage, alias: Pick<InboxAliasConfig, "roleEmail" | "additionalEmails">): InboxAddress | null {
  const identity = new Set(aliasMailboxAddresses(alias).map(address => normaliseEmail(address)).filter(Boolean));
  const match = [...(message.deliveryRecipients ?? []), ...(message.to ?? []), ...(message.cc ?? [])]
    .find(address => identity.has(normaliseEmail(address?.email)));
  if (match?.email) {
    return match;
  } else if (alias.roleEmail) {
    return {name: null, email: alias.roleEmail};
  } else {
    return null;
  }
}

export function inboxThreadRoleLine(thread: InboxThread, roleAddress: InboxAddress | null): string | null {
  const sentFrom = formatInboxAddress(thread?.sentFrom) || null;
  const deliveredTo = formatInboxAddress(roleAddress || thread?.deliveredTo) || null;
  return thread?.lastDirection === InboxMessageDirection.OUTBOUND
    ? ((sentFrom || deliveredTo) ? `from ${sentFrom || deliveredTo}` : null)
    : (deliveredTo ? `to ${deliveredTo}` : null);
}

export function inboxMessageAt(message: InboxMessage | null | undefined): number {
  return message?.receivedAt ?? message?.sentAt ?? 0;
}

export function newestInboxMessage(messages: InboxMessage[] | null | undefined): InboxMessage | null {
  return (messages || []).reduce<InboxMessage | null>((latest, candidate) =>
    !latest || inboxMessageAt(candidate) > inboxMessageAt(latest) ? candidate : latest, null);
}

export const INBOX_OPEN_INLINE_HTML_MAX = 80_000;

export function threadMessagesForOpen(messages: InboxMessage[]): InboxMessage[] {
  const newest = newestInboxMessage(messages);
  const newestKey = newest?.messageId ?? newest?.id ?? null;
  return messages.map(message => {
    const html = message.bodyHtml;
    const isNewest = newestKey !== null && (message.messageId === newestKey || message.id === newestKey);
    const keepHtml = !html || html.length <= INBOX_OPEN_INLINE_HTML_MAX || isNewest;
    if (keepHtml) {
      return message;
    } else {
      return {...message, bodyHtml: null, bodyHtmlDeferred: true};
    }
  });
}

export function inboxThreadRowFrom(thread: InboxThread): string | null {
  return formatInboxAddress(thread?.receivedFrom || thread?.externalAddress) || null;
}

export function inboxThreadRowTo(thread: InboxThread, roleAddress: InboxAddress | null): string | null {
  if (thread?.receivedTo?.length) {
    return inboxDisplayedAddressLine(thread.receivedTo);
  } else {
    return formatInboxAddress(roleAddress || thread?.deliveredTo) || null;
  }
}

export function addressLabel(address: {name?: string | null; email?: string | null} | null | undefined): string | null {
  return formatInboxAddress(address) || null;
}

export function formatInboxAddress(address: {name?: string | null; email?: string | null} | null | undefined): string {
  const name = address?.name?.trim() || "";
  const email = address?.email?.trim() || "";
  return name && email && name.toLowerCase() !== email.toLowerCase() ? `${name} <${email}>` : email;
}

export function inboxDisplayedAddressLine(addresses: InboxAddress[] | null | undefined): string | null {
  const line = (addresses ?? []).map(formatInboxAddress).filter(Boolean).join(", ");
  return line || null;
}

function inboxHeaderRecipients(message: InboxMessage): InboxAddress[] {
  return [...(message.to ?? []), ...(message.cc ?? [])];
}

function inboxDeliveryRecipientsBeyondHeaders(message: InboxMessage | null | undefined): InboxAddress[] {
  if (!message) {
    return [];
  } else {
    const headerEmails = new Set(inboxHeaderRecipients(message).map(address => address?.email?.toLowerCase()).filter(Boolean));
    return (message.deliveryRecipients ?? []).filter(address => address?.email && !headerEmails.has(address.email.toLowerCase()));
  }
}

export function inboxMessageToAddresses(message: InboxMessage | null | undefined): InboxAddress[] {
  if (!message) {
    return [];
  } else if (inboxSeparateCopyCount(message) > 1) {
    return message.deliveryRecipients;
  } else {
    return message.to ?? [];
  }
}

export function inboxSeparateCopyCount(message: InboxMessage | null | undefined): number {
  const copies = message?.deliveryRecipients?.length ?? 0;
  if (copies > 1 && inboxDeliveryRecipientsBeyondHeaders(message).length > 0) {
    return copies;
  } else {
    return 0;
  }
}

export function inboxSendWasSeparateCopies(message: InboxMessage | null | undefined): boolean {
  return inboxSeparateCopyCount(message) > 1;
}

export function inboxSeparateCopiesHeading(count: number): string {
  return `Sent as ${count} separate emails`;
}

export function inboxMessageCcAddresses(message: InboxMessage | null | undefined): InboxAddress[] {
  if (!message || inboxSeparateCopyCount(message) > 1) {
    return [];
  } else {
    return message.cc ?? [];
  }
}

export function inboxMessageRecipientLine(message: InboxMessage | null | undefined): string | null {
  const copies = inboxSeparateCopyCount(message);
  if (copies > 1) {
    return inboxSeparateCopiesHeading(copies);
  } else {
    return inboxDisplayedAddressLine(inboxMessageToAddresses(message));
  }
}

export function inboxThreadRowPreview(thread: InboxThread): string {
  return thread?.lastDirection === InboxMessageDirection.OUTBOUND
    ? "You: sent the latest message"
    : "Latest incoming message";
}

export function inboxThreadHeaderFrom(messages: InboxMessage[] | null | undefined): InboxAddress | null {
  const latest = newestInboxMessage(messages);
  return latest?.from?.email ? latest.from : null;
}

export function inboxThreadHeaderTo(messages: InboxMessage[] | null | undefined): InboxAddress[] {
  return inboxMessageToAddresses(newestInboxMessage(messages));
}

export function inboxMessageIdKey(messageId: string): string {
  if (messageId.startsWith("<") && messageId.endsWith(">") && messageId.length >= 2) {
    return messageId.slice(1, -1);
  } else {
    return messageId;
  }
}

export function inboxMessageIdsEqual(left: string | null | undefined, right: string | null | undefined): boolean {
  if (!left || !right) {
    return false;
  } else {
    return inboxMessageIdKey(left) === inboxMessageIdKey(right);
  }
}

export function inboxMessageMatchingId(messages: InboxMessage[] | null | undefined, messageId: string | null | undefined): InboxMessage | null {
  if (!messageId) {
    return null;
  } else {
    return (messages || []).find(message => inboxMessageIdsEqual(message.messageId, messageId)) ?? null;
  }
}

export function replyAllRecipients(reply: InboxReplyComposeResponse, target: InboxMessage, roleEmails: string[]): InboxAddress[] {
  const excluded = new Set([reply?.to?.email?.toLowerCase(), ...(roleEmails || []).map(email => email?.toLowerCase())]);
  const seen = new Set<string>();
  return [...(target?.to ?? []), ...(target?.cc ?? [])].filter(address => {
    const email = address?.email?.toLowerCase();
    const include = !!email && !excluded.has(email) && !seen.has(email);
    if (include) {
      seen.add(email);
    }
    return include;
  });
}

export function inboxThreadMatchingSlug(threads: InboxThread[], slug: string): InboxThread | undefined {
  const matches = (threads || []).filter(thread => inboxThreadSlug(thread) === slug);
  return matches.sort((left, right) => (right?.lastSeenAt || 0) - (left?.lastSeenAt || 0))[0];
}

export function inboxMessageBodyKey(message: InboxMessage): string {
  const raw = message.bodyHtml?.trim() ? message.bodyHtml : (message.bodyText ?? "");
  return raw
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function inboxSendCollapseKey(message: InboxMessage): string {
  const subject = (message.subject ?? "").replace(/^(?:re|fwd?|aw)\s*:\s*/gi, "").trim().toLowerCase();
  return `${(message.from?.email ?? "").toLowerCase()}|${subject}|${message.direction}`;
}

function unionInboxAddresses(existing: InboxAddress[], incoming: InboxAddress[]): InboxAddress[] {
  const seen = new Set((existing ?? []).map(address => address.email.toLowerCase()));
  return (incoming ?? []).reduce((merged, address) => {
    if (seen.has(address.email.toLowerCase())) {
      return merged;
    } else {
      seen.add(address.email.toLowerCase());
      return merged.concat(address);
    }
  }, [...(existing ?? [])]);
}

function dedupeInboxMessages(messages: InboxMessage[]): InboxMessage[] {
  const seen = new Set<string>();
  return messages.filter(message => {
    const key = message.externalId || message.messageId;
    if (seen.has(key)) {
      return false;
    } else {
      seen.add(key);
      return true;
    }
  });
}

function takeRicherInboxBody(target: InboxMessage, incoming: InboxMessage): InboxMessage {
  if (inboxMessageBodyKey(target) || !inboxMessageBodyKey(incoming)) {
    return target;
  } else {
    return {...target, bodyHtml: incoming.bodyHtml, bodyText: incoming.bodyText};
  }
}

export function collapseInboxSends(messages: InboxMessage[]): InboxMessage[] {
  const groups: InboxMessage[] = [];
  const groupsByKey = new Map<string, InboxMessage[]>();
  dedupeInboxMessages(messages).forEach(message => {
    const key = inboxSendCollapseKey(message);
    const at = inboxMessageAt(message);
    const incomingBody = inboxMessageBodyKey(message);
    const candidates = groupsByKey.get(key) ?? [];
    const group = candidates.find(existing => {
      const existingBody = inboxMessageBodyKey(existing);
      const sameBody = !incomingBody || !existingBody || incomingBody === existingBody;
      return sameBody && Math.abs(inboxMessageAt(existing) - at) <= INBOX_SEND_COLLAPSE_WINDOW_MS;
    });
    if (group) {
      const richer = takeRicherInboxBody(group, message);
      group.bodyHtml = richer.bodyHtml;
      group.bodyText = richer.bodyText;
      group.deliveryRecipients = unionInboxAddresses(
        group.deliveryRecipients?.length ? group.deliveryRecipients : (group.to ?? []),
        [...(message.to ?? []), ...(message.deliveryRecipients ?? [])]
      );
    } else {
      const created = {
        ...message,
        to: [...(message.to ?? [])],
        cc: [...(message.cc ?? [])],
        deliveryRecipients: [...(message.deliveryRecipients?.length ? message.deliveryRecipients : (message.to ?? []))]
      };
      groups.push(created);
      groupsByKey.set(key, [...candidates, created]);
    }
  });
  return groups;
}

const INBOX_JUNK_REASON_LABELS: Record<InboxJunkReason, string> = {
  [InboxJunkReason.DENIED_SENDER]: "the sender was marked as junk before",
  [InboxJunkReason.DENIED_DOMAIN]: "the sender's domain was marked as junk before",
  [InboxJunkReason.BLIND_COPY]: "it was sent as a blind copy, not addressed to this group",
  [InboxJunkReason.AUTHENTICATION_FAILED]: "the sender's domain does not vouch for it",
  [InboxJunkReason.DOMAIN_LISTED]: "the sender's domain is on a public spam list",
  [InboxJunkReason.CATCH_ALL_RECIPIENT]: "it was sent to an address with no committee role, from a sender this group has not dealt with"
};

export function inboxJunkSweepSenderSummary(senders: InboxJunkSweepSenderCount[]): string {
  return senders.map(sender => `${sender.count} from ${sender.value}`).join(", ");
}

export function inboxJunkReasonLabels(messages: InboxMessage[]): string[] {
  const reasons = [...new Set(messages.flatMap(message => message.junkReasons ?? []))];
  return reasons.map(reason => INBOX_JUNK_REASON_LABELS[reason]).filter(label => Boolean(label));
}

const INBOX_EMAIL_ADDRESS = /^[^@\s]+@[^@\s]+$/;

export function inboxPersonName(name: string | null | undefined): string | null {
  const cleaned = (name ?? "").replace(/"/g, "").replace(/\s+/g, " ").trim();
  return cleaned && /\p{L}/u.test(cleaned) && !cleaned.includes("@") ? cleaned : null;
}

export function inboxEmailSearch(email: string | null | undefined, scope: InboxAddressSearchScope.ADDRESS | InboxAddressSearchScope.DOMAIN, field: InboxAddressSearchField): InboxAddressSearch | null {
  const address = normaliseEmail(email ?? "") ?? "";
  const value = scope === InboxAddressSearchScope.DOMAIN ? emailDomain(address) : address;
  return value && (scope === InboxAddressSearchScope.DOMAIN || INBOX_EMAIL_ADDRESS.test(value)) ? {field, scope, value} : null;
}

export function inboxPersonSearch(address: InboxAddress | null | undefined, field: InboxAddressSearchField): InboxAddressSearch | null {
  const name = inboxPersonName(address?.name);
  return name ? {field, scope: InboxAddressSearchScope.NAME, value: name} : inboxEmailSearch(address?.email, InboxAddressSearchScope.ADDRESS, field);
}

export function inboxAddressSearch(term: string | null | undefined): InboxAddressSearch | null {
  const match = /^(from|to|any):\s*(?:"([^"]*)"|(\S+))$/i.exec((term ?? "").trim());
  const field = match ? match[1].toLowerCase() as InboxAddressSearchField : null;
  const name = match && match[2] !== undefined ? inboxPersonName(match[2]) : null;
  const value = match && match[3] !== undefined ? normaliseEmail(match[3]) : "";
  if (!field) {
    return null;
  } else if (name) {
    return {field, scope: InboxAddressSearchScope.NAME, value: name};
  } else if (value.startsWith("@") && value.length > 1 && !value.slice(1).includes("@")) {
    return {field, scope: InboxAddressSearchScope.DOMAIN, value: value.slice(1)};
  } else if (INBOX_EMAIL_ADDRESS.test(value)) {
    return {field, scope: InboxAddressSearchScope.ADDRESS, value};
  } else {
    return null;
  }
}

export function inboxAddressSearchTerm(search: InboxAddressSearch | null): string | null {
  if (!search) {
    return null;
  } else if (search.scope === InboxAddressSearchScope.NAME) {
    return `${search.field}:"${search.value}"`;
  } else {
    return `${search.field}:${search.scope === InboxAddressSearchScope.DOMAIN ? "@" : ""}${search.value}`;
  }
}

export function inboxFindablePeople(addresses: (InboxAddress | null | undefined)[], ownEmails: string[]): InboxAddress[] {
  const own = new Set(ownEmails.map(email => normaliseEmail(email)));
  const others = addresses.filter(address => INBOX_EMAIL_ADDRESS.test(normaliseEmail(address?.email ?? "") ?? "") && !own.has(normaliseEmail(address.email)));
  return uniqBy(others, address => inboxPersonName(address.name)?.toLowerCase() ?? normaliseEmail(address.email));
}
