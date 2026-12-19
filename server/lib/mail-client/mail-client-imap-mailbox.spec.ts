import expect from "expect";
import sinon from "sinon";
import { afterEach, beforeEach, describe, it } from "mocha";
import { inboxThread } from "../mongo/models/inbox-thread";
import { inboxMessage } from "../mongo/models/inbox-message";
import { inboxFolder } from "../mongo/models/inbox-folder";
import * as uidStore from "./mail-client-imap-uid-store";
import * as access from "../inbox/inbox-access";
import * as mongooseClient from "../mongo/mongoose-client";
import mongoose from "mongoose";
import * as deleted from "../inbox/inbox-deleted";
import { listMailboxes, mailboxByName, messagesInMailbox, mailboxUidState, mailboxMessageUid, expungeImapMessage, mailboxMessagesById } from "./mail-client-imap-mailbox";
import {MailClientUidMailboxRecord} from "./mail-client-imap-uid.model";
import {InboxMessage, InboxThread} from "../../../projects/ngx-ramblers/src/app/models/inbox.model";
import { CommitteeMember } from "../../../projects/ngx-ramblers/src/app/models/committee.model";
import { Member } from "../../../projects/ngx-ramblers/src/app/models/member.model";
import { foldersExcludedFromInboxList, foldersExcludedFromLiveMatch, InboxMessageDirection, InboxThreadFolder } from "../../../projects/ngx-ramblers/src/app/models/inbox.model";

const role = {type: "chair"} as CommitteeMember;
const member = {id: "member-1"} as Member;
const accessTo = (roleTypes: string[], sharedFolderIds: string[] = []) => ({assignedRoleTypes: ["chair"], roleTypes, sharedFolderIds, junkAllowed: false, junkHiddenRoleTypes: []});

