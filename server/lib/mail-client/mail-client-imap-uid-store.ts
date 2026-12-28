import { ClientSession, Db, MongoClient, ObjectId } from "mongodb";
import { chunk, groupBy, isArray, uniq, uniqBy } from "es-toolkit/compat";
import debug from "debug";
import { envConfig } from "../env-config/env-config";
import { defaultTenantSlug } from "../inbox/inbox-aliases";
import { pluraliseWithCount } from "../shared/string-utils";
import { ConfigKey } from "../../../projects/ngx-ramblers/src/app/models/config.model";
import { CommitteeConfig } from "../../../projects/ngx-ramblers/src/app/models/committee.model";
import { foldersExcludedFromInboxList, foldersExcludedFromLiveMatch, InboxMessage, InboxMessageDirection, InboxThread, InboxThreadFolder, InboxUserFolder } from "../../../projects/ngx-ramblers/src/app/models/inbox.model";
import { CONFIG_COLLECTION, INBOX_FOLDERS_COLLECTION, INBOX_MESSAGES_COLLECTION, INBOX_THREADS_COLLECTION } from "../mongo/migrations/shared/collection-names";
import { IMAP_SHARED_FOLDER_ROLE, ImapUidSyncOptions, MailClientUidCounter, MailClientUidLocatedMessage, MailClientUidMailbox, MailClientUidMailboxChange, MailClientUidMailboxRecord, MailClientUidMembership, MailClientUidState, MailClientUidThreadPlan } from "./mail-client-imap-uid.model";

const debugLog = debug(envConfig.logNamespace("mail-client:imap-uid"));

export const IMAP_UID_MAILBOXES_COLLECTION = "mailClientImapMailboxes";
export const IMAP_UID_MEMBERSHIPS_COLLECTION = "mailClientImapMemberships";
export const IMAP_UID_COUNTERS_COLLECTION = "mailClientImapCounters";
const MAX_IMAP_UID = 4294967295;
const IMAP_UID_WRITE_CONFLICT_ATTEMPTS = 3;
const IMAP_UID_SYNC_BATCH_SIZE = 100;
const IMAP_UID_CHECK_BATCH_SIZE = 500;
const IMAP_UID_THREAD_PROJECTION = {tenantSlug: 1, roleType: 1, folder: 1, userFolderId: 1};
const IMAP_UID_MESSAGE_PROJECTION = {direction: 1, autoReply: 1, importId: 1, threadId: 1};
const BUMP_UNCHANGED_MAILBOXES: ImapUidSyncOptions = {bumpUnchangedMailboxes: true};
const CHANGED_MAILBOXES_ONLY: ImapUidSyncOptions = {bumpUnchangedMailboxes: false};

export function imapMailboxKey(mailbox: MailClientUidMailbox): string {
  return JSON.stringify([mailbox.tenantSlug, mailbox.roleType, mailbox.userFolderId ? null : mailbox.folder, mailbox.userFolderId]);
}

function threadIdValues(threadId: string): (string | ObjectId)[] {
  return ObjectId.isValid(threadId) ? [threadId, new ObjectId(threadId)] : [threadId];
}

export function userFolderMailboxKeyIsStale(mailboxKey: string): boolean {
  const parsed = JSON.parse(mailboxKey) as unknown;
  if (!isArray(parsed) || parsed.length < 4) {
    return false;
  } else {
    return Boolean(parsed[3]) && parsed[1] !== IMAP_SHARED_FOLDER_ROLE;
  }
}

export function imapMessageMailboxes(thread: InboxThread, message: InboxMessage): MailClientUidMailbox[] {
  const scope = {tenantSlug: thread.tenantSlug, roleType: thread.roleType};
  const folder = thread.folder ?? InboxThreadFolder.INBOX;
  const sentMessage = message.direction === InboxMessageDirection.OUTBOUND && !message.autoReply && !message.importId;
  const location: MailClientUidMailbox[] = folder === InboxThreadFolder.SENT && !sentMessage ? [] : foldersExcludedFromInboxList().includes(folder)
    ? [{...scope, folder, userFolderId: null}]
    : thread.userFolderId
      ? [{tenantSlug: thread.tenantSlug, roleType: IMAP_SHARED_FOLDER_ROLE, folder: null, userFolderId: thread.userFolderId}]
      : [{...scope, folder: InboxThreadFolder.INBOX, userFolderId: null}];
  const inSent = !foldersExcludedFromLiveMatch().includes(folder) && sentMessage;
  return inSent && folder !== InboxThreadFolder.SENT ? location.concat({...scope, folder: InboxThreadFolder.SENT, userFolderId: null}) : location;
}

