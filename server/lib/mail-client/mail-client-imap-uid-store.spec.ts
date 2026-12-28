import expect from "expect";
import { after, afterEach, before, beforeEach, describe, it } from "mocha";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import mongoose, { Connection, Model } from "mongoose";
import { Db, MongoClient, ObjectId } from "mongodb";
import { ConfigKey } from "../../../projects/ngx-ramblers/src/app/models/config.model";
import { InboxMessage, InboxMessageDirection, InboxThread, InboxThreadFolder } from "../../../projects/ngx-ramblers/src/app/models/inbox.model";
import { inboxMessage } from "../mongo/models/inbox-message";
import { inboxThread } from "../mongo/models/inbox-thread";
import { bootstrapImapUids, imapMailboxKey, imapMessageMailboxes, imapUidMailboxChanges, imapUidMemberships, imapUidState, IMAP_UID_MEMBERSHIPS_COLLECTION, imapUidWriteConflict, synchroniseImapThreadUids, threadsNeedingUidChanges, userFolderMailboxKeyIsStale } from "./mail-client-imap-uid-store";
import { IMAP_SHARED_FOLDER_ROLE, MailClientUidMailbox } from "./mail-client-imap-uid.model";
import { withImapUidBulkWrites } from "./mail-client-imap-uid-hooks";

const inbox: MailClientUidMailbox = {tenantSlug: "example", roleType: "chair", folder: InboxThreadFolder.INBOX, userFolderId: null};
const threadId = new ObjectId();
const messageId = new ObjectId();
const thread: InboxThread = {
  tenantSlug: inbox.tenantSlug,
  roleType: inbox.roleType,
  folder: InboxThreadFolder.INBOX,
  userFolderId: null,
  externalAddress: {email: "alex.reed@example.com"},
  subject: "Hillside Park",
  firstSeenAt: 1,
  lastSeenAt: 1,
  lastDirection: InboxMessageDirection.INBOUND
} as InboxThread;
const message: InboxMessage = {
  threadId: String(threadId),
  direction: InboxMessageDirection.INBOUND,
  messageId: "<walk@example.com>",
  from: {email: "alex.reed@example.com"},
  to: [],
  cc: [],
  externalSource: "test",
  receivedAt: 1
} as unknown as InboxMessage;

describe("IMAP UID write conflict detection", () => {
  it("recognises a Mongo write conflict from the message and code name", () => {
    expect(imapUidWriteConflict({codeName: "WriteConflict", message: "transient"})).toBe(true);
    expect(imapUidWriteConflict(new Error("Write conflict during plan execution and yielding is disabled."))).toBe(true);
    expect(imapUidWriteConflict(new Error("connection timed out"))).toBe(false);
  });
});

describe("IMAP UID mailbox changes for a batch of conversations", () => {
  const inboxKey = imapMailboxKey(inbox);
  const secretary = {...inbox, roleType: "secretary"};
  const secretaryKey = imapMailboxKey(secretary);
  const membership = (id: string, thread: string, mailboxKey: string) => ({_id: id, mailboxKey, threadId: thread, messageId: `message-${thread}`, uid: 1, active: true});
  const located = (thread: string) => ({mailbox: secretary, mailboxKey: secretaryKey, threadId: thread, messageId: `message-${thread}`});

  it("groups every conversation moving to the same mailbox into one change, in thread order", () => {
    const plans = ["thread-a", "thread-b"].map(thread => ({leftMailboxIds: [], previous: [membership(`old-${thread}`, thread, inboxKey)], desired: [located(thread)]}));
    const changes = imapUidMailboxChanges(plans, new Map([[inboxKey, {_id: inboxKey, ...inbox, uidValidity: 2, uidNext: 3, revision: 1}]]), {bumpUnchangedMailboxes: false});
    expect(changes.map(change => change.mailboxKey)).toEqual([inboxKey, secretaryKey].sort());
    expect(changes.find(change => change.mailboxKey === inboxKey).removedIds).toEqual(["old-thread-a", "old-thread-b"]);
    expect(changes.find(change => change.mailboxKey === secretaryKey).additions.map(item => item.threadId)).toEqual(["thread-a", "thread-b"]);
  });

  it("leaves unchanged mailboxes alone unless asked to bump them", () => {
    const plans = [{leftMailboxIds: [], previous: [{...membership("same", "thread-a", secretaryKey), messageId: "message-thread-a"}], desired: [located("thread-a")]}];
    expect(imapUidMailboxChanges(plans, new Map(), {bumpUnchangedMailboxes: false})).toEqual([]);
    expect(imapUidMailboxChanges(plans, new Map(), {bumpUnchangedMailboxes: true}).map(change => change.mailboxKey)).toEqual([secretaryKey]);
  });
});

