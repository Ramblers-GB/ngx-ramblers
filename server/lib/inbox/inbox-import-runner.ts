import crypto from "node:crypto";
import debug from "debug";
import { chunk, omit, uniq } from "es-toolkit/compat";
import { envConfig } from "../env-config/env-config";
import {
  InboxImport,
  InboxImportFolderAction,
  InboxImportFolderActionChange,
  InboxImportFolderPlan,
  InboxImportMessageOutcome,
  InboxImportOutcome,
  InboxImportRequest,
  InboxImportSourceMessage,
  InboxImportStatus,
  INBOX_IMPORT_ACTIVE_STATUSES,
  INBOX_IMPORT_MAX_ERRORS
} from "../../../projects/ngx-ramblers/src/app/models/inbox-import.model";
import { InboxMessage, InboxThreadFolder, InboxUserFolder } from "../../../projects/ngx-ramblers/src/app/models/inbox.model";
import { CommitteeConfig, CommitteeMember, committeeRolesByType, notifiedRecipientsForRole } from "../../../projects/ngx-ramblers/src/app/models/committee.model";
import { ConfigKey } from "../../../projects/ngx-ramblers/src/app/models/config.model";
import { inboxFolderAncestorIds, inboxFolderPathSegments } from "../../../projects/ngx-ramblers/src/app/functions/inbox-folder-tree";
import * as config from "../mongo/controllers/config";
import { inboxImport as inboxImportModel } from "../mongo/models/inbox-import";
import { inboxMessage as inboxMessageModel } from "../mongo/models/inbox-message";
import { inboxThread as inboxThreadModel } from "../mongo/models/inbox-thread";
import { inboxFolder as inboxFolderModel } from "../mongo/models/inbox-folder";
import { dateTimeNow } from "../shared/dates";
import { defaultTenantSlug } from "./inbox-aliases";
import { ensureFolderPath, folderTreeNodes, storedFolderId } from "./inbox-folder-store";
import { decryptInboxRefreshToken, encryptInboxRefreshToken } from "./inbox-oauth-token-crypto";
import { folderAfterMessage, folderPlan, foldersWithActions, importTotals, threadSummaryFromMessages } from "./inbox-import-plan";
import { copySourceFolder, listSourceFolders, sourceFolderSummary, withImportClient } from "./inbox-import-source";
import { storeMailClientRfc822 } from "../mail-client/mail-client-imap-append";
import { MailClientMailbox } from "../mail-client/mail-client-imap.model";

const debugLog = debug(envConfig.logNamespace("inbox-import"));
debugLog.enabled = true;

const PROGRESS_SAVE_EVERY = 10;
const ALREADY_IN_NGX_BATCH = 500;
const MESSAGE_ID_PATTERN = /^message-id:\s*(<[^>\r\n]+>)/im;
const workingImports = new Set<string>();

function now(): number {
  return dateTimeNow().toMillis();
}

function documentId(document: InboxImport): string {
  return document.id || String((document as unknown as {_id?: {toString(): string}})._id || "");
}

export function inboxImportView(document: InboxImport): InboxImport {
  return {...omit(document, ["passwordEncrypted", "_id", "__v"]), id: documentId(document), hasPassword: !!document.passwordEncrypted} as InboxImport;
}

async function loadImport(id: string): Promise<InboxImport | null> {
  return inboxImportModel.findById(id).lean() as unknown as Promise<InboxImport | null>;
}

async function saveImport(id: string, changes: Partial<InboxImport>): Promise<void> {
  await inboxImportModel.updateOne({_id: id}, {$set: {...changes, updatedAt: now()}});
}

export function friendlyImportError(error: unknown): string {
  const failure = error as {authenticationFailed?: boolean; code?: string; responseText?: string; message?: string};
  if (failure?.authenticationFailed) {
    return "The old mailbox did not accept that username or password";
  } else if (["ENOTFOUND", "EAI_AGAIN"].includes(failure?.code)) {
    return "The old mail server could not be found. Check the server name";
  } else if (["ECONNREFUSED", "ETIMEDOUT", "ECONNRESET"].includes(failure?.code)) {
    return "The old mail server did not answer. Check the server name and port";
  } else {
    return failure?.responseText || failure?.message || "The import failed";
  }
}