export async function imapUidState(db: Db, mailbox: MailClientUidMailbox): Promise<MailClientUidState> {
  const state = await imapUidMailboxState(db, mailbox);
  return {uidValidity: state?.uidValidity ?? 1, uidNext: state?.uidNext ?? 1};
}

export async function imapUidMailboxState(db: Db, mailbox: MailClientUidMailbox): Promise<MailClientUidMailboxRecord | null> {
  return db.collection<MailClientUidMailboxRecord>(IMAP_UID_MAILBOXES_COLLECTION).findOne({_id: imapMailboxKey(mailbox)});
}

export async function imapUidMemberships(db: Db, mailbox: MailClientUidMailbox, messageIds: string[] | null = null): Promise<MailClientUidMembership[]> {
  return db.collection<MailClientUidMembership>(IMAP_UID_MEMBERSHIPS_COLLECTION)
    .find({mailboxKey: imapMailboxKey(mailbox), active: true, ...(messageIds ? {messageId: {$in: messageIds}} : {})}).sort({uid: 1}).toArray();
}

export async function imapUidExpungedMessageIds(db: Db, mailbox: MailClientUidMailbox, messageIds: string[]): Promise<string[]> {
  const expunged = await db.collection<MailClientUidMembership>(IMAP_UID_MEMBERSHIPS_COLLECTION)
    .find({mailboxKey: imapMailboxKey(mailbox), messageId: {$in: messageIds}, active: false, expunged: true}, {projection: {messageId: 1}}).toArray();
  return expunged.map(entry => entry.messageId);
}

async function lockMailbox(db: Db, session: ClientSession, mailbox: MailClientUidMailbox): Promise<MailClientUidMailboxRecord> {
  const key = imapMailboxKey(mailbox);
  const collection = db.collection<MailClientUidMailboxRecord>(IMAP_UID_MAILBOXES_COLLECTION);
  const existing = await collection.findOne({_id: key}, {session});
  if (existing) {
    return collection.findOneAndUpdate({_id: key}, {$inc: {revision: 1}}, {session, returnDocument: "after"});
  } else {
    const counter = await db.collection<MailClientUidCounter>(IMAP_UID_COUNTERS_COLLECTION).findOneAndUpdate(
      {_id: "uid-validity"}, {$inc: {value: 1}}, {session, upsert: true, returnDocument: "after"}
    );
    const uidValidity = counter.value + 1;
    if (uidValidity > MAX_IMAP_UID) {
      throw new Error("IMAP UIDVALIDITY space exhausted");
    } else {
      const state = {_id: key, ...mailbox, uidValidity, uidNext: 1, revision: 1};
      await collection.insertOne(state, {session});
      return state;
    }
  }
}

function threadUidPlan(thread: InboxThread | undefined, threadId: string, messages: InboxMessage[], threadMemberships: MailClientUidMembership[]): MailClientUidThreadPlan {
  const located: MailClientUidLocatedMessage[] = thread
    ? messages.flatMap(message => imapMessageMailboxes(thread, message).map(mailbox => ({mailbox, mailboxKey: imapMailboxKey(mailbox), threadId, messageId: String(message["_id"])})))
    : [];
  const locatedMailboxKeys = new Set(located.map(entry => entry.mailboxKey));
  const expungedEntries = threadMemberships.filter(entry => !entry.active && entry.expunged);
  const expunged = new Set(expungedEntries.filter(entry => locatedMailboxKeys.has(entry.mailboxKey)).map(entry => `${entry.mailboxKey}:${entry.messageId}`));
  return {
    leftMailboxIds: expungedEntries.filter(entry => !locatedMailboxKeys.has(entry.mailboxKey)).map(entry => entry._id),
    previous: threadMemberships.filter(entry => entry.active),
    desired: located.filter(entry => !expunged.has(`${entry.mailboxKey}:${entry.messageId}`))
  };
}