describe("IMAP mailbox membership", () => {
  it("places outbound replies in Sent as well as their conversation folder", () => {
    expect(imapMessageMailboxes(thread, {...message, direction: InboxMessageDirection.OUTBOUND})).toEqual([inbox, {...inbox, folder: InboxThreadFolder.SENT}]);
    expect(imapMessageMailboxes({...thread, userFolderId: "folder-1"}, {...message, direction: InboxMessageDirection.OUTBOUND})).toEqual([
      {tenantSlug: inbox.tenantSlug, roleType: IMAP_SHARED_FOLDER_ROLE, folder: null, userFolderId: "folder-1"}, {...inbox, folder: InboxThreadFolder.SENT}
    ]);
  });

  it("excludes inbound messages and automatic replies from Sent", () => {
    expect(imapMessageMailboxes({...thread, folder: InboxThreadFolder.SENT}, message)).toEqual([]);
    expect(imapMessageMailboxes(thread, {...message, direction: InboxMessageDirection.OUTBOUND, autoReply: true})).toEqual([inbox]);
  });

  it("keeps drafts, junk and deleted conversations out of Sent", () => {
    [InboxThreadFolder.DRAFTS, InboxThreadFolder.JUNK, InboxThreadFolder.DELETED].forEach(folder => {
      expect(imapMessageMailboxes({...thread, folder}, {...message, direction: InboxMessageDirection.OUTBOUND})).toEqual([{...inbox, folder}]);
    });
  });

  it("treats historical user-folder identifiers keyed by a role as stale", () => {
    const shared = imapMailboxKey({tenantSlug: "example", roleType: IMAP_SHARED_FOLDER_ROLE, folder: null, userFolderId: "folder-1"});
    const legacy = imapMailboxKey({tenantSlug: "example", roleType: "chair", folder: null, userFolderId: "folder-1"});
    expect(userFolderMailboxKeyIsStale(shared)).toBe(false);
    expect(userFolderMailboxKeyIsStale(legacy)).toBe(true);
    expect(userFolderMailboxKeyIsStale(imapMailboxKey(inbox))).toBe(false);
  });
});