function errorsWith(existing: string[], message: string): string[] {
  return [...existing, message].slice(-INBOX_IMPORT_MAX_ERRORS);
}

export function messageIdFromSource(source: Uint8Array): string | null {
  const text = Buffer.from(source).subarray(0, 65536).toString("latin1");
  const headerEnd = text.search(/\r?\n\r?\n/);
  const headers = (headerEnd >= 0 ? text.slice(0, headerEnd) : text).replace(/\r?\n[ \t]+/g, " ");
  return headers.match(MESSAGE_ID_PATTERN)?.[1]?.trim() ?? null;
}

export function sourceWithMessageId(source: Uint8Array): {raw: Buffer; messageId: string} {
  const raw = Buffer.from(source);
  const existing = messageIdFromSource(source);
  if (existing) {
    return {raw, messageId: existing};
  } else {
    const digest = crypto.createHash("sha256").update(Uint8Array.from(raw)).digest("hex").slice(0, 40);
    const messageId = `<import-${digest}@ngx-import.invalid>`;
    return {raw: Buffer.concat([Uint8Array.from(Buffer.from(`Message-ID: ${messageId}\r\n`, "latin1")), Uint8Array.from(raw)]), messageId};
  }
}

async function messageIdsHeldByRole(tenantSlug: string, roleType: string, messageIds: string[]): Promise<Set<string>> {
  const stored = await inboxMessageModel.find({messageId: {$in: messageIds}}).select("messageId threadId").lean() as {messageId?: string; threadId?: string}[];
  const threadIds = uniq(stored.map(message => message.threadId).filter(Boolean));
  const roleThreadIds = threadIds.length === 0
    ? new Set<string>()
    : new Set((await inboxThreadModel.distinct("_id", {_id: {$in: threadIds}, tenantSlug, roleType})).map(threadId => String(threadId)));
  return new Set(stored.filter(message => roleThreadIds.has(message.threadId)).map(message => message.messageId));
}

async function countAlreadyInNgx(tenantSlug: string, roleType: string, messageIds: string[]): Promise<number> {
  const batches = chunk(uniq(messageIds), ALREADY_IN_NGX_BATCH);
  return batches.reduce<Promise<number>>(async (previous, batch) => {
    const total = await previous;
    const held = await messageIdsHeldByRole(tenantSlug, roleType, batch);
    return total + held.size;
  }, Promise.resolve(0));
}

async function committeeRole(roleType: string): Promise<{role: CommitteeMember | null; readerIds: string[]}> {
  const committeeConfigDocument = await config.queryKey(ConfigKey.COMMITTEE);
  const committeeConfig: CommitteeConfig = committeeConfigDocument?.value;
  const rolesByType = committeeRolesByType(committeeConfig?.roles ?? []);
  const role = rolesByType.get(roleType) ?? null;
  const readerIds = role
    ? uniq(notifiedRecipientsForRole(role, rolesByType).map(recipient => recipient.memberId).filter((memberId): memberId is string => Boolean(memberId)))
    : [];
  return {role, readerIds};
}

export async function createInboxImport(request: InboxImportRequest, memberId: string | null): Promise<InboxImport> {
  const at = now();
  const created = await inboxImportModel.create({
    tenantSlug: defaultTenantSlug(),
    roleType: request.roleType,
    source: {host: request.host.trim(), port: request.port, secure: request.secure, username: request.username.trim()},
    passwordEncrypted: encryptInboxRefreshToken(request.password),
    status: InboxImportStatus.REHEARSING,
    folders: [],
    totals: importTotals([]),
    currentFolderPath: null,
    createdAt: at,
    createdByMemberId: memberId,
    updatedAt: at,
    rehearsedAt: null,
    startedAt: null,
    finishedAt: null,
    error: null,
    lastErrors: []
  });
  const id = created.id ?? String(created._id);
  void rehearseInboxImport(id);
  return inboxImportView(created.toObject() as unknown as InboxImport);
}