export function imapUidMailboxChanges(plans: MailClientUidThreadPlan[], existingStates: Map<string, MailClientUidMailboxRecord>, options: ImapUidSyncOptions): MailClientUidMailboxChange[] {
  const changes = new Map<string, MailClientUidMailboxChange>();
  plans.forEach(plan => {
    const mailboxKeys = [...new Set([...plan.previous.map(entry => entry.mailboxKey), ...plan.desired.map(entry => entry.mailboxKey)])].sort();
    mailboxKeys.forEach(mailboxKey => {
      const wanted = plan.desired.filter(entry => entry.mailboxKey === mailboxKey);
      const active = plan.previous.filter(entry => entry.mailboxKey === mailboxKey);
      const removed = active.filter(entry => !wanted.some(item => item.messageId === entry.messageId));
      const additions = wanted.filter(item => !active.some(entry => entry.messageId === item.messageId));
      const change = changes.get(mailboxKey) ?? {mailboxKey, mailbox: null, removedIds: [], additions: [], touched: false};
      changes.set(mailboxKey, {
        mailboxKey,
        mailbox: change.mailbox ?? wanted[0]?.mailbox ?? null,
        removedIds: change.removedIds.concat(removed.map(entry => entry._id)),
        additions: change.additions.concat(additions),
        touched: change.touched || options.bumpUnchangedMailboxes || removed.length > 0 || additions.length > 0
      });
    });
  });
  return [...changes.values()]
    .map(change => ({...change, mailbox: change.mailbox ?? existingStates.get(change.mailboxKey) ?? null}))
    .filter(change => change.mailbox && change.touched)
    .sort((left, right) => left.mailboxKey.localeCompare(right.mailboxKey));
}

async function applyMailboxChange(db: Db, session: ClientSession, change: MailClientUidMailboxChange): Promise<void> {
  const memberships = db.collection<MailClientUidMembership>(IMAP_UID_MEMBERSHIPS_COLLECTION);
  const state = await lockMailbox(db, session, change.mailbox);
  if (change.removedIds.length) {
    await memberships.updateMany({_id: {$in: change.removedIds}}, {$set: {active: false}}, {session});
  }
  if (state.uidNext + change.additions.length > MAX_IMAP_UID) {
    throw new Error("IMAP mailbox UID space exhausted");
  } else if (change.additions.length) {
    await memberships.insertMany(change.additions.map((item, index) => ({
      _id: JSON.stringify([change.mailboxKey, state.uidNext + index]),
      mailboxKey: change.mailboxKey,
      threadId: item.threadId,
      messageId: item.messageId,
      uid: state.uidNext + index,
      active: true
    })), {session});
    await db.collection<MailClientUidMailboxRecord>(IMAP_UID_MAILBOXES_COLLECTION).updateOne(
      {_id: change.mailboxKey}, {$inc: {uidNext: change.additions.length}}, {session}
    );
  }
}

async function synchroniseThreads(db: Db, session: ClientSession, threadIds: string[], options: ImapUidSyncOptions): Promise<void> {
  await db.collection<MailClientUidCounter>(IMAP_UID_COUNTERS_COLLECTION).bulkWrite(
    threadIds.map(threadId => ({updateOne: {filter: {_id: `thread:${threadId}`}, update: {$inc: {value: 1}}, upsert: true}})), {session}
  );
  const identities = threadIds.flatMap(threadIdValues);
  const threads = await db.collection(INBOX_THREADS_COLLECTION).find({_id: {$in: identities}} as never, {session, projection: IMAP_UID_THREAD_PROJECTION}).toArray() as unknown as InboxThread[];
  const threadsById = new Map(threads.map(thread => [String(thread["_id"]), thread]));
  const presentIdentities = threads.flatMap(thread => threadIdValues(String(thread["_id"])));
  const messages = presentIdentities.length
    ? await db.collection(INBOX_MESSAGES_COLLECTION).find({threadId: {$in: presentIdentities}}, {session, projection: IMAP_UID_MESSAGE_PROJECTION}).sort({receivedAt: 1, sentAt: 1, _id: 1}).toArray() as unknown as InboxMessage[]
    : [];
  const memberships = db.collection<MailClientUidMembership>(IMAP_UID_MEMBERSHIPS_COLLECTION);
  const allMemberships = await memberships.find({threadId: {$in: [...new Set(identities.map(String))]}}, {session}).toArray();
  const plans = threadIds.map(threadId => threadUidPlan(
    threadsById.get(threadId),
    threadId,
    messages.filter(message => String(message.threadId) === threadId),
    allMemberships.filter(entry => String(entry.threadId) === threadId)
  ));
  const leftMailboxIds = plans.flatMap(plan => plan.leftMailboxIds);
  if (leftMailboxIds.length) {
    await memberships.updateMany({_id: {$in: leftMailboxIds}}, {$unset: {expunged: 1}}, {session});
  }
  const mailboxKeys = [...new Set(plans.flatMap(plan => [...plan.previous, ...plan.desired].map(entry => entry.mailboxKey)))];
  const existingStates = mailboxKeys.length
    ? await db.collection<MailClientUidMailboxRecord>(IMAP_UID_MAILBOXES_COLLECTION).find({_id: {$in: mailboxKeys}}, {session}).toArray()
    : [];
  const changes = imapUidMailboxChanges(plans, new Map(existingStates.map(state => [state._id, state])), options);
  for (const change of changes) {
    await applyMailboxChange(db, session, change);
  }
}

