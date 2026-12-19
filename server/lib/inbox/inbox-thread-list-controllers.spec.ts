import expect from "expect";
import sinon from "sinon";
import {afterEach, describe, it} from "mocha";
import * as access from "./inbox-access";
import * as counts from "./inbox-unread-counts";
import * as imports from "./inbox-message-import";
import {inboxThread} from "../mongo/models/inbox-thread";
import {inboxMessage} from "../mongo/models/inbox-message";
import {listInboxThreads, readInboxUnreadCounts} from "./inbox-thread-list-controllers";
import {foldersExcludedFromInboxList, InboxMessageDirection, InboxThreadFolder, InboxUserFolderQuery, InboxViewScope} from "../../../projects/ngx-ramblers/src/app/models/inbox.model";

describe("inbox read controllers", () => {
  const sandbox = sinon.createSandbox();
  afterEach(() => sandbox.restore());

  function reader(sharedFolderIds: string[] = []): void {
    sandbox.stub(access, "inboxAccessForMember").resolves({assignedRoleTypes: ["general"], roleTypes: ["general"], sharedFolderIds, junkAllowed: false, junkHiddenRoleTypes: []});
  }

  it("repeatedly lists the same messages without repairing their filing or read state", async () => {
    const thread = {_id: "thread-1", roleType: "general", folder: InboxThreadFolder.INBOX, lastDirection: InboxMessageDirection.INBOUND, unread: true, readByMemberIds: []};
    reader();
    sandbox.stub(counts, "conversationCount").resolves(1);
    sandbox.stub(inboxThread, "find").returns({sort: () => ({skip: () => ({limit: () => ({lean: async () => [thread]})})})} as any);
    sandbox.stub(inboxMessage, "aggregate").resolves([{_id: "thread-1", from: {email: "chair@group.example.org.uk"}, to: [{email: "alex@example.com"}]}]);
    const repair = sandbox.stub(imports, "reclassifyOwnSentInboundMessages");
    const threadUpdate = sandbox.stub(inboxThread, "updateOne");
    const messageUpdate = sandbox.stub(inboxMessage, "updateOne");
    const response = {json: sandbox.spy(), status: sandbox.stub().returnsThis()};
    const request = {query: {}, user: {memberId: "member-1"}};
    await listInboxThreads(request as any, response as any);
    await listInboxThreads(request as any, response as any);
    expect(response.json.firstCall.args[0]).toEqual(response.json.secondCall.args[0]);
    expect(response.json.firstCall.args[0].response.threads[0]).toMatchObject(thread);
    expect(repair.called).toBe(false);
    expect(threadUpdate.called).toBe(false);
    expect(messageUpdate.called).toBe(false);
  });

  it("lists sent mail newest first, reading whole conversations only for the page shown", async () => {
    const stored = ["one", "two", "three"].map((subject, index) => ({_id: `${index + 1}`.repeat(24), roleType: "general", subject, slug: subject, unread: false}));
    const messages = stored.map((thread, index) => ({threadId: thread._id, messageId: `<${thread.subject}>`, subject: thread.subject, from: {email: "chair@group.example.org.uk"}, to: [{email: "alex@example.com"}], sentAt: index + 1}));
    reader();
    sandbox.stub(inboxMessage, "find").returns({select: () => ({lean: async () => messages})} as any);
    const find = sandbox.stub(inboxThread, "find").callsFake(((filter: any) => {
      const matching = stored.filter(thread => filter._id.$in.map(String).includes(thread._id));
      return {select: () => ({lean: async () => matching.map(thread => ({_id: thread._id, unread: thread.unread}))}), lean: async () => matching};
    }) as any);
    const response = {json: sandbox.spy(), status: sandbox.stub().returnsThis()};
    await listInboxThreads({query: {folder: InboxThreadFolder.SENT, limit: "2"}, user: {memberId: "member-1"}} as any, response as any);
    const listed = response.json.firstCall.args[0].response;
    expect(listed.totalCount).toBe(3);
    expect(listed.threads.map((thread: any) => [thread.slug, thread.sentMessageId])).toEqual([["three", "<three>"], ["two", "<two>"]]);
    expect((find.secondCall.args[0] as any)._id.$in.map(String)).toEqual([stored[2]._id, stored[1]._id]);
  });

  it("counts unread mail without starting a repair", async () => {
    sandbox.stub(access, "permittedInboxRoleTypes").resolves(["general"]);
    sandbox.stub(access, "assignedInboxRoleTypesForMember").resolves(["general"]);
    sandbox.stub(counts, "conversationCount").resolves(2);
    sandbox.stub(counts, "conversationCountsByRole").resolves([{roleType: "general", count: 2}] as any);
    const repair = sandbox.stub(imports, "reclassifyOwnSentInboundMessages");
    const update = sandbox.stub(inboxThread, "updateOne");
    const response = {json: sandbox.spy(), status: sandbox.stub().returnsThis()};
    await readInboxUnreadCounts({query: {}, user: {memberId: "member-1"}} as any, response as any);
    expect(response.json.firstCall.args[0].response.total).toBe(2);
    expect(repair.called).toBe(false);
    expect(update.called).toBe(false);
  });

  it("lists the inbox without conversations that are filed in a user folder", async () => {
    reader();
    sandbox.stub(counts, "conversationCount").resolves(0);
    const find = sandbox.stub(inboxThread, "find").returns({sort: () => ({skip: () => ({limit: () => ({lean: async () => []})})})} as any);
    sandbox.stub(inboxMessage, "aggregate").resolves([]);
    const response = {json: sandbox.spy(), status: sandbox.stub().returnsThis()};
    await listInboxThreads({query: {}, user: {memberId: "member-1"}} as any, response as any);
    expect(find.firstCall.args[0].userFolderId).toBe(null);
  });

  it("lists a user folder by id", async () => {
    reader();
    sandbox.stub(counts, "conversationCount").resolves(0);
    const find = sandbox.stub(inboxThread, "find").returns({sort: () => ({skip: () => ({limit: () => ({lean: async () => []})})})} as any);
    sandbox.stub(inboxMessage, "aggregate").resolves([]);
    const response = {json: sandbox.spy(), status: sandbox.stub().returnsThis()};
    await listInboxThreads({query: {userFolderId: "folder-1"}, user: {memberId: "member-1"}} as any, response as any);
    expect(find.firstCall.args[0].userFolderId).toBe("folder-1");
  });

  it("lists every email in a folder shared with the member, but not when they ask for one inbox or their own inboxes", async () => {
    reader(["folder-1"]);
    sandbox.stub(counts, "conversationCount").resolves(0);
    const find = sandbox.stub(inboxThread, "find").returns({sort: () => ({skip: () => ({limit: () => ({lean: async () => []})})})} as any);
    sandbox.stub(inboxMessage, "aggregate").resolves([]);
    const filterFor = async (query: object): Promise<any> => {
      await listInboxThreads({query: {userFolderId: "folder-1", ...query}, user: {memberId: "member-1"}} as any, {json: sandbox.spy(), status: sandbox.stub().returnsThis()} as any);
      return find.lastCall.args[0];
    };
    expect((await filterFor({unreadOnly: "true"})).$and).toEqual([{$or: [{roleType: {$in: ["general"]}}, {userFolderId: {$in: ["folder-1"]}, folder: {$nin: foldersExcludedFromInboxList()}}]}]);
    expect(await filterFor({roleType: "general"})).toMatchObject({roleType: "general"});
    expect(await filterFor({scope: InboxViewScope.ASSIGNED_ROLES})).toMatchObject({roleType: {$in: ["general"]}});
  });

  it("lists conversations from every user folder", async () => {
    reader();
    sandbox.stub(counts, "conversationCount").resolves(0);
    const find = sandbox.stub(inboxThread, "find").returns({sort: () => ({skip: () => ({limit: () => ({lean: async () => []})})})} as any);
    sandbox.stub(inboxMessage, "aggregate").resolves([]);
    const response = {json: sandbox.spy(), status: sandbox.stub().returnsThis()};
    await listInboxThreads({query: {userFolderId: InboxUserFolderQuery.ALL}, user: {memberId: "member-1"}} as any, response as any);
    expect(find.firstCall.args[0].userFolderId).toEqual({$ne: null});
  });
});
