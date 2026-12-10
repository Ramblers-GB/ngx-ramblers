import crypto from "node:crypto";
import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";
import {
  InboxImportConnection,
  InboxImportPage,
  InboxImportPageMessage,
  InboxImportPageQuery,
  INBOX_IMPORT_MAX_MESSAGE_BYTES
} from "../../../projects/ngx-ramblers/src/app/models/inbox-import.model";
import { humanFileSize } from "../../../projects/ngx-ramblers/src/app/functions/file-utils";
import type { S3ClientAndBucket } from "../aws/aws-controllers";
import { parsedMailMessage } from "../mail-client/mail-client-parsed";
import { storeParsedAttachments } from "./inbox-attachment-store";
import { withImportClient } from "./inbox-import-source";

const MESSAGE_ID_PATTERN = /^message-id:\s*(<[^>\r\n]+>)/im;

export function passwordRefused(error: unknown): boolean {
  return !!(error as {authenticationFailed?: boolean})?.authenticationFailed;
}

export function friendlyImportError(error: unknown): string {
  const failure = error as {code?: string; responseText?: string; message?: string};
  if (passwordRefused(error)) {
    return "The old mailbox did not accept that username or password";
  } else if (["ENOTFOUND", "EAI_AGAIN"].includes(failure?.code)) {
    return "The old mail server could not be found. Check the server name";
  } else if (["ECONNREFUSED", "ETIMEDOUT", "ECONNRESET"].includes(failure?.code)) {
    return "The old mail server did not answer. Check the server name and port";
  } else {
    return failure?.responseText || failure?.message || "The import failed";
  }
}

export function messageIdFromSource(source: Uint8Array): string | null {
  const text = Buffer.from(source.buffer, source.byteOffset, Math.min(source.length, 65536)).toString("latin1");
  const headerEnd = text.search(/\r?\n\r?\n/);
  const headers = (headerEnd >= 0 ? text.slice(0, headerEnd) : text).replace(/\r?\n[ \t]+/g, " ");
  return headers.match(MESSAGE_ID_PATTERN)?.[1]?.trim() ?? null;
}

function asBytes(buffer: Buffer): Uint8Array {
  return buffer as unknown as Uint8Array;
}

export function sourceWithMessageId(source: Uint8Array): {raw: Buffer; messageId: string} {
  const raw = Buffer.from(source.buffer, source.byteOffset, source.length);
  const existing = messageIdFromSource(source);
  if (existing) {
    return {raw, messageId: existing};
  } else {
    const digest = crypto.createHash("sha256").update(asBytes(raw)).digest("hex").slice(0, 40);
    const messageId = `<import-${digest}@ngx-import.invalid>`;
    return {raw: Buffer.concat([asBytes(Buffer.from(`Message-ID: ${messageId}\r\n`, "latin1")), asBytes(raw)]), messageId};
  }
}

export function pageUids(query: InboxImportPageQuery, found: number[]): number[] {
  const retries = query.retryUids.filter(uid => uid <= query.afterUid);
  const fresh = found.filter(uid => uid > query.afterUid);
  return [...new Set([...retries, ...fresh])].sort((first, second) => first - second);
}

export function uidsForPage(uids: number[], sizes: Map<number, number>, query: InboxImportPageQuery): number[] {
  return uids.reduce<{chosen: number[]; bytes: number; full: boolean}>((page, uid) => {
    if (page.full) {
      return page;
    } else {
      const bytes = page.bytes + Math.min(sizes.get(uid) ?? 0, INBOX_IMPORT_MAX_MESSAGE_BYTES);
      const chosen = [...page.chosen, uid];
      return {chosen, bytes, full: chosen.length >= query.maxMessages || bytes >= query.maxSourceBytes};
    }
  }, {chosen: [], bytes: 0, full: false}).chosen;
}

async function pageMessage(client: ImapFlow, uid: number, size: number, target: S3ClientAndBucket | undefined): Promise<InboxImportPageMessage> {
  if (size > INBOX_IMPORT_MAX_MESSAGE_BYTES) {
    return {uid, flags: [], message: null, attachments: [], error: `message ${uid} is ${humanFileSize(size)}, too large to copy`};
  } else {
    try {
      const fetched = await client.fetchOne(String(uid), {uid: true, source: true, flags: true}, {uid: true});
      if (!fetched || !fetched.source || fetched.source.length === 0) {
        return {uid, flags: Array.from(fetched ? fetched.flags ?? [] : []), message: null, attachments: [], error: null};
      } else {
        const {raw, messageId} = sourceWithMessageId(asBytes(fetched.source));
        const parsed = await simpleParser(raw, {skipImageLinks: true});
        const attachments = await storeParsedAttachments(parsed.attachments ?? [], target);
        return {uid, flags: Array.from(fetched.flags ?? []), message: parsedMailMessage(parsed, messageId), attachments, error: null};
      }
    } catch (error) {
      return {uid, flags: [], message: null, attachments: [], error: `message ${uid}: ${(error as Error).message}`};
    }
  }
}

export async function fetchImportPage(connection: InboxImportConnection, query: InboxImportPageQuery, target?: S3ClientAndBucket): Promise<InboxImportPage> {
  return withImportClient(connection.source, connection.password, async client => {
    const lock = await client.getMailboxLock(query.folderPath, {readOnly: true});
    try {
      if (!client.mailbox || client.mailbox.exists === 0) {
        return {messages: [], complete: true};
      } else {
        const found = await client.search({uid: `${query.afterUid + 1}:*`}, {uid: true}) || [];
        const uids = pageUids(query, found);
        if (uids.length === 0) {
          return {messages: [], complete: true};
        } else {
          const sized = await client.fetchAll(uids.join(","), {uid: true, size: true}, {uid: true});
          const sizes = new Map(sized.map(message => [message.uid, message.size ?? 0]));
          const chosen = uidsForPage(uids, sizes, query);
          const messages = await chosen.reduce<Promise<InboxImportPageMessage[]>>(async (previous, uid) => {
            const done = await previous;
            return [...done, await pageMessage(client, uid, sizes.get(uid) ?? 0, target)];
          }, Promise.resolve([]));
          return {messages, complete: chosen.length === uids.length};
        }
      }
    } finally {
      lock.release();
    }
  });
}