export function imapUidWriteConflict(error: unknown): boolean {
  const codeName = (error as {codeName?: string})?.codeName ?? "";
  const message = (error as Error)?.message ?? "";
  return codeName === "WriteConflict" || message.includes("Write conflict");
}

async function synchroniseThreadsWithRetry(db: Db, client: MongoClient, threadIds: string[], options: ImapUidSyncOptions): Promise<boolean> {
  const progress = {attempt: 0, completed: false, synchronised: false};
  const attempts = Array.from({length: IMAP_UID_WRITE_CONFLICT_ATTEMPTS}, (_, index) => index);
  await attempts.reduce(async (previous, index) => {
    await previous;
    if (progress.completed) {
      return;
    } else {
      progress.attempt = index + 1;
      const session = client.startSession();
      try {
        await session.withTransaction(async () => synchroniseThreads(db, session, threadIds, options));
        progress.completed = true;
        progress.synchronised = true;
      } catch (error) {
        const lastAttempt = progress.attempt === IMAP_UID_WRITE_CONFLICT_ATTEMPTS;
        if (lastAttempt || !imapUidWriteConflict(error)) {
          debugLog("failed to synchronise IMAP UIDs for", pluraliseWithCount(threadIds.length, "thread"), "starting", threadIds[0], (error as Error).message);
          progress.completed = true;
        }
      } finally {
        await session.endSession();
      }
    }
  }, Promise.resolve());
  return progress.synchronised;
}

export async function synchroniseImapThreadUids(db: Db, client: MongoClient, threadIds: string[], options: ImapUidSyncOptions = BUMP_UNCHANGED_MAILBOXES): Promise<void> {
  const uniqueThreadIds = [...new Set(threadIds)].filter(Boolean).sort();
  const batches = chunk(uniqueThreadIds, IMAP_UID_SYNC_BATCH_SIZE);
  for (const batch of batches) {
    const synchronised = await synchroniseThreadsWithRetry(db, client, batch, options);
    if (!synchronised && batch.length > 1) {
      for (const threadId of batch) {
        await synchroniseThreadsWithRetry(db, client, [threadId], options);
      }
    }
  }
}

export async function threadsNeedingUidChanges(db: Db, threadIds: string[]): Promise<string[]> {
  const identities = threadIds.flatMap(threadIdValues);
  const [threads, messages, memberships] = await Promise.all([
    db.collection(INBOX_THREADS_COLLECTION).find({_id: {$in: identities}} as never, {projection: IMAP_UID_THREAD_PROJECTION}).toArray() as unknown as Promise<InboxThread[]>,
    db.collection(INBOX_MESSAGES_COLLECTION).find({threadId: {$in: identities}}, {projection: IMAP_UID_MESSAGE_PROJECTION}).toArray() as unknown as Promise<InboxMessage[]>,
    db.collection<MailClientUidMembership>(IMAP_UID_MEMBERSHIPS_COLLECTION).find({threadId: {$in: uniq(identities.map(String))}}).toArray()
  ]);
  const threadsById = new Map(threads.map(thread => [String(thread["_id"]), thread]));
  const messagesByThread = groupBy(messages, message => String(message.threadId));
  const membershipsByThread = groupBy(memberships, membership => String(membership.threadId));
  return threadIds.filter(threadId => {
    const thread = threadsById.get(threadId);
    const plan = threadUidPlan(thread, threadId, thread ? messagesByThread[threadId] ?? [] : [], membershipsByThread[threadId] ?? []);
    const listed = new Set(plan.previous.map(entry => `${entry.mailboxKey}:${entry.messageId}`));
    const wanted = new Set(plan.desired.map(entry => `${entry.mailboxKey}:${entry.messageId}`));
    return plan.leftMailboxIds.length > 0 || listed.size !== wanted.size || [...wanted].some(key => !listed.has(key));
  });
}