describe("mail application mailbox contents", () => {
  const sandbox = sinon.createSandbox();
  beforeEach(() => {
    sandbox.stub(mongooseClient, "execute").callsFake(async operation => operation());
    sandbox.stub(uidStore, "imapUidMailboxState").resolves(null);
    sandbox.stub(uidStore, "imapUidMemberships").resolves([
      {_id: "uid-1", mailboxKey: "sent", threadId: "thread-1", messageId: "message-0", uid: 10, active: true},
      {_id: "uid-2", mailboxKey: "sent", threadId: "thread-2", messageId: "message-1", uid: 20, active: true}
    ]);
    sandbox.stub(uidStore, "synchroniseImapThreadUids").resolves();
    sandbox.stub(uidStore, "imapUidExpungedMessageIds").resolves([]);
    sandbox.stub(access, "inboxAccessForMember").resolves(accessTo(["chair", "secretary"]));
  });
  afterEach(() => sandbox.restore());

  it("retains older messages beyond 150 conversations while batching metadata reads", async () => {
    const threads = Array.from({length: 151}, (_, index) => ({_id: `thread-${index}`}));
    sandbox.stub(inboxThread, "find").returns({select: () => ({sort: () => ({lean: async () => threads})})} as any);
    const find = sandbox.stub(inboxMessage, "find").callsFake((query: any) => ({select: () => ({sort: () => ({lean: async () => query.threadId.$in.map((threadId: string) => ({_id: `message-${threadId}`, threadId}))})})}) as any);
    (uidStore.imapUidMemberships as sinon.SinonStub).resolves(threads.map((thread, index) => ({messageId: `message-${thread._id}`, uid: index + 1})));
    const messages = await messagesInMailbox(role, {name: "INBOX", folder: InboxThreadFolder.INBOX, userFolderId: null}, member);
    expect(messages).toHaveLength(151);
    expect(find.callCount).toBe(2);
    expect(find.firstCall.args[0].threadId.$in).toHaveLength(150);
    expect(find.secondCall.args[0].threadId.$in).toEqual(["thread-150"]);
    expect(messages.map(message => message.uid)).toContain(151);
  });

  it("requests computed sizes and omits unneeded message bodies for header-only fetches", async () => {
    const select = sandbox.spy(() => ({lean: async () => [{_id: "message-0", bodySizeBytes: 900000, bodyLines: 4}]}));
    sandbox.stub(inboxMessage, "find").returns({select} as any);
    const messages = await mailboxMessagesById(["message-0"], true);
    expect(messages[0]).toMatchObject({id: "message-0", bodySizeBytes: 900000, bodyLines: 4});
    expect(select.firstCall.args[0]).toMatchObject({bodyHtml: {$cond: [expect.any(Object), "$bodyHtml", "$$REMOVE"]}, bodySizeBytes: {$strLenBytes: expect.any(Object)}});
  });

  it("shares unchanged mailbox loads, isolates session flags and reloads after a revision or reader changes", async () => {
    const reader = {id: "cached-reader"} as Member;
    const state = {revision: 1, uidValidity: 8} as MailClientUidMailboxRecord;
    (uidStore.imapUidMailboxState as sinon.SinonStub).resolves(state);
    const thread = {_id: "thread-1", readByMemberIds: []};
    const findThreads = sandbox.stub(inboxThread, "find").returns({select: () => ({sort: () => ({lean: async () => [thread]})})} as any);
    const findMessages = sandbox.stub(inboxMessage, "find").returns({select: () => ({sort: () => ({lean: async () => [{_id: "message-0", threadId: "thread-1"}]})})} as any);
    const mailbox = {name: "INBOX", folder: InboxThreadFolder.INBOX, userFolderId: null};
    const [first, concurrent] = await Promise.all([messagesInMailbox(role, mailbox, reader), messagesInMailbox(role, mailbox, reader)]);
    first[0].deleted = true;
    first[0].seen = true;
    expect(concurrent[0]).toMatchObject({deleted: false, seen: false});
    expect(findThreads.callCount).toBe(1);
    expect(findMessages.callCount).toBe(1);
    thread.readByMemberIds = [reader.id];
    state.revision = 2;
    expect((await messagesInMailbox(role, mailbox, reader))[0].seen).toBe(true);
    expect(findThreads.callCount).toBe(2);
    await messagesInMailbox(role, mailbox, {id: "another-reader"} as Member);
    expect(findThreads.callCount).toBe(3);
  });

  it("does not retain a failed mailbox load", async () => {
    (uidStore.imapUidMailboxState as sinon.SinonStub).resolves({revision: 1, uidValidity: 9});
    const lean = sandbox.stub().onFirstCall().rejects(new Error("Database unavailable")).onSecondCall().resolves([]);
    const find = sandbox.stub(inboxThread, "find").returns({select: () => ({sort: () => ({lean})})} as any);
    const mailbox = {name: "INBOX", folder: InboxThreadFolder.INBOX, userFolderId: null};
    const reader = {id: "retry-reader"} as Member;
    await expect(messagesInMailbox(role, mailbox, reader)).rejects.toThrow("Database unavailable");
    expect(await messagesInMailbox(role, mailbox, reader)).toEqual([]);
    expect(find.callCount).toBe(2);
  });

  it("invalidates mailbox snapshots when a message is expunged", async () => {
    const updateMany = sandbox.stub().resolves({modifiedCount: 1});
    const updateOne = sandbox.stub().resolves({modifiedCount: 1});
    const countDocuments = sandbox.stub().resolves(1);
    sandbox.stub(mongoose, "connection").value({db: {collection: name => name === uidStore.IMAP_UID_MEMBERSHIPS_COLLECTION
      ? {updateMany, countDocuments} : {updateOne}}});
    await expungeImapMessage(role, {name: "INBOX", folder: InboxThreadFolder.INBOX, userFolderId: null}, {id: "message-0"} as InboxMessage, {id: "thread-1"} as InboxThread);
    expect(updateOne.firstCall.args).toEqual([{_id: expect.any(String)}, {$inc: {revision: 1}}]);
    expect(updateMany.firstCall.args[1]).toEqual({$set: {active: false, expunged: true}});
  });

  it("throws away a draft a mail app expunges from Drafts instead of filling Deleted", async () => {
    sandbox.stub(mongoose, "connection").value({db: {collection: name => name === uidStore.IMAP_UID_MEMBERSHIPS_COLLECTION
      ? {updateMany: sandbox.stub().resolves({modifiedCount: 1}), countDocuments: sandbox.stub().resolves(0)} : {updateOne: sandbox.stub().resolves({})}}});
    sandbox.stub(inboxMessage, "find").returns({select: () => ({lean: async () => [{direction: InboxMessageDirection.OUTBOUND}]})} as any);
    const discard = sandbox.stub(deleted, "permanentlyDeleteThread").resolves();
    const markDeleted = sandbox.stub(inboxThread, "updateOne").resolves({} as any);
    const drafts = {name: "Drafts", folder: InboxThreadFolder.DRAFTS, userFolderId: null};
    await expungeImapMessage(role, drafts, {id: "draft-1"} as InboxMessage, {id: "thread-1", folder: InboxThreadFolder.DRAFTS} as InboxThread);
    expect(discard.calledOnceWith("thread-1")).toBe(true);
    expect(markDeleted.called).toBe(false);
  });

  it("keeps an expunged draft in Deleted when its conversation also holds received mail", async () => {
    sandbox.stub(mongoose, "connection").value({db: {collection: name => name === uidStore.IMAP_UID_MEMBERSHIPS_COLLECTION
      ? {updateMany: sandbox.stub().resolves({modifiedCount: 1}), countDocuments: sandbox.stub().resolves(0)} : {updateOne: sandbox.stub().resolves({})}}});
    sandbox.stub(inboxMessage, "find").returns({select: () => ({lean: async () => [{direction: InboxMessageDirection.INBOUND}, {direction: InboxMessageDirection.OUTBOUND}]})} as any);
    const discard = sandbox.stub(deleted, "permanentlyDeleteThread").resolves();
    const markDeleted = sandbox.stub(inboxThread, "updateOne").resolves({} as any);
    const drafts = {name: "Drafts", folder: InboxThreadFolder.DRAFTS, userFolderId: null};
    await expungeImapMessage(role, drafts, {id: "draft-1"} as InboxMessage, {id: "thread-1", folder: InboxThreadFolder.DRAFTS} as InboxThread);
    expect(discard.called).toBe(false);
    expect(markDeleted.firstCall.args[1]).toEqual({$set: {folder: InboxThreadFolder.DELETED}, $unset: {userFolderId: 1}});
  });

  it("does not keep re-synchronising messages that were deleted in a mail app", async () => {
    sandbox.stub(inboxThread, "find").returns({select: () => ({sort: () => ({lean: async () => [{_id: "thread-1", roleType: "chair", folder: InboxThreadFolder.INBOX}]})})} as any);
    sandbox.stub(inboxMessage, "find").returns({select: () => ({sort: () => ({lean: async () => [
      {_id: "message-0", threadId: "thread-1"},
      {_id: "message-deleted-in-app", threadId: "thread-1"}
    ]})})} as any);
    (uidStore.imapUidMemberships as sinon.SinonStub).resolves([
      {_id: "uid-1", mailboxKey: "inbox", threadId: "thread-1", messageId: "message-0", uid: 10, active: true}
    ]);
    (uidStore.imapUidExpungedMessageIds as sinon.SinonStub).resolves(["message-deleted-in-app"]);
    const result = await messagesInMailbox(role, {name: "INBOX", folder: InboxThreadFolder.INBOX, userFolderId: null}, member);
    expect(result.map(entry => entry.message.id)).toEqual(["message-0"]);
    expect((uidStore.imapUidExpungedMessageIds as sinon.SinonStub).firstCall.args[2]).toEqual(["message-deleted-in-app"]);
    expect((uidStore.synchroniseImapThreadUids as sinon.SinonStub).called).toBe(false);
  });

  it("synchronises missing identifiers on load without bumping mailboxes that did not change", async () => {
    sandbox.stub(inboxThread, "find").returns({select: () => ({sort: () => ({lean: async () => [{_id: "thread-4", roleType: "chair", folder: InboxThreadFolder.INBOX}]})})} as any);
    sandbox.stub(inboxMessage, "find").returns({select: () => ({sort: () => ({lean: async () => [{_id: "message-new", threadId: "thread-4"}]})})} as any);
    (uidStore.imapUidMemberships as sinon.SinonStub).resolves([]);
    await messagesInMailbox(role, {name: "INBOX", folder: InboxThreadFolder.INBOX, userFolderId: null}, member);
    expect((uidStore.synchroniseImapThreadUids as sinon.SinonStub).firstCall.args.slice(2)).toEqual([["thread-4"], {bumpUnchangedMailboxes: false}]);
  });

  it("looks up only the saved message's persistent identifiers in the selected role and mailbox", async () => {
    sandbox.stub(inboxMessage, "find").returns({select: () => ({lean: async () => [{_id: "message-0"}]})} as any);
    const uid = await mailboxMessageUid(role, {name: "Sent", folder: InboxThreadFolder.SENT, userFolderId: null}, "<saved@group.example.org.uk>");
    expect(uid).toBe(10);
    expect((uidStore.imapUidMemberships as sinon.SinonStub).firstCall.args.slice(1)).toEqual([
      expect.objectContaining({roleType: "chair", folder: InboxThreadFolder.SENT, userFolderId: null}), ["message-0"]
    ]);
  });

  it("assigns a UID after APPEND when the sent copy has no membership yet", async () => {
    sandbox.stub(inboxMessage, "find").returns({select: () => ({lean: async () => [{_id: "message-0", threadId: "thread-9"}]})} as any);
    sandbox.stub(mongoose, "connection").value({db: {}, getClient: () => ({})});
    (uidStore.imapUidMemberships as sinon.SinonStub)
      .onFirstCall().resolves([])
      .onSecondCall().resolves([{_id: "uid-12", mailboxKey: "sent", threadId: "thread-9", messageId: "message-0", uid: 12, active: true}]);
    const uid = await mailboxMessageUid(role, {name: "Sent", folder: InboxThreadFolder.SENT, userFolderId: null}, "<saved@group.example.org.uk>");
    expect(uid).toBe(12);
    expect((uidStore.synchroniseImapThreadUids as sinon.SinonStub).calledOnce).toBe(true);
    expect((uidStore.synchroniseImapThreadUids as sinon.SinonStub).firstCall.args[2]).toEqual(["thread-9"]);
  });

  it("still lists messages that already have UIDs when identifier sync times out", async () => {
    sandbox.stub(inboxThread, "find").returns({select: () => ({sort: () => ({lean: async () => [{_id: "thread-1", roleType: "chair", folder: InboxThreadFolder.INBOX}]})})} as any);
    sandbox.stub(inboxMessage, "find").returns({select: () => ({sort: () => ({lean: async () => [
      {_id: "message-0", threadId: "thread-1"},
      {_id: "message-unsynced", threadId: "thread-1"}
    ]})})} as any);
    (uidStore.imapUidMemberships as sinon.SinonStub).resolves([
      {_id: "uid-1", mailboxKey: "inbox", threadId: "thread-1", messageId: "message-0", uid: 10, active: true}
    ]);
    (uidStore.synchroniseImapThreadUids as sinon.SinonStub).rejects(new Error("connection timed out"));
    const result = await messagesInMailbox(role, {name: "INBOX", folder: InboxThreadFolder.INBOX, userFolderId: null}, member);
    expect(result.map(entry => entry.message.id)).toEqual(["message-0"]);
  });

  it("lists the website folders alongside the standard mailboxes", async () => {
    sandbox.stub(inboxFolder, "find").returns({sort: () => ({lean: async () => [{_id: "folder-1", name: "Walk planning"}]})} as any);
    const mailboxes = await listMailboxes();
    expect(mailboxes.map(mailbox => mailbox.name)).toEqual(["INBOX", "Sent", "Drafts", "Junk", "Deleted", "Walk planning"]);
    expect(mailboxByName(mailboxes, "Deleted Items")?.name).toEqual("Deleted");
    expect(mailboxByName(mailboxes, "Junk Email")?.name).toEqual("Junk");
    expect(mailboxByName(mailboxes, "Sent Messages")?.name).toEqual("Sent");
    expect(mailboxByName(mailboxes, "Sent Mail")?.name).toEqual("Sent");
    expect(mailboxes[5].userFolderId).toBe("folder-1");
  });

  it("lists nested folders by their full path and hides folders that belong to another role", async () => {
    sandbox.stub(inboxFolder, "find").returns({sort: () => ({lean: async () => [
      {_id: "paths", name: "Paths", sortIndex: 0, parentId: null, roleType: "footpaths"},
      {_id: "canterbury", name: "Canterbury", sortIndex: 1, parentId: "paths", roleType: "footpaths"},
      {_id: "shared", name: "Walk planning", sortIndex: 2, parentId: null, roleType: null}
    ]})} as any);
    expect((await listMailboxes("footpaths")).slice(5).map(mailbox => [mailbox.name, mailbox.userFolderId])).toEqual([
      ["Paths", "paths"],
      ["Paths/Canterbury", "canterbury"],
      ["Walk planning", "shared"]
    ]);
    expect((await listMailboxes("chair")).slice(5).map(mailbox => mailbox.name)).toEqual(["Walk planning"]);
    expect(mailboxByName(await listMailboxes("footpaths"), "INBOX/Paths/Canterbury")?.userFolderId).toEqual("canterbury");
  });

  it("omits leftover folders that mail clients renamed into Deleted", async () => {
    sandbox.stub(inboxFolder, "find").returns({sort: () => ({lean: async () => [
      {_id: "folder-1", name: "Walk planning"},
      {_id: "folder-2", name: "Deleted/Mongo2"}
    ]})} as any);
    const mailboxes = await listMailboxes();
    expect(mailboxes.map(mailbox => mailbox.name)).toEqual(["INBOX", "Sent", "Drafts", "Junk", "Deleted", "Walk planning"]);
  });

  it("shows sent replies even when their conversation is still in Inbox or a custom folder", async () => {
    const threads = [
      {_id: "thread-1", roleType: "chair", folder: InboxThreadFolder.INBOX},
      {_id: "thread-2", roleType: "chair", folder: InboxThreadFolder.INBOX, userFolderId: "folder-1"}
    ];
    const threadFind = sandbox.stub(inboxThread, "find").returns({select: () => ({sort: () => ({lean: async () => threads})})} as any);
    const messages = threads.map((thread, index) => ({_id: `message-${index}`, threadId: thread._id, messageId: `<sent-${index}@group.example.org.uk>`, direction: InboxMessageDirection.OUTBOUND}));
    const messageFind = sandbox.stub(inboxMessage, "find").returns({select: () => ({sort: () => ({lean: async () => messages})})} as any);
    const result = await messagesInMailbox(role, {name: "Sent", folder: InboxThreadFolder.SENT, userFolderId: null}, member);
    expect(threadFind.firstCall.args[0]).toMatchObject({roleType: "chair", folder: {$nin: foldersExcludedFromLiveMatch()}});
    expect(messageFind.firstCall.args[0]).toEqual({threadId: {$in: ["thread-1", "thread-2"]}, direction: InboxMessageDirection.OUTBOUND, autoReply: {$ne: true}, importId: null});
    expect(result.map(entry => entry.message.messageId)).toEqual(messages.map(message => message.messageId));
    expect(result.map(entry => entry.seq)).toEqual([1, 2]);
    expect((uidStore.synchroniseImapThreadUids as sinon.SinonStub).called).toBe(false);
  });

  it("keeps filed conversations out of Inbox and includes legacy unfiled conversations", async () => {
    const find = sandbox.stub(inboxThread, "find").returns({select: () => ({sort: () => ({lean: async () => []})})} as any);
    await messagesInMailbox(role, {name: "INBOX", folder: InboxThreadFolder.INBOX, userFolderId: null}, member);
    expect(find.firstCall.args[0]).toMatchObject({roleType: "chair", userFolderId: null, folder: {$nin: foldersExcludedFromInboxList()}});
  });

  it("reads persistent UIDVALIDITY and UIDNEXT without allocating identifiers", async () => {
    const state = sandbox.stub(uidStore, "imapUidState").resolves({uidValidity: 41, uidNext: 73});
    expect(await mailboxUidState(role, {name: "INBOX", folder: InboxThreadFolder.INBOX, userFolderId: null})).toEqual({uidValidity: 41, uidNext: 73});
    expect(state.calledOnce).toBe(true);
  });

  it("loads a website folder by its id without including deleted or junk conversations", async () => {
    const find = sandbox.stub(inboxThread, "find").returns({select: () => ({sort: () => ({lean: async () => []})})} as any);
    const update = sandbox.stub(inboxThread, "updateOne");
    const mailbox = {name: "Walk planning", folder: null, userFolderId: "folder-1"};
    await messagesInMailbox(role, mailbox, member);
    await messagesInMailbox(role, mailbox, member);
    expect(find.firstCall.args[0]).toMatchObject({userFolderId: "folder-1", folder: {$nin: foldersExcludedFromInboxList()}});
    expect(find.firstCall.args[0].roleType).toEqual({$in: ["chair", "secretary"]});
    expect((access.inboxAccessForMember as sinon.SinonStub).firstCall.args[0]).toEqual({memberId: "member-1"});
    expect(update.called).toBe(false);
    expect((uidStore.synchroniseImapThreadUids as sinon.SinonStub).called).toBe(false);
  });

  it("lists everything in a folder shared with the member, and only mail they can read once it is not", async () => {
    const reader = {id: "shared-folder-reader"} as Member;
    const threads = [{_id: "thread-1", roleType: "chair"}, {_id: "thread-2", roleType: "treasurer"}];
    (uidStore.imapUidMailboxState as sinon.SinonStub).resolves({revision: 1, uidValidity: 8} as MailClientUidMailboxRecord);
    sandbox.stub(inboxThread, "find").callsFake((query: any) => ({select: () => ({sort: () => ({lean: async () => threads.filter(thread => !query.roleType || query.roleType.$in.includes(thread.roleType))})})}) as any);
    sandbox.stub(inboxMessage, "find").callsFake((query: any) => ({select: () => ({sort: () => ({lean: async () => threads
      .map((thread, index) => ({_id: `message-${index}`, threadId: thread._id}))
      .filter(message => query.threadId.$in.includes(message.threadId))})})}) as any);
    const permitted = access.inboxAccessForMember as sinon.SinonStub;
    const listed = async (roleTypes: string[], sharedFolderIds: string[] = []) => {
      permitted.resolves(accessTo(roleTypes, sharedFolderIds));
      return (await messagesInMailbox(role, {name: "Shared", folder: null, userFolderId: "folder-shared"}, reader)).map(entry => entry.message.id);
    };
    expect(await listed(["chair", "treasurer"])).toEqual(["message-0", "message-1"]);
    expect(await listed(["chair"])).toEqual(["message-0"]);
    expect(await listed([])).toEqual(["message-0"]);
    expect(await listed(["chair"], ["folder-shared"])).toEqual(["message-0", "message-1"]);
    expect(await listed(["chair"])).toEqual(["message-0"]);
  });

  it("assigns missing persistent identifiers the first time a mailbox is opened", async () => {
    sandbox.stub(inboxThread, "find").returns({select: () => ({sort: () => ({lean: async () => [{_id: "thread-3", roleType: "_general_example", folder: InboxThreadFolder.INBOX, userFolderId: "folder-1"}]})})} as any);
    sandbox.stub(inboxMessage, "find").returns({select: () => ({sort: () => ({lean: async () => [{_id: "message-9", threadId: "thread-3"}]})})} as any);
    (uidStore.imapUidMemberships as sinon.SinonStub)
      .onFirstCall().resolves([])
      .onSecondCall().resolves([{_id: "uid-9", mailboxKey: "folder", threadId: "thread-3", messageId: "message-9", uid: 4, active: true}]);
    const result = await messagesInMailbox(role, {name: "Walk planning", folder: null, userFolderId: "folder-1"}, member);
    expect((uidStore.synchroniseImapThreadUids as sinon.SinonStub).calledOnce).toBe(true);
    expect((uidStore.synchroniseImapThreadUids as sinon.SinonStub).firstCall.args[2]).toEqual(["thread-3"]);
    expect(result.map(entry => entry.uid)).toEqual([4]);
  });
});
