import expect from "expect";
import sinon from "sinon";
import {afterEach, beforeEach, describe, it} from "mocha";
import {appendFlagsSeen, appendMailClientRfc822, storeMailClientRfc822, copyMailClientMessage, discardsDraft, mailClientMessageDate, quietAppend} from "./mail-client-imap-append";
import * as aliases from "../inbox/inbox-aliases";
import * as mailboxQueries from "./mail-client-imap-mailbox";
import * as submission from "./mail-client-submit";
import * as deleted from "../inbox/inbox-deleted";
import * as messageImport from "../inbox/inbox-message-import";
import {inboxThread} from "../mongo/models/inbox-thread";
import {inboxMessage} from "../mongo/models/inbox-message";
import {CommitteeMember} from "../../../projects/ngx-ramblers/src/app/models/committee.model";
import {Member} from "../../../projects/ngx-ramblers/src/app/models/member.model";
import {InboxMessage, InboxMessageDirection, InboxThreadFolder} from "../../../projects/ngx-ramblers/src/app/models/inbox.model";
import {dateTimeFromIso, dateTimeFromMillis} from "../shared/dates";

const role = {type: "chair", email: "chair@group.example.org.uk"} as CommitteeMember;
const member = {id: "member-1"} as Member;
const sent = {name: "Sent", folder: InboxThreadFolder.SENT, userFolderId: null};
const messageId = "<append-test@group.example.org.uk>";
const raw = Buffer.from(`From: chair@group.example.org.uk\r\nTo: alex.reed@example.com\r\nMessage-ID: ${messageId}\r\nSubject: Local check\r\n\r\nTest body\r\n`);