async function createMissingMailboxes(db: Db, client: MongoClient, mailboxes: MailClientUidMailbox[]): Promise<void> {
  const existing = await db.collection<MailClientUidMailboxRecord>(IMAP_UID_MAILBOXES_COLLECTION).find({}, {projection: {_id: 1}}).toArray();
  const existingKeys = new Set(existing.map(state => state._id));
  const missing = uniqBy(mailboxes, imapMailboxKey).filter(mailbox => !existingKeys.has(imapMailboxKey(mailbox)));
  if (missing.length > 0) {
    const session = client.startSession();
    try {
      await session.withTransaction(async () => missing.reduce<Promise<void>>(async (previous, mailbox) => {
        await previous;
        await lockMailbox(db, session, mailbox);
      }, Promise.resolve()));
    } finally {
      await session.endSession();
    }
  }
}

export async function bootstrapImapUids(db: Db, client: MongoClient): Promise<void> {
  await db.collection(IMAP_UID_MEMBERSHIPS_COLLECTION).createIndex({mailboxKey: 1, uid: 1}, {unique: true});
  await db.collection(IMAP_UID_MEMBERSHIPS_COLLECTION).createIndex({mailboxKey: 1, messageId: 1}, {unique: true, partialFilterExpression: {active: true}});
  await db.collection(IMAP_UID_MEMBERSHIPS_COLLECTION).createIndex({threadId: 1, active: 1});
  const threads = await db.collection(INBOX_THREADS_COLLECTION).find({}).project({_id: 1, tenantSlug: 1, roleType: 1, userFolderId: 1}).toArray();
  const prior = await db.collection<MailClientUidMembership>(IMAP_UID_MEMBERSHIPS_COLLECTION).find({active: true}).project({threadId: 1, mailboxKey: 1}).toArray();
  const folders = await db.collection(INBOX_FOLDERS_COLLECTION).find({}).toArray() as unknown as InboxUserFolder[];
  const committee = await db.collection(CONFIG_COLLECTION).findOne({key: ConfigKey.COMMITTEE});
  const roles = (committee?.value as CommitteeConfig)?.roles ?? [];
  const tenants = [...new Set([defaultTenantSlug(), ...threads.map(thread => thread.tenantSlug as string)])];
  const scopes = threads.map(thread => ({tenantSlug: thread.tenantSlug as string, roleType: thread.roleType as string})).concat(tenants.flatMap(tenantSlug => roles.map(role => ({tenantSlug, roleType: role.type}))));
  const uniqueScopes = uniqBy(scopes, scope => JSON.stringify([scope.tenantSlug, scope.roleType]));
  const systemFolders = [InboxThreadFolder.INBOX, InboxThreadFolder.SENT, InboxThreadFolder.DRAFTS, InboxThreadFolder.JUNK, InboxThreadFolder.DELETED];
  await createMissingMailboxes(db, client, [
    ...uniqueScopes.flatMap(scope => systemFolders.map(folder => ({tenantSlug: scope.tenantSlug, roleType: scope.roleType, folder, userFolderId: null}))),
    ...folders.map(folder => ({tenantSlug: folder.tenantSlug, roleType: IMAP_SHARED_FOLDER_ROLE, folder: null, userFolderId: String(folder.id ?? folder["_id"])}))
  ]);
  const filedThreadIds = threads.filter(thread => thread.userFolderId).map(thread => String(thread._id));
  const staleFolderThreadIds = prior.filter(entry => userFolderMailboxKeyIsStale(entry.mailboxKey)).map(entry => entry.threadId);
  const checkedThreadIds = uniq([...filedThreadIds, ...staleFolderThreadIds, ...threads.map(thread => String(thread._id)), ...prior.map(entry => entry.threadId)]).filter(Boolean);
  const changedThreadIds = await chunk(checkedThreadIds, IMAP_UID_CHECK_BATCH_SIZE).reduce<Promise<string[]>>(async (previous, batch) => {
    const found = await previous;
    return found.concat(await threadsNeedingUidChanges(db, batch));
  }, Promise.resolve([]));
  const changed = new Set(changedThreadIds);
  await synchroniseImapThreadUids(db, client, [...filedThreadIds, ...staleFolderThreadIds].filter(threadId => changed.has(threadId)), CHANGED_MAILBOXES_ONLY);
  await synchroniseImapThreadUids(db, client, changedThreadIds, CHANGED_MAILBOXES_ONLY);
}