export async function rehearseInboxImport(id: string, password?: string | null): Promise<void> {
  if (password) {
    await saveImport(id, {passwordEncrypted: encryptInboxRefreshToken(password), status: InboxImportStatus.REHEARSING, error: null});
  } else {
    await saveImport(id, {status: InboxImportStatus.REHEARSING, error: null});
  }
  const existing = await loadImport(id);
  if (!existing?.passwordEncrypted) {
    await saveImport(id, {status: InboxImportStatus.FAILED, error: "Enter the old mailbox password to rehearse the import"});
  } else if (!workingImports.has(id)) {
    workingImports.add(id);
    try {
      const previousByPath = new Map(existing.folders.map(folder => [folder.path, folder]));
      const folders = await withImportClient(existing.source, decryptInboxRefreshToken(existing.passwordEncrypted), async client => {
        const listed = await listSourceFolders(client);
        return listed.reduce<Promise<InboxImportFolderPlan[]>>(async (previousPromise, folder) => {
          const planned = await previousPromise;
          const previous = previousByPath.get(folder.path);
          await saveImport(id, {currentFolderPath: folder.path});
          const summary = folder.noSelect || folder.messageCount === 0 ? {messageIds: [], sizeBytes: 0} : await sourceFolderSummary(client, folder.path);
          const plan = folderPlan({...folder, sizeBytes: summary.sizeBytes}, previous?.action, previous);
          return [...planned, {...plan, alreadyInNgx: await countAlreadyInNgx(existing.tenantSlug, existing.roleType, summary.messageIds)}];
        }, Promise.resolve([]));
      });
      await saveImport(id, {status: InboxImportStatus.REHEARSED, folders, totals: importTotals(folders), rehearsedAt: now(), currentFolderPath: null, error: null});
      debugLog(`rehearsed import ${id}: ${folders.length} folders`);
    } catch (error) {
      debugLog(`rehearsal of import ${id} failed: ${(error as Error).message}`);
      await saveImport(id, {status: InboxImportStatus.FAILED, error: friendlyImportError(error), currentFolderPath: null});
    } finally {
      workingImports.delete(id);
    }
  }
}

export async function startInboxImport(id: string, changes: InboxImportFolderActionChange[], password?: string | null): Promise<InboxImport> {
  const existing = await loadImport(id);
  if (!existing) {
    throw new Error("Import not found");
  } else if (INBOX_IMPORT_ACTIVE_STATUSES.includes(existing.status)) {
    throw new Error("This import is already working");
  } else if (!password && !existing.passwordEncrypted) {
    throw new Error("Enter the old mailbox password to run the import");
  } else if (existing.folders.length === 0) {
    throw new Error("Rehearse the import first so the folders are known");
  } else {
    const folders = foldersWithActions(existing.folders, changes);
    await saveImport(id, {
      ...(password ? {passwordEncrypted: encryptInboxRefreshToken(password)} : {}),
      folders,
      totals: importTotals(folders),
      status: InboxImportStatus.RUNNING,
      startedAt: now(),
      finishedAt: null,
      error: null
    });
    void runInboxImport(id);
    return inboxImportView(await loadImport(id));
  }
}

export async function stopInboxImport(id: string): Promise<InboxImport> {
  await inboxImportModel.updateOne({_id: id, status: InboxImportStatus.RUNNING}, {$set: {status: InboxImportStatus.STOPPING, updatedAt: now()}});
  return inboxImportView(await loadImport(id));
}

function destinationMailbox(folder: InboxImportFolderPlan, folderId: string | null): MailClientMailbox {
  if (folder.action === InboxImportFolderAction.INBOX) {
    return {name: "INBOX", folder: InboxThreadFolder.INBOX, userFolderId: null};
  } else if (folder.action === InboxImportFolderAction.SENT) {
    return {name: "Sent", folder: InboxThreadFolder.SENT, userFolderId: null};
  } else if (folder.action === InboxImportFolderAction.DRAFTS) {
    return {name: "Drafts", folder: InboxThreadFolder.DRAFTS, userFolderId: null};
  } else {
    return {name: folder.destinationPath ?? folder.path, folder: null, userFolderId: folderId};
  }
}