describe("mail application saved copies", () => {
  const sandbox = sinon.createSandbox();
  beforeEach(() => {
    sandbox.stub(aliases, "derivedAliasForEmail").resolves({roleType: "chair"} as any);
    sandbox.stub(inboxThread, "findById").returns({select: () => ({lean: async () => ({roleType: "chair"})})} as any);
    sandbox.stub(inboxMessage, "countDocuments").resolves(0);
    sandbox.stub(mailboxQueries, "mailboxUidState").resolves({uidValidity: 4, uidNext: 12});
  });
  afterEach(() => sandbox.restore());

  it("files an existing outbound copy into Sent", async () => {
    const existing = {threadId: "thread-1", messageId, direction: InboxMessageDirection.OUTBOUND, subject: "Local check", bodyHtml: "<p>Test body</p>", bodyText: "Test body", attachments: []};
    const find = sandbox.stub(inboxMessage, "findOne").returns({lean: async () => existing} as any);
    const update = sandbox.stub(inboxThread, "updateOne");
    sandbox.stub(inboxThread, "find").returns({select: () => ({lean: async () => []})} as any);
    sandbox.stub(mailboxQueries, "mailboxMessageUid").resolves(11);
    const list = sandbox.stub(mailboxQueries, "messagesInMailbox");
    const store = sandbox.stub(submission, "storeMailClientAttachments");
    expect(await appendMailClientRfc822(role, sent, raw, member)).toEqual({uidValidity: 4, uid: 11});
    expect(find.firstCall.args[0]).toEqual({messageId});
    expect(update.called).toBe(true);
    expect(update.firstCall.args[1]).toEqual({$set: {folder: InboxThreadFolder.SENT}, $unset: {userFolderId: 1}});
    expect(list.called).toBe(false);
    expect(store.called).toBe(false);
  });

  it("keeps a received conversation in its current folder when saving a sent copy", async () => {
    sandbox.stub(inboxMessage, "findOne").returns({lean: async () => ({threadId: "thread-1", messageId, direction: InboxMessageDirection.OUTBOUND, subject: "Local check", bodyHtml: "<p>Test body</p>", bodyText: "Test body", attachments: []})} as any);
    (inboxMessage.countDocuments as sinon.SinonStub).resolves(1);
    const update = sandbox.stub(inboxThread, "updateOne");
    sandbox.stub(mailboxQueries, "mailboxMessageUid").resolves(11);
    await appendMailClientRfc822(role, sent, raw, member);
    expect(update.called).toBe(false);
  });

  it("limits outbound-only Sent filing to unfiled Inbox or Drafts conversations", async () => {
    sandbox.stub(inboxMessage, "findOne").returns({lean: async () => ({threadId: "thread-1", messageId, direction: InboxMessageDirection.OUTBOUND, subject: "Local check", bodyHtml: "<p>Test body</p>", bodyText: "Test body", attachments: []})} as any);
    const update = sandbox.stub(inboxThread, "updateOne");
    sandbox.stub(mailboxQueries, "mailboxMessageUid").resolves(11);
    await appendMailClientRfc822(role, sent, raw, member);
    expect(update.firstCall.args[0]).toEqual({_id: "thread-1", folder: {$in: [InboxThreadFolder.INBOX, InboxThreadFolder.DRAFTS]}, userFolderId: null});
  });

  it("accepts a redirected sent copy without claiming an Inbox UID", async () => {
    const inbox = {name: "INBOX", folder: InboxThreadFolder.INBOX, userFolderId: null};
    sandbox.stub(inboxMessage, "findOne").returns({lean: async () => null} as any);
    sandbox.stub(submission, "storeMailClientAttachments").resolves([]);
    sandbox.stub(messageImport, "recordOutboundMessage").resolves({threadId: "sent-thread", messageId} as any);
    sandbox.stub(mailboxQueries, "mailboxMessageUid").resolves(null);
    expect(await appendMailClientRfc822(role, inbox, raw, member)).toEqual({uidValidity: 4, uid: null});
  });

  it("keeps an external Inbox sender and stores the message as inbound", async () => {
    const inbox = {name: "INBOX", folder: InboxThreadFolder.INBOX, userFolderId: null};
    const incoming = Buffer.from(`From: Alex Reed <alex.reed@example.com>\r\nTo: chair@group.example.org.uk\r\nMessage-ID: ${messageId}\r\nSubject: Walk query\r\n\r\nCan I join Saturday?\r\n`);
    sandbox.stub(inboxMessage, "findOne").returns({lean: async () => null} as any);
    sandbox.stub(submission, "storeMailClientAttachments").resolves([]);
    const inbound = sandbox.stub(messageImport, "storeInboundMessage").resolves({} as any);
    const outbound = sandbox.stub(messageImport, "recordOutboundMessage");
    sandbox.stub(mailboxQueries, "mailboxMessageUid").resolves(9);
    await appendMailClientRfc822(role, inbox, incoming, member);
    expect(outbound.called).toBe(false);
    expect(inbound.calledOnce).toBe(true);
    expect(inbound.firstCall.args[1].from).toEqual({name: "Alex Reed", email: "alex.reed@example.com"});
    expect(inbound.firstCall.args[1].direction).toBe(InboxMessageDirection.INBOUND);
  });

  it("keeps the original date on a copied Inbox message, stores it quietly and marks it read", async () => {
    const inbox = {name: "INBOX", folder: InboxThreadFolder.INBOX, userFolderId: null};
    const copied = Buffer.from(`From: Alex Reed <alex.reed@example.com>\r\nTo: chair@group.example.org.uk\r\nDate: Tue, 3 Mar 2020 09:30:00 +0000\r\nMessage-ID: ${messageId}\r\nSubject: Old walk query\r\n\r\nFrom the old mailbox\r\n`);
    sandbox.stub(inboxMessage, "findOne").returns({lean: async () => null} as any);
    sandbox.stub(submission, "storeMailClientAttachments").resolves([]);
    const inbound = sandbox.stub(messageImport, "storeInboundMessage").resolves({threadId: "thread-9"} as any);
    const seen = sandbox.stub(mailboxQueries, "markThreadSeen").resolves();
    sandbox.stub(mailboxQueries, "mailboxMessageUid").resolves(9);
    await appendMailClientRfc822(role, inbox, copied, member, ["\\Seen"]);
    expect(inbound.firstCall.args[1].receivedAt).toEqual(Date.UTC(2020, 2, 3, 9, 30));
    expect(inbound.firstCall.args[1].sentAt).toEqual(Date.UTC(2020, 2, 3, 9, 30));
    expect(inbound.firstCall.args[4]).toEqual({notify: false});
    expect(seen.firstCall.args).toEqual([{id: "thread-9"}, "member-1", true]);
  });

  it("stores a received message saved into a user folder as received, quietly, and files it there", async () => {
    const folder = {name: "Paths/Canterbury", folder: null, userFolderId: "folder-7"};
    const copied = Buffer.from(`From: Alex Reed <alex.reed@example.com>\r\nTo: chair@group.example.org.uk\r\nDate: Tue, 3 Mar 2020 09:30:00 +0000\r\nMessage-ID: ${messageId}\r\nSubject: Stile broken\r\n\r\nNear the church\r\n`);
    sandbox.stub(inboxMessage, "findOne").returns({lean: async () => null} as any);
    sandbox.stub(submission, "storeMailClientAttachments").resolves([]);
    const inbound = sandbox.stub(messageImport, "storeInboundMessage").resolves({threadId: "thread-9"} as any);
    const outbound = sandbox.stub(messageImport, "recordOutboundMessage");
    const filed = sandbox.stub(inboxThread, "updateOne").resolves({} as any);
    sandbox.stub(mailboxQueries, "mailboxMessageUid").resolves(9);
    await appendMailClientRfc822(role, folder, copied, member);
    expect(outbound.called).toBe(false);
    expect(inbound.firstCall.args[1].direction).toBe(InboxMessageDirection.INBOUND);
    expect(inbound.firstCall.args[4]).toEqual({notify: false});
    expect(filed.firstCall.args).toEqual([{_id: "thread-9"}, {$set: {userFolderId: "folder-7"}}]);
  });

  it("still notifies for a new unread message saved to the Inbox", async () => {
    const inbox = {name: "INBOX", folder: InboxThreadFolder.INBOX, userFolderId: null};
    const incoming = Buffer.from(`From: Alex Reed <alex.reed@example.com>\r\nTo: chair@group.example.org.uk\r\nMessage-ID: ${messageId}\r\nSubject: Walk query\r\n\r\nCan I join Saturday?\r\n`);
    sandbox.stub(inboxMessage, "findOne").returns({lean: async () => null} as any);
    sandbox.stub(submission, "storeMailClientAttachments").resolves([]);
    const inbound = sandbox.stub(messageImport, "storeInboundMessage").resolves({threadId: "thread-9"} as any);
    const seen = sandbox.stub(mailboxQueries, "markThreadSeen").resolves();
    sandbox.stub(mailboxQueries, "mailboxMessageUid").resolves(9);
    await appendMailClientRfc822(role, inbox, incoming, member);
    expect(inbound.firstCall.args[4]).toEqual({notify: true});
    expect(seen.called).toBe(false);
  });

  it("classifies an existing own-address Inbox copy as outbound before filing it", async () => {
    const inbox = {name: "INBOX", folder: InboxThreadFolder.INBOX, userFolderId: null};
    sandbox.stub(inboxMessage, "findOne").returns({lean: async () => ({threadId: "thread-1", messageId, direction: InboxMessageDirection.INBOUND, attachments: []})} as any);
    const messageUpdate = sandbox.stub(inboxMessage, "updateOne").resolves({} as any);
    const threadUpdate = sandbox.stub(inboxThread, "updateOne").resolves({} as any);
    sandbox.stub(mailboxQueries, "mailboxMessageUid").resolves(null);
    await appendMailClientRfc822(role, inbox, raw, member);
    expect(messageUpdate.firstCall.args[1].$set.direction).toBe(InboxMessageDirection.OUTBOUND);
    expect(messageUpdate.calledBefore(threadUpdate)).toBe(true);
  });

  it("files a copy into Deleted on the existing conversation", async () => {
    const source = {id: "source-message", _id: "source-message", threadId: "source-thread", messageId, direction: InboxMessageDirection.INBOUND, attachments: [{filename: "notes.pdf", s3Key: "inbox-attachments/notes.pdf"}]} as unknown as InboxMessage;
    const destination = {name: "Deleted", folder: InboxThreadFolder.DELETED, userFolderId: null};
    (inboxThread.findById as sinon.SinonStub).returns({lean: async () => ({tenantSlug: "example", roleType: "chair", messageIds: [messageId]})} as any);
    const record = sandbox.stub(deleted, "recordThreadDeletion").resolves();
    const threadCreate = sandbox.stub(inboxThread, "create");
    const messageFind = sandbox.stub(inboxMessage, "find").returns({lean: async () => [source]} as any);
    const uid = sandbox.stub(mailboxQueries, "mailboxMessageUid").resolves(15);
    const upload = sandbox.stub(submission, "storeMailClientAttachments");
    expect(await copyMailClientMessage(role, destination, source)).toEqual({uidValidity: 4, uid: 15});
    expect(record.calledOnce).toBe(true);
    expect(record.firstCall.args[2]).toEqual("source-thread");
    expect(messageFind.calledOnce).toBe(true);
    expect(threadCreate.called).toBe(false);
    expect(uid.firstCall.args).toEqual([role, destination, messageId, "source-message"]);
    expect(source.threadId).toBe("source-thread");
    expect(upload.called).toBe(false);
  });

  it("throws away a superseded draft moved to Deleted instead of keeping it there", async () => {
    const draft = {id: "draft-message", _id: "draft-message", threadId: "draft-thread", messageId, direction: InboxMessageDirection.OUTBOUND, attachments: []} as unknown as InboxMessage;
    const destination = {name: "Deleted", folder: InboxThreadFolder.DELETED, userFolderId: null};
    (inboxThread.findById as sinon.SinonStub).returns({lean: async () => ({folder: InboxThreadFolder.DRAFTS})} as any);
    sandbox.stub(inboxMessage, "find").returns({select: () => ({lean: async () => [{direction: InboxMessageDirection.OUTBOUND}]})} as any);
    const discard = sandbox.stub(deleted, "permanentlyDeleteThread").resolves();
    const record = sandbox.stub(deleted, "recordThreadDeletion").resolves();
    expect(await copyMailClientMessage(role, destination, draft, true)).toEqual({uidValidity: 4, uid: null});
    expect(discard.calledOnceWith("draft-thread")).toBe(true);
    expect(record.called).toBe(false);
  });

  it("moves another role's email out of a shared folder without expecting it in the person's own mailbox", async () => {
    const shared = {id: "shared-message", threadId: "shared-thread", messageId, direction: InboxMessageDirection.INBOUND, attachments: []} as unknown as InboxMessage;
    (inboxThread.findById as sinon.SinonStub).returns({lean: async () => ({roleType: "footpaths", userFolderId: "folder-1", folder: InboxThreadFolder.INBOX})} as any);
    sandbox.stub(inboxMessage, "find").returns({select: () => ({lean: async () => [{direction: InboxMessageDirection.INBOUND}]}), lean: async () => [shared]} as any);
    const uid = sandbox.stub(mailboxQueries, "mailboxMessageUid").resolves(null);
    const record = sandbox.stub(deleted, "recordThreadDeletion").resolves();
    sandbox.stub(deleted, "restoreDeletedThread").resolves();
    const update = sandbox.stub(inboxThread, "updateOne").resolves({} as any);
    expect(await copyMailClientMessage(role, {name: "Deleted", folder: InboxThreadFolder.DELETED, userFolderId: null}, shared, true)).toEqual({uidValidity: 4, uid: null});
    expect(record.calledOnce).toBe(true);
    expect(await copyMailClientMessage(role, {name: "INBOX", folder: InboxThreadFolder.INBOX, userFolderId: null}, shared, true)).toEqual({uidValidity: 4, uid: null});
    expect(update.firstCall.args[1]).toEqual({$unset: {userFolderId: 1}});
    expect(uid.called).toBe(false);
  });

  it("keeps a draft copied rather than moved to Deleted", async () => {
    const draft = {id: "draft-message", _id: "draft-message", threadId: "draft-thread", messageId, direction: InboxMessageDirection.OUTBOUND, attachments: []} as unknown as InboxMessage;
    const destination = {name: "Deleted", folder: InboxThreadFolder.DELETED, userFolderId: null};
    (inboxThread.findById as sinon.SinonStub).returns({lean: async () => ({folder: InboxThreadFolder.DRAFTS, roleType: "chair"}), select: () => ({lean: async () => ({folder: InboxThreadFolder.DRAFTS})})} as any);
    const find = sandbox.stub(inboxMessage, "find").returns({lean: async () => []} as any);
    sandbox.stub(mailboxQueries, "mailboxMessageUid").resolves(7);
    const discard = sandbox.stub(deleted, "permanentlyDeleteThread").resolves();
    sandbox.stub(deleted, "recordThreadDeletion").resolves();
    expect(await copyMailClientMessage(role, destination, draft)).toEqual({uidValidity: 4, uid: 7});
    expect(discard.called).toBe(false);
    expect(find.calledOnceWith({threadId: "draft-thread"})).toBe(true);
  });

  it("only throws away a conversation that holds nothing but one draft", async () => {
    const deletedFolder = {name: "Deleted", folder: InboxThreadFolder.DELETED, userFolderId: null};
    const drafts = {folder: InboxThreadFolder.DRAFTS};
    const oneDraft = [{direction: InboxMessageDirection.OUTBOUND}];
    expect(discardsDraft(deletedFolder, true, drafts, oneDraft)).toBe(true);
    expect(discardsDraft(deletedFolder, false, drafts, oneDraft)).toBe(false);
    expect(discardsDraft({name: "Ideas", folder: InboxThreadFolder.DELETED, userFolderId: "folder-1"}, true, drafts, oneDraft)).toBe(false);
    expect(discardsDraft(deletedFolder, true, {folder: InboxThreadFolder.INBOX}, oneDraft)).toBe(false);
    expect(discardsDraft(deletedFolder, true, drafts, [{direction: InboxMessageDirection.INBOUND}])).toBe(false);
    expect(discardsDraft(deletedFolder, true, drafts, [...oneDraft, {direction: InboxMessageDirection.INBOUND}])).toBe(false);
  });

  it("does not report another message's identifier when the saved message is absent", async () => {
    sandbox.stub(inboxMessage, "findOne").returns({lean: async () => ({threadId: "thread-1", messageId, attachments: []})} as any);
    sandbox.stub(inboxMessage, "updateOne").resolves({} as any);
    sandbox.stub(inboxThread, "updateOne");
    sandbox.stub(inboxThread, "find").returns({select: () => ({lean: async () => []})} as any);
    sandbox.stub(mailboxQueries, "mailboxMessageUid").resolves(null);
    await expect(appendMailClientRfc822(role, sent, raw, member)).rejects.toThrow("without an IMAP identifier");
  });

  it("preserves independent drafts with the same subject and reply target", async () => {
    const drafts = {name: "Drafts", folder: InboxThreadFolder.DRAFTS, userFolderId: null};
    sandbox.stub(inboxMessage, "findOne").returns({lean: async () => null} as any);
    sandbox.stub(submission, "storeMailClientAttachments").resolves([]);
    sandbox.stub(inboxThread, "create").resolves({id: "draft-thread-new", _id: "draft-thread-new"} as any);
    sandbox.stub(inboxMessage, "create").resolves({
      toObject: () => ({threadId: "draft-thread-new", messageId, subject: "Local check", inReplyTo: null}),
      id: "draft-message-new",
      _id: "draft-message-new"
    } as any);
    sandbox.stub(inboxThread, "find").returns({select: () => ({lean: async () => [{_id: "draft-thread-old"}, {_id: "draft-thread-new"}]})} as any);
    sandbox.stub(inboxMessage, "find").returns({select: () => ({lean: async () => [
      {threadId: "draft-thread-old", messageId: "<older-draft@group.example.org.uk>", inReplyTo: null},
      {threadId: "draft-thread-new", messageId, inReplyTo: null}
    ]})} as any);
    const removedMessages = sandbox.stub(inboxMessage, "deleteMany").resolves({} as any);
    const removedThreads = sandbox.stub(inboxThread, "deleteMany").resolves({} as any);
    sandbox.stub(mailboxQueries, "mailboxMessageUid").resolves(8);
    expect(await appendMailClientRfc822(role, drafts, raw, member)).toEqual({uidValidity: 4, uid: 8});
    expect(removedMessages.called).toBe(false);
    expect(removedThreads.called).toBe(false);
  });

  it("gives a same-Message-ID draft autosave its own document identity and retires the previous draft", async () => {
    const drafts = {name: "Drafts", folder: InboxThreadFolder.DRAFTS, userFolderId: null};
    sandbox.stub(inboxMessage, "findOne").returns({lean: async () => ({id: "old-message", threadId: "old-thread", messageId, attachments: []})} as any);
    sandbox.stub(submission, "storeMailClientAttachments").resolves([]);
    sandbox.stub(inboxThread, "create").resolves({id: "new-thread"} as any);
    sandbox.stub(inboxMessage, "create").resolves({id: "new-message", toObject: () => ({threadId: "new-thread", messageId}), _id: "new-message"} as any);
    const uid = sandbox.stub(mailboxQueries, "mailboxMessageUid").resolves(12);
    const removedMessages = sandbox.stub(inboxMessage, "deleteMany").resolves({} as any);
    const removedThreads = sandbox.stub(inboxThread, "deleteMany").resolves({} as any);
    expect(await appendMailClientRfc822(role, drafts, raw, member)).toEqual({uidValidity: 4, uid: 12});
    expect(uid.firstCall.args).toEqual([role, drafts, messageId, "new-message"]);
    expect(removedMessages.calledWith({threadId: "old-thread"})).toBe(true);
    expect(removedThreads.calledWith({_id: "old-thread"})).toBe(true);
  });

  it("does not file an empty Outlook Sent stub as a conversation", async () => {
    const stub = Buffer.from(`From: "chair@group.example.org.uk" <nick@example.com>\r\nMessage-ID: <empty-stub@group.example.org.uk>\r\n\r\n`);
    sandbox.stub(inboxMessage, "findOne").returns({lean: async () => null} as any);
    sandbox.stub(inboxThread, "find").returns({select: () => ({lean: async () => []})} as any);
    const persistThread = sandbox.stub(inboxThread, "create");
    const persistMessage = sandbox.stub(inboxMessage, "create");
    sandbox.stub(submission, "storeMailClientAttachments").resolves([]);
    expect(await appendMailClientRfc822(role, sent, stub, member)).toEqual({uidValidity: 4, uid: 12});
    expect(persistThread.called).toBe(false);
    expect(persistMessage.called).toBe(false);
  });

  it("replaces an empty saved copy when the full message arrives", async () => {
    const existing = {
      threadId: "thread-1",
      messageId,
      direction: InboxMessageDirection.OUTBOUND,
      subject: "(no subject)",
      bodyHtml: null,
      bodyText: null,
      attachments: []
    };
    sandbox.stub(inboxMessage, "findOne").returns({lean: async () => existing} as any);
    const messageUpdate = sandbox.stub(inboxMessage, "updateOne").resolves({} as any);
    sandbox.stub(inboxThread, "updateOne");
    sandbox.stub(mailboxQueries, "mailboxMessageUid").resolves(11);
    sandbox.stub(submission, "storeMailClientAttachments").resolves([]);
    await appendMailClientRfc822(role, sent, raw, member);
    expect(messageUpdate.called).toBe(true);
    expect(messageUpdate.firstCall.args[1].$set.subject).toBe("Local check");
    expect(messageUpdate.firstCall.args[1].$set.bodyText).toContain("Test body");
  });

  it("reuses the existing Sent identifier when Outlook appends another draft version", async () => {
    sandbox.stub(inboxMessage, "findOne").returns({lean: async () => null} as any);
    sandbox.stub(submission, "storeMailClientAttachments").resolves([]);
    sandbox.stub(messageImport, "recordOutboundMessage").resolves({
      id: "existing-doc",
      threadId: "sent-thread",
      messageId
    } as any);
    const uid = sandbox.stub(mailboxQueries, "mailboxMessageUid").resolves(11);
    const later = Buffer.from(`From: chair@group.example.org.uk\r\nTo: alex.reed@example.com\r\nMessage-ID: <later-draft@group.example.org.uk>\r\nSubject: Local check\r\n\r\nEdited body\r\n`);
    expect(await appendMailClientRfc822(role, sent, later, member)).toEqual({uidValidity: 4, uid: 11});
    expect(uid.firstCall.args).toEqual([role, sent, messageId, "existing-doc"]);
  });

  it("stores the committee role as From when Outlook puts a personal address in the header", async () => {
    const outlook = Buffer.from(`From: "chair@group.example.org.uk" <nick@example.com>\r\nTo: alex.reed@example.com\r\nMessage-ID: <outlook-from@group.example.org.uk>\r\nSubject: Walk notes\r\n\r\nSee you Saturday\r\n`);
    sandbox.stub(inboxMessage, "findOne").returns({lean: async () => null} as any);
    sandbox.stub(submission, "storeMailClientAttachments").resolves([]);
    const recorded = sandbox.stub(messageImport, "recordOutboundMessage").resolves({threadId: "sent-thread"} as any);
    sandbox.stub(mailboxQueries, "mailboxMessageUid").resolves(11);
    await appendMailClientRfc822(role, sent, outlook, member);
    expect(recorded.firstCall.args[1].from).toEqual({name: "", email: "chair@group.example.org.uk"});
  });

  it("files a sent copy saved to Inbox into Sent", async () => {
    const inbox = {name: "INBOX", folder: InboxThreadFolder.INBOX, userFolderId: null};
    sandbox.stub(inboxMessage, "findOne").returns({lean: async () => null} as any);
    sandbox.stub(submission, "storeMailClientAttachments").resolves([]);
    const recorded = sandbox.stub(messageImport, "recordOutboundMessage").resolves({
      threadId: "sent-thread", messageId, subject: "Local check", inReplyTo: null
    } as any);
    sandbox.stub(inboxThread, "find").returns({select: () => ({lean: async () => []})} as any);
    sandbox.stub(mailboxQueries, "mailboxMessageUid").resolves(9);
    expect(await appendMailClientRfc822(role, inbox, raw, member)).toEqual({uidValidity: 4, uid: 9});
    expect(recorded.calledOnce).toBe(true);
  });

  it("rejects a new copy when its attachment cannot be stored", async () => {
    sandbox.stub(inboxMessage, "findOne").returns({lean: async () => null} as any);
    const store = sandbox.stub(submission, "storeMailClientAttachments").rejects(new Error("An attachment could not be stored"));
    const create = sandbox.stub(inboxThread, "create");
    await expect(appendMailClientRfc822(role, sent, raw, member)).rejects.toThrow("attachment could not be stored");
    expect(store.calledOnce).toBe(true);
    expect(create.called).toBe(false);
  });

  it("keeps the original sender of imported sent mail, and only files conversations that are nowhere else", async () => {
    const folder = {name: "Paths/Sent Items", folder: null, userFolderId: "folder-7"};
    const copied = Buffer.from(`From: Paths Team <paths@group.example.org.uk>\r\nTo: alex.reed@example.com\r\nMessage-ID: ${messageId}\r\nSubject: Stile broken\r\n\r\nReported\r\n`);
    sandbox.stub(inboxMessage, "findOne").returns({lean: async () => null} as any);
    sandbox.stub(submission, "storeMailClientAttachments").resolves([]);
    const inbound = sandbox.stub(messageImport, "storeInboundMessage");
    const outbound = sandbox.stub(messageImport, "recordOutboundMessage").resolves({threadId: "thread-9", importId: "import-1"} as any);
    const filed = sandbox.stub(inboxThread, "updateOne").resolves({} as any);
    await storeMailClientRfc822(role, folder, copied, {flags: [], readByMemberIds: [], importId: "import-1", quiet: true, sendingMemberName: null, mailboxAddress: "paths@group.example.org.uk", sentByMailbox: true});
    expect(inbound.called).toBe(false);
    expect(outbound.firstCall.args[1].from).toEqual({name: "Paths Team", email: "paths@group.example.org.uk"});
    expect(filed.firstCall.args).toEqual([{_id: "thread-9", folder: InboxThreadFolder.SENT}, {$set: {userFolderId: "folder-7", folder: InboxThreadFolder.INBOX}}]);
  });

  it("leaves an email this site already sent where it is when an import finds another copy", async () => {
    const folder = {name: "Paths/Sent Items", folder: null, userFolderId: "folder-7"};
    sandbox.stub(inboxMessage, "findOne").returns({lean: async () => null} as any);
    sandbox.stub(submission, "storeMailClientAttachments").resolves([]);
    sandbox.stub(messageImport, "recordOutboundMessage").resolves({threadId: "thread-9", messageId: "<site-sent@example.org>"} as any);
    const filed = sandbox.stub(inboxThread, "updateOne");
    const stored = await storeMailClientRfc822(role, folder, raw, {flags: [], readByMemberIds: [], importId: "import-1", quiet: true, sendingMemberName: null, mailboxAddress: "chair@group.example.org.uk", sentByMailbox: true});
    expect(stored.alreadyHeld).toBe(true);
    expect(filed.called).toBe(false);
  });

  it("keeps an imported Inbox email in Inbox even when the role sent it", async () => {
    const inbox = {name: "INBOX", folder: InboxThreadFolder.INBOX, userFolderId: null};
    sandbox.stub(inboxMessage, "findOne").returns({lean: async () => null} as any);
    sandbox.stub(submission, "storeMailClientAttachments").resolves([]);
    const inbound = sandbox.stub(messageImport, "storeInboundMessage").resolves({threadId: "thread-9"} as any);
    const outbound = sandbox.stub(messageImport, "recordOutboundMessage");
    await storeMailClientRfc822(role, inbox, raw, {flags: [], readByMemberIds: [], importId: "import-1", quiet: true, sendingMemberName: null, mailboxAddress: "chair@group.example.org.uk", sentByMailbox: true});
    expect(outbound.called).toBe(false);
    expect(inbound.firstCall.args[2]).toBe(InboxThreadFolder.INBOX);
    expect(inbound.firstCall.args[1]).toMatchObject({direction: InboxMessageDirection.INBOUND, importId: "import-1"});
  });
});