describe("persistent IMAP UIDs with MongoDB transactions", function() {
  this.timeout(120000);
  const state = {replicaSet: null as MongoMemoryReplSet | null, uri: "", connection: null as Connection | null, db: null as Db | null, client: null as MongoClient | null, threads: null as Model<InboxThread> | null, messages: null as Model<InboxMessage> | null};

  before(async () => {
    if (process.env.MAIL_CLIENT_UID_TEST_MONGODB_URI) {
      state.uri = process.env.MAIL_CLIENT_UID_TEST_MONGODB_URI;
    } else {
      state.replicaSet = await MongoMemoryReplSet.create({replSet: {count: 1, storageEngine: "wiredTiger"}});
      state.uri = state.replicaSet.getUri();
    }
  });

  after(async () => {
    await state.replicaSet?.stop();
  });

  beforeEach(async () => {
    state.connection = await mongoose.createConnection(state.uri, {dbName: `imap_uid_test_${new ObjectId().toHexString()}`, autoIndex: false}).asPromise();
    state.db = state.connection.db;
    state.client = state.connection.getClient();
    state.threads = withImapUidBulkWrites(state.connection.model<InboxThread>("uid-test-thread", inboxThread.schema.clone()));
    state.messages = withImapUidBulkWrites(state.connection.model<InboxMessage>("uid-test-message", inboxMessage.schema.clone()));
    await state.db.collection("config").insertOne({key: ConfigKey.BREVO, value: {allowMailClientAccess: true}});
    await state.db.collection("inboxThreads").insertOne({_id: threadId, ...thread});
    await state.db.collection("inboxMessages").insertOne({_id: messageId, ...message});
    await bootstrapImapUids(state.db, state.client);
  });

  afterEach(async () => {
    await state.db?.dropDatabase();
    await state.connection?.close();
  });

  it("bootstraps historical mail once and preserves identifiers after restart", async () => {
    const initial = await imapUidState(state.db, inbox);
    expect(initial.uidValidity).toBeGreaterThan(1);
    expect(initial.uidNext).toBe(2);
    expect((await imapUidMemberships(state.db, inbox)).map(entry => entry.uid)).toEqual([1]);
    await bootstrapImapUids(state.db, state.client);
    expect(await imapUidState(state.db, inbox)).toEqual(initial);
    expect((await imapUidMemberships(state.db, inbox)).map(entry => entry.uid)).toEqual([1]);
    expect(await state.db.collection("inboxThreads").findOne({_id: threadId})).toEqual({_id: threadId, ...thread});
    expect(await state.db.collection("inboxMessages").findOne({_id: messageId})).toEqual({_id: messageId, ...message});
  });

  it("allocates increasing collision-free UIDs for concurrent imports and older mail", async () => {
    await Promise.all([1, 2, 3, 4].map(async index => {
      await state.messages.create({...message, messageId: `<walk-${index}@example.com>`, receivedAt: -index});
    }));
    const memberships = await imapUidMemberships(state.db, inbox);
    expect(memberships.map(entry => entry.uid)).toEqual([1, 2, 3, 4, 5]);
    expect(new Set(memberships.map(entry => entry.messageId)).size).toBe(5);
    expect((await imapUidState(state.db, inbox)).uidNext).toBe(6);
  });

  it("allocates a fresh UID when a conversation returns from a custom folder", async () => {
    const folder = {...inbox, roleType: IMAP_SHARED_FOLDER_ROLE, folder: null, userFolderId: "folder-1"};
    await state.threads.updateOne({_id: threadId}, {$set: {userFolderId: "folder-1"}});
    expect(await imapUidMemberships(state.db, inbox)).toEqual([]);
    expect((await imapUidMemberships(state.db, folder)).map(entry => entry.uid)).toEqual([1]);
    await state.threads.updateOne({_id: threadId}, {$unset: {userFolderId: 1}});
    expect((await imapUidMemberships(state.db, inbox)).map(entry => entry.uid)).toEqual([2]);
    expect((await imapUidState(state.db, inbox)).uidNext).toBe(3);
    expect(await state.db.collection(IMAP_UID_MEMBERSHIPS_COLLECTION).countDocuments({active: false})).toBe(2);
  });

  it("keeps Sent identifiers while filing replies and reallocates after restoration from Deleted", async () => {
    const sent = {...inbox, folder: InboxThreadFolder.SENT};
    await state.messages.create({...message, messageId: "<reply@example.com>", direction: InboxMessageDirection.OUTBOUND});
    const original = await imapUidMemberships(state.db, sent);
    await state.threads.updateMany({_id: threadId}, {$set: {userFolderId: "folder-1"}});
    expect(await imapUidMemberships(state.db, sent)).toEqual(original);
    await state.threads.findOneAndUpdate({_id: threadId}, {$set: {folder: InboxThreadFolder.DELETED}});
    expect(await imapUidMemberships(state.db, sent)).toEqual([]);
    await state.threads.findOneAndUpdate({_id: threadId}, {$set: {folder: InboxThreadFolder.INBOX}});
    expect((await imapUidMemberships(state.db, sent)).map(entry => entry.uid)).toEqual([2]);
  });

  it("synchronises insertMany and bulk folder moves without waiting for a restart", async () => {
    await state.messages.insertMany([{...message, messageId: "<second@example.com>"}]);
    expect((await imapUidMemberships(state.db, inbox)).map(entry => entry.uid)).toEqual([1, 2]);
    await state.threads.bulkWrite([{updateOne: {filter: {_id: threadId}, update: {$set: {folder: InboxThreadFolder.JUNK}}}}]);
    expect(await imapUidMemberships(state.db, inbox)).toEqual([]);
    expect((await imapUidMemberships(state.db, {...inbox, folder: InboxThreadFolder.JUNK})).map(entry => entry.uid)).toEqual([1, 2]);
  });

  it("never reuses a UID after a message is removed and reinserted", async () => {
    await state.messages.deleteMany({_id: messageId});
    expect(await imapUidMemberships(state.db, inbox)).toEqual([]);
    await state.messages.create({_id: messageId, ...message});
    expect((await imapUidMemberships(state.db, inbox)).map(entry => entry.uid)).toEqual([2]);
  });

  it("isolates role mailboxes and gives recreated folders a different UIDVALIDITY", async () => {
    const firstFolder = {...inbox, roleType: IMAP_SHARED_FOLDER_ROLE, folder: null, userFolderId: "folder-1"};
    const nextFolder = {...inbox, roleType: IMAP_SHARED_FOLDER_ROLE, folder: null, userFolderId: "folder-2"};
    await state.threads.updateOne({_id: threadId}, {$set: {userFolderId: firstFolder.userFolderId}});
    const first = await imapUidState(state.db, firstFolder);
    await state.threads.updateOne({_id: threadId}, {$set: {userFolderId: nextFolder.userFolderId}});
    expect((await imapUidState(state.db, nextFolder)).uidValidity).not.toBe(first.uidValidity);
    await state.threads.updateOne({_id: threadId}, {$set: {roleType: "secretary", userFolderId: null}});
    expect(await imapUidMemberships(state.db, inbox)).toEqual([]);
    expect((await imapUidMemberships(state.db, {...inbox, roleType: "secretary"})).map(entry => entry.uid)).toEqual([1]);
  });

  it("leaves inbox persistence untouched when mail client access is disabled", async () => {
    await state.db.collection("config").updateOne({key: ConfigKey.BREVO}, {$set: {"value.allowMailClientAccess": false}});
    await state.threads.updateOne({_id: threadId}, {$set: {folder: InboxThreadFolder.JUNK}});
    expect((await imapUidMemberships(state.db, inbox)).map(entry => entry.uid)).toEqual([1]);
    expect(await imapUidMemberships(state.db, {...inbox, folder: InboxThreadFolder.JUNK})).toEqual([]);
    await bootstrapImapUids(state.db, state.client);
    expect(await imapUidMemberships(state.db, inbox)).toEqual([]);
  });

  const inboxRevision = async (): Promise<number> => (await state.db.collection("mailClientImapMailboxes").findOne({_id: imapMailboxKey(inbox)} as never))?.revision;
  it("restarts without making mail programs reload every mailbox when nothing has changed", async () => {
    const before = await inboxRevision();
    await bootstrapImapUids(state.db, state.client);
    expect(await inboxRevision()).toBe(before);
  });

  it("writes nothing on a restart when every conversation is already listed", async () => {
    const counters = await state.db.collection("mailClientImapCounters").find({}).toArray();
    expect(await threadsNeedingUidChanges(state.db, [String(threadId)])).toEqual([]);
    await bootstrapImapUids(state.db, state.client);
    expect(await state.db.collection("mailClientImapCounters").find({}).toArray()).toEqual(counters);
  });

  it("puts right a conversation that changed while mail tracking was not running", async () => {
    await state.db.collection("inboxThreads").updateOne({_id: threadId}, {$set: {userFolderId: "folder-1"}});
    expect(await threadsNeedingUidChanges(state.db, [String(threadId)])).toEqual([String(threadId)]);
    await bootstrapImapUids(state.db, state.client);
    expect(await imapUidMemberships(state.db, inbox)).toEqual([]);
    expect((await imapUidMemberships(state.db, {...inbox, roleType: IMAP_SHARED_FOLDER_ROLE, folder: null, userFolderId: "folder-1"})).map(entry => entry.uid)).toEqual([1]);
    expect(await threadsNeedingUidChanges(state.db, [String(threadId)])).toEqual([]);
  });

  it("removes a deleted conversation from mailboxes on restart", async () => {
    await state.db.collection("inboxThreads").deleteOne({_id: threadId});
    await bootstrapImapUids(state.db, state.client);
    expect(await imapUidMemberships(state.db, inbox)).toEqual([]);
  });

  const expungeInMailApp = async (mailbox: MailClientUidMailbox, id: ObjectId): Promise<void> => {
    await state.db.collection(IMAP_UID_MEMBERSHIPS_COLLECTION).updateMany({mailboxKey: imapMailboxKey(mailbox), messageId: String(id), active: true}, {$set: {active: false, expunged: true}});
  };

  it("keeps a message deleted in a mail app hidden while its conversation stays in the mailbox, without bumping the revision on reload", async () => {
    const second = await state.messages.create({...message, messageId: "<second@example.com>"});
    await expungeInMailApp(inbox, messageId);
    const revision = await inboxRevision();
    await synchroniseImapThreadUids(state.db, state.client, [String(threadId)], {bumpUnchangedMailboxes: false});
    expect((await imapUidMemberships(state.db, inbox)).map(entry => entry.messageId)).toEqual([String(second._id)]);
    expect(await inboxRevision()).toBe(revision);
  });

  it("shows a conversation again after it was deleted in a mail app and restored on the website", async () => {
    await expungeInMailApp(inbox, messageId);
    await state.threads.updateOne({_id: threadId}, {$set: {folder: InboxThreadFolder.DELETED}});
    await state.threads.updateOne({_id: threadId}, {$set: {folder: InboxThreadFolder.INBOX}});
    expect((await imapUidMemberships(state.db, inbox)).map(entry => entry.uid)).toEqual([2]);
  });

  it("gives a fresh UID to a listed message whose old identifier was retired without being deleted in a mail app", async () => {
    await state.db.collection(IMAP_UID_MEMBERSHIPS_COLLECTION).updateMany({mailboxKey: imapMailboxKey(inbox)}, {$set: {active: false}});
    const revision = await inboxRevision();
    await synchroniseImapThreadUids(state.db, state.client, [String(threadId)], {bumpUnchangedMailboxes: false});
    expect((await imapUidMemberships(state.db, inbox)).map(entry => entry.uid)).toEqual([2]);
    expect(await inboxRevision()).toBe(revision + 1);
  });

  it("bumps the mailbox revision when the website only changes read state, so connected mail apps refresh flags", async () => {
    const revision = await inboxRevision();
    await state.threads.updateOne({_id: threadId}, {$set: {unread: false}, $addToSet: {readByMemberIds: "member-1"}});
    expect(await inboxRevision()).toBe(revision + 1);
  });

  it("remaps a large batch of conversations to another mailbox with UIDs in order", async () => {
    const extraIds = Array.from({length: 150}, () => new ObjectId());
    await state.db.collection("inboxThreads").insertMany(extraIds.map(id => ({_id: id, ...thread})));
    await state.db.collection("inboxMessages").insertMany(extraIds.map((id, index) => ({...message, _id: new ObjectId(), threadId: String(id), messageId: `<batch-${index}@example.com>`})));
    await bootstrapImapUids(state.db, state.client);
    await state.threads.updateMany({_id: {$in: [threadId, ...extraIds]}}, {$set: {roleType: "secretary"}});
    expect(await imapUidMemberships(state.db, inbox)).toEqual([]);
    expect((await imapUidMemberships(state.db, {...inbox, roleType: "secretary"})).map(entry => entry.uid)).toEqual(Array.from({length: 151}, (_, index) => index + 1));
  });

  it("does not allocate UIDs while reading a mailbox", async () => {
    const count = await state.db.collection(IMAP_UID_MEMBERSHIPS_COLLECTION).countDocuments();
    await imapUidState(state.db, inbox);
    await imapUidMemberships(state.db, inbox);
    await imapUidState(state.db, {...inbox, userFolderId: "missing-folder", folder: null});
    expect(await state.db.collection(IMAP_UID_MEMBERSHIPS_COLLECTION).countDocuments()).toBe(count);
    await synchroniseImapThreadUids(state.db, state.client, [String(threadId)]);
    expect(await state.db.collection(IMAP_UID_MEMBERSHIPS_COLLECTION).countDocuments()).toBe(count);
  });
});