async function importSourceMessage(id: string, tenantSlug: string, role: CommitteeMember, mailbox: MailClientMailbox, message: InboxImportSourceMessage, readerIds: string[]): Promise<InboxImportMessageOutcome> {
  if (!message.source || message.source.length === 0) {
    return {outcome: InboxImportOutcome.SKIPPED, error: null};
  } else {
    const {raw, messageId} = sourceWithMessageId(message.source);
    const alreadyStored = await messageIdsHeldByRole(tenantSlug, role.type, [messageId]);
    if (alreadyStored.has(messageId)) {
      return {outcome: InboxImportOutcome.SKIPPED, error: null};
    } else {
      try {
        await storeMailClientRfc822(role, mailbox, raw, {flags: message.flags, readByMemberIds: readerIds, importId: id, quiet: true, sendingMemberName: null});
        return {outcome: InboxImportOutcome.COPIED, error: null};
      } catch (error) {
        return {outcome: InboxImportOutcome.FAILED, error: `${mailbox.name} message ${message.uid}: ${(error as Error).message}`};
      }
    }
  }
}

async function stopRequested(id: string): Promise<boolean> {
  const current = await inboxImportModel.findById(id).select("status").lean() as {status?: InboxImportStatus} | null;
  return current?.status !== InboxImportStatus.RUNNING;
}

export async function runInboxImport(id: string): Promise<void> {
  if (workingImports.has(id)) {
    debugLog(`import ${id} is already running in this process`);
  } else {
    workingImports.add(id);
    const state: {document: InboxImport | null; stopped: boolean} = {document: null, stopped: false};
    try {
      const loaded = await loadImport(id);
      state.document = loaded;
      const {role, readerIds} = await committeeRole(loaded.roleType);
      if (!role?.email) {
        throw new Error("The committee role for this import no longer exists or has no email address");
      } else {
        const readers = uniq([...readerIds, loaded.createdByMemberId].filter(Boolean));
        const password = decryptInboxRefreshToken(loaded.passwordEncrypted);
        await withImportClient(loaded.source, password, async client => {
          const listed = new Map((await listSourceFolders(client)).map(folder => [folder.path, folder]));
          const refreshed = loaded.folders.map(folder => listed.has(folder.path) ? folderPlan({...listed.get(folder.path), sizeBytes: folder.sizeBytes}, folder.action, folder) : folder);
          state.document = {...loaded, folders: refreshed};
          await saveImport(id, {folders: refreshed, totals: importTotals(refreshed)});
          await refreshed
            .filter(folder => folder.action !== InboxImportFolderAction.SKIP && !folder.noSelect && listed.has(folder.path))
            .reduce<Promise<void>>(async (previous, folder) => {
              await previous;
              if (!state.stopped) {
                const folderId = folder.action === InboxImportFolderAction.FOLDER
                  ? await ensureFolderPath(loaded.tenantSlug, inboxFolderPathSegments(folder.destinationPath ?? folder.path), {roleType: loaded.roleType, importId: id, createdByMemberId: loaded.createdByMemberId})
                  : null;
                const mailbox = destinationMailbox(folder, folderId);
                await saveImport(id, {currentFolderPath: folder.path});
                const counter = {sinceSave: 0};
                const completed = await copySourceFolder(client, folder.path, folder.lastUid, folder.failedUids ?? [], async message => {
                  const result = await importSourceMessage(id, loaded.tenantSlug, role, mailbox, message, readers);
                  const folders = state.document.folders.map(item => item.path === folder.path ? folderAfterMessage(item, message.uid, result.outcome) : item);
                  const lastErrors = result.error ? errorsWith(state.document.lastErrors ?? [], result.error) : state.document.lastErrors ?? [];
                  state.document = {...state.document, folders, lastErrors};
                  counter.sinceSave = counter.sinceSave + 1;
                  if (counter.sinceSave >= PROGRESS_SAVE_EVERY || result.error) {
                    counter.sinceSave = 0;
                    await saveImport(id, {folders, totals: importTotals(folders), lastErrors});
                  }
                }, () => stopRequested(id));
                await saveImport(id, {folders: state.document.folders, totals: importTotals(state.document.folders), lastErrors: state.document.lastErrors ?? []});
                state.stopped = !completed;
              }
            }, Promise.resolve());
        });
        await saveImport(id, {
          status: state.stopped ? InboxImportStatus.STOPPED : InboxImportStatus.COMPLETED,
          passwordEncrypted: null,
          finishedAt: now(),
          currentFolderPath: null
        });
        debugLog(`import ${id} ${state.stopped ? "stopped" : "completed"}`);
      }
    } catch (error) {
      debugLog(`import ${id} failed: ${(error as Error).message}`);
      await saveImport(id, {status: InboxImportStatus.FAILED, error: friendlyImportError(error), passwordEncrypted: null, finishedAt: now(), currentFolderPath: null});
    } finally {
      workingImports.delete(id);
    }
  }
}