describe("mail application copied message dates and read state", () => {
  const now = Date.UTC(2026, 10, 30, 12, 0);

  it("uses the message's own date, and today for a missing, invalid or future date", () => {
    expect(mailClientMessageDate(dateTimeFromMillis(Date.UTC(2019, 0, 2)).toJSDate(), now)).toEqual(Date.UTC(2019, 0, 2));
    expect(mailClientMessageDate(undefined, now)).toEqual(now);
    expect(mailClientMessageDate(dateTimeFromIso("not a date").toJSDate(), now)).toEqual(now);
    expect(mailClientMessageDate(dateTimeFromMillis(now + 2 * 60 * 1000).toJSDate(), now)).toEqual(now);
    expect(mailClientMessageDate(dateTimeFromMillis(now + 24 * 60 * 60 * 1000).toJSDate(), now)).toEqual(now);
  });

  it("reads the Seen flag whatever its case", () => {
    expect(appendFlagsSeen(["\\Seen", "\\Flagged"])).toBe(true);
    expect(appendFlagsSeen(["\\SEEN"])).toBe(true);
    expect(appendFlagsSeen(["\\Flagged"])).toBe(false);
  });

  it("stores read or day-old copies quietly and notifies for recent unread ones", () => {
    expect(quietAppend(true, now, now)).toBe(true);
    expect(quietAppend(false, now - 2 * 24 * 60 * 60 * 1000, now)).toBe(true);
    expect(quietAppend(false, now - 60 * 1000, now)).toBe(false);
  });
});
