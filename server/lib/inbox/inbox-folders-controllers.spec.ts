import expect from "expect";
import sinon from "sinon";
import { afterEach, describe, it } from "mocha";
import * as access from "./inbox-access";
import * as counts from "./inbox-unread-counts";
import { inboxFolder } from "../mongo/models/inbox-folder";
import { inboxThread } from "../mongo/models/inbox-thread";
import { foldersExcludedFromInboxList, InboxFolderDeleteContents } from "../../../projects/ngx-ramblers/src/app/models/inbox.model";
import { createInboxFolder, deleteInboxFolder, listInboxFolders, moveThreadsToUserFolder, setInboxFolderRole } from "./inbox-folders-controllers";
import * as deleted from "./inbox-deleted";

describe("inbox folder controllers", () => {
  const sandbox = sinon.createSandbox();
  afterEach(() => sandbox.restore());

  it("lists folders with unread counts for the member", async () => {
    sandbox.stub(access, "permittedInboxRoleTypes").resolves(["webmaster"]);
    sandbox.stub(access, "requestingMemberId").returns("member-1");
    sandbox.stub(inboxFolder, "find").returns({sort: () => ({lean: async () => [{_id: "folder-1", name: "Walks", sortIndex: 0}]})} as any);
    sandbox.stub(counts, "conversationCount").resolves(2);
    const response = {json: sandbox.spy(), status: sandbox.stub().returnsThis()};
    await listInboxFolders({user: {memberId: "member-1"}} as any, response as any);
    expect(response.json.firstCall.args[0].response.folders).toEqual([
      {id: "folder-1", name: "Walks", slug: "walks", sortIndex: 0, unreadCount: 2, parentId: null, roleType: null}
    ]);
  });

  it("omits leftover folders that mail clients renamed into Deleted", async () => {
    sandbox.stub(access, "permittedInboxRoleTypes").resolves(["webmaster"]);
    sandbox.stub(access, "requestingMemberId").returns("member-1");
    sandbox.stub(inboxFolder, "find").returns({sort: () => ({lean: async () => [
      {_id: "folder-1", name: "Walks", sortIndex: 0},
      {_id: "folder-2", name: "Deleted/Mongo2", slug: "deleted-mongo-2", sortIndex: 1}
    ]})} as any);
    sandbox.stub(counts, "conversationCount").resolves(0);
    const response = {json: sandbox.spy(), status: sandbox.stub().returnsThis()};
    await listInboxFolders({user: {memberId: "member-1"}} as any, response as any);
    expect(response.json.firstCall.args[0].response.folders.map(folder => folder.name)).toEqual(["Walks"]);
  });

  it("creates a folder with the next sort index", async () => {
    sandbox.stub(access, "requestingMemberId").returns("member-1");
    sandbox.stub(inboxFolder, "findOne").returns({sort: () => ({select: () => ({lean: async () => ({sortIndex: 3})})})} as any);
    sandbox.stub(inboxFolder, "find").returns({select: () => ({lean: async () => []})} as any);
    sandbox.stub(inboxFolder, "create").resolves({_id: "folder-2", name: "Minutes", slug: "minutes", sortIndex: 4, createdByMemberId: "member-1"});
    const response = {json: sandbox.spy(), status: sandbox.stub().returnsThis()};
    await createInboxFolder({body: {name: "  Minutes  "}} as any, response as any);
    expect(response.json.firstCall.args[0].response).toMatchObject({id: "folder-2", name: "Minutes", slug: "minutes", sortIndex: 4, unreadCount: 0});
  });

  it("refuses to create a folder under Deleted", async () => {
    const response = {json: sandbox.spy(), status: sandbox.stub().returnsThis()};
    await createInboxFolder({body: {name: "Deleted/Mongo2"}} as any, response as any);
    expect(response.status.calledWith(400)).toBe(true);
    expect(response.json.firstCall.args[0].error).toBe("A folder cannot be created in Deleted");
  });

  it("files conversations into a folder and leaves junk and sent alone", async () => {
    sandbox.stub(access, "permittedInboxRoleTypes").resolves(["webmaster"]);
    sandbox.stub(inboxFolder, "exists").resolves(true);
    const updateMany = sandbox.stub(inboxThread, "updateMany").resolves({matchedCount: 1, modifiedCount: 1});
    const response = {json: sandbox.spy(), status: sandbox.stub().returnsThis()};
    await moveThreadsToUserFolder({
      body: {threadIds: ["thread-1"], userFolderId: "folder-1"}
    } as any, response as any);
    expect(updateMany.firstCall.args[0]._id).toEqual({$in: ["thread-1"]});
    expect(updateMany.firstCall.args[0].folder).toEqual({$nin: foldersExcludedFromInboxList()});
    expect(updateMany.firstCall.args[1]).toEqual({$set: {userFolderId: "folder-1"}});
    expect(response.json.firstCall.args[0].response).toEqual({matched: 1, modified: 1});
  });

  it("returns filed conversations to the inbox when a folder and its subfolders are deleted", async () => {
    sandbox.stub(access, "permittedInboxRoleTypes").resolves(["webmaster"]);
    sandbox.stub(inboxFolder, "findOne").returns({lean: async () => ({_id: "folder-1", name: "Walks"})} as any);
    sandbox.stub(inboxFolder, "find").returns({select: () => ({lean: async () => [
      {_id: "folder-1", name: "Walks", sortIndex: 0, parentId: null},
      {_id: "folder-2", name: "2025", sortIndex: 1, parentId: "folder-1"},
      {_id: "folder-3", name: "Other", sortIndex: 2, parentId: null}
    ]})} as any);
    const unfile = sandbox.stub(inboxThread, "updateMany").resolves({matchedCount: 2, modifiedCount: 2});
    const remove = sandbox.stub(inboxFolder, "deleteMany").resolves({deletedCount: 2});
    const response = {json: sandbox.spy(), status: sandbox.stub().returnsThis()};
    await deleteInboxFolder({params: {id: "folder-1"}, query: {contents: InboxFolderDeleteContents.INBOX}} as any, response as any);
    expect(unfile.firstCall.args[0]).toMatchObject({userFolderId: "folder-1"});
    expect(unfile.firstCall.args[1]).toEqual({$unset: {userFolderId: 1}});
    expect(unfile.secondCall.args[0]).toMatchObject({userFolderId: "folder-2"});
    expect(remove.firstCall.args[0]).toMatchObject({_id: {$in: ["folder-1", "folder-2"]}});
    expect(response.json.firstCall.args[0].response).toEqual({deleted: true, contents: InboxFolderDeleteContents.INBOX});
  });

  it("moves conversations in a folder and its subfolders to Deleted when that option is chosen", async () => {
    sandbox.stub(access, "permittedInboxRoleTypes").resolves(["webmaster"]);
    sandbox.stub(inboxFolder, "findOne").returns({lean: async () => ({_id: "folder-1", name: "Walks"})} as any);
    sandbox.stub(inboxFolder, "find").returns({select: () => ({lean: async () => [
      {_id: "folder-1", name: "Walks", sortIndex: 0, parentId: null},
      {_id: "folder-2", name: "2025", sortIndex: 1, parentId: "folder-1"},
      {_id: "folder-3", name: "Other", sortIndex: 2, parentId: null}
    ]})} as any);
    const toDeleted = sandbox.stub(deleted, "moveUserFolderThreadsToDeleted").resolves();
    const remove = sandbox.stub(inboxFolder, "deleteMany").resolves({deletedCount: 2});
    const unfile = sandbox.stub(inboxThread, "updateMany");
    const response = {json: sandbox.spy(), status: sandbox.stub().returnsThis()};
    await deleteInboxFolder({params: {id: "folder-1"}, query: {contents: InboxFolderDeleteContents.DELETED}} as any, response as any);
    expect(toDeleted.calledWith("folder-1")).toBe(true);
    expect(toDeleted.calledWith("folder-2")).toBe(true);
    expect(unfile.called).toBe(false);
    expect(remove.called).toBe(true);
    expect(response.json.firstCall.args[0].response).toEqual({deleted: true, contents: InboxFolderDeleteContents.DELETED});
  });

  it("refuses to delete a folder holding a subfolder that belongs to another role", async () => {
    sandbox.stub(access, "permittedInboxRoleTypes").resolves(["webmaster"]);
    sandbox.stub(inboxFolder, "findOne").returns({lean: async () => ({_id: "folder-1", name: "Walks"})} as any);
    sandbox.stub(inboxFolder, "find").returns({select: () => ({lean: async () => [
      {_id: "folder-1", name: "Walks", sortIndex: 0, parentId: null},
      {_id: "folder-2", name: "Accounts", sortIndex: 1, parentId: "folder-1", roleType: "treasurer"}
    ]})} as any);
    const unfile = sandbox.stub(inboxThread, "updateMany");
    const remove = sandbox.stub(inboxFolder, "deleteMany");
    const response = {json: sandbox.spy(), status: sandbox.stub().returnsThis()};
    await deleteInboxFolder({params: {id: "folder-1"}, query: {contents: InboxFolderDeleteContents.INBOX}} as any, response as any);
    expect(response.status.calledWith(403)).toBe(true);
    expect(unfile.called).toBe(false);
    expect(remove.called).toBe(false);
  });

  it("limits a folder and every folder inside it to one role", async () => {
    sandbox.stub(access, "committeeRoleTypes").resolves(["prow-admin", "treasurer"]);
    sandbox.stub(inboxFolder, "find").returns({lean: async () => [
      {_id: "prow", name: "PROW", sortIndex: 0, parentId: null, roleType: null},
      {_id: "archive", name: "Archive", sortIndex: 1, parentId: "prow", roleType: "prow-admin"},
      {_id: "walks", name: "Walks", sortIndex: 2, parentId: null, roleType: null}
    ]} as any);
    const update = sandbox.stub(inboxFolder, "updateMany").resolves({} as any);
    sandbox.stub(inboxFolder, "findOne").returns({lean: async () => ({_id: "prow", name: "PROW", sortIndex: 0, roleType: "prow-admin"})} as any);
    const response = {json: sandbox.spy(), status: sandbox.stub().returnsThis()};
    await setInboxFolderRole({user: {memberAdmin: true}, params: {id: "prow"}, body: {roleType: "prow-admin"}} as any, response as any);
    expect(update.firstCall.args[0]).toMatchObject({_id: {$in: ["prow", "archive"]}});
    expect(update.firstCall.args[1]).toEqual({$set: {roleType: "prow-admin"}});
    expect(response.json.firstCall.args[0].response.roleType).toBe("prow-admin");
  });

  it("only lets a member administrator change who sees a folder", async () => {
    const find = sandbox.stub(inboxFolder, "find");
    const update = sandbox.stub(inboxFolder, "updateMany");
    const response = {json: sandbox.spy(), status: sandbox.stub().returnsThis()};
    await setInboxFolderRole({user: {memberId: "member-1", memberAdmin: false}, params: {id: "prow"}, body: {roleType: null}} as any, response as any);
    expect(response.status.calledWith(403)).toBe(true);
    expect(find.called).toBe(false);
    expect(update.called).toBe(false);
  });

  it("refuses a role that is not on the committee", async () => {
    sandbox.stub(access, "committeeRoleTypes").resolves(["webmaster"]);
    sandbox.stub(inboxFolder, "find").returns({lean: async () => [{_id: "walks", name: "Walks", sortIndex: 0, parentId: null}]} as any);
    const update = sandbox.stub(inboxFolder, "updateMany");
    const response = {json: sandbox.spy(), status: sandbox.stub().returnsThis()};
    await setInboxFolderRole({user: {memberAdmin: true}, params: {id: "walks"}, body: {roleType: "made-up"}} as any, response as any);
    expect(response.status.calledWith(400)).toBe(true);
    expect(update.called).toBe(false);
  });

  it("refuses to change a folder when a folder inside it belongs to another role", async () => {
    sandbox.stub(access, "committeeRoleTypes").resolves(["secretary", "treasurer"]);
    sandbox.stub(inboxFolder, "find").returns({lean: async () => [
      {_id: "committee", name: "Committee", sortIndex: 0, parentId: null, roleType: "secretary"},
      {_id: "minutes", name: "Minutes", sortIndex: 1, parentId: "committee", roleType: "secretary"},
      {_id: "finance", name: "Finance", sortIndex: 2, parentId: "committee", roleType: "treasurer"}
    ]} as any);
    const update = sandbox.stub(inboxFolder, "updateMany");
    const response = {json: sandbox.spy(), status: sandbox.stub().returnsThis()};
    await setInboxFolderRole({user: {memberAdmin: true}, params: {id: "committee"}, body: {roleType: null}} as any, response as any);
    expect(response.status.calledWith(409)).toBe(true);
    expect(response.json.firstCall.args[0].error).toContain("Finance");
    expect(update.called).toBe(false);
  });
});