export async function removeInboxImport(id: string): Promise<InboxImport> {
  const existing = await loadImport(id);
  if (!existing) {
    throw new Error("Import not found");
  } else if (existing.status === InboxImportStatus.RUNNING || existing.status === InboxImportStatus.STOPPING) {
    throw new Error("Stop the import before removing what it copied");
  } else {
    await saveImport(id, {status: InboxImportStatus.REMOVING, error: null});
    try {
      const messages = await inboxMessageModel.find({importId: id}).select("threadId").lean() as {threadId?: string}[];
      const threadIds = uniq(messages.map(message => message.threadId).filter(Boolean));
      await inboxMessageModel.deleteMany({importId: id});
      const emptyThreadIds = await threadIds.reduce<Promise<string[]>>(async (previous, threadId) => {
        const empty = await previous;
        const remaining = await inboxMessageModel.find({threadId}).select("messageId receivedAt sentAt direction").lean() as InboxMessage[];
        const summary = threadSummaryFromMessages(remaining);
        if (summary) {
          await inboxThreadModel.updateOne({_id: threadId}, {$set: summary});
        }
        return summary ? empty : [...empty, threadId];
      }, Promise.resolve([]));
      await chunk(emptyThreadIds, ALREADY_IN_NGX_BATCH).reduce<Promise<void>>(async (previous, batch) => {
        await previous;
        await inboxThreadModel.deleteMany({_id: {$in: batch}});
      }, Promise.resolve());
      await removeEmptyImportFolders(existing.tenantSlug, id);
      const folders = existing.folders.map(folder => ({...folder, copied: 0, skipped: 0, failed: 0, lastUid: 0, failedUids: []}));
      await saveImport(id, {status: InboxImportStatus.REMOVED, passwordEncrypted: null, folders, totals: importTotals(folders), lastErrors: [], finishedAt: now()});
      debugLog(`removed import ${id}: ${messages.length} messages, ${emptyThreadIds.length} conversations`);
    } catch (error) {
      await saveImport(id, {status: InboxImportStatus.FAILED, error: `Removing the import failed: ${(error as Error).message}`});
    }
    return inboxImportView(await loadImport(id));
  }
}

async function removeEmptyImportFolders(tenantSlug: string, id: string): Promise<void> {
  const stored = await inboxFolderModel.find({tenantSlug}).select("_id name sortIndex parentId roleType importId").lean() as InboxUserFolder[];
  const nodes = folderTreeNodes(stored);
  const deepestFirst = stored
    .filter(folder => folder.importId === id)
    .map(folder => storedFolderId(folder))
    .sort((first, second) => inboxFolderAncestorIds(second, nodes).length - inboxFolderAncestorIds(first, nodes).length);
  await deepestFirst.reduce<Promise<void>>(async (previous, folderId) => {
    await previous;
    const threads = await inboxThreadModel.countDocuments({userFolderId: folderId});
    const children = await inboxFolderModel.countDocuments({tenantSlug, parentId: folderId});
    if (threads === 0 && children === 0) {
      await inboxFolderModel.deleteOne({_id: folderId, tenantSlug});
    }
  }, Promise.resolve());
}

export async function resumeInboxImports(): Promise<void> {
  const unfinished = await inboxImportModel.find({tenantSlug: defaultTenantSlug(), status: {$in: INBOX_IMPORT_ACTIVE_STATUSES}}).lean() as unknown as InboxImport[];
  await unfinished.reduce<Promise<void>>(async (previous, item) => {
    await previous;
    const id = documentId(item);
    debugLog(`resuming import ${id} from ${item.status}`);
    if (item.status === InboxImportStatus.RUNNING) {
      void runInboxImport(id);
    } else if (item.status === InboxImportStatus.REHEARSING) {
      void rehearseInboxImport(id);
    } else if (item.status === InboxImportStatus.STOPPING) {
      await saveImport(id, {status: InboxImportStatus.STOPPED, passwordEncrypted: null, currentFolderPath: null});
    } else if (item.status === InboxImportStatus.REMOVING) {
      await saveImport(id, {status: InboxImportStatus.STOPPED});
      void removeInboxImport(id);
    }
  }, Promise.resolve());
}
