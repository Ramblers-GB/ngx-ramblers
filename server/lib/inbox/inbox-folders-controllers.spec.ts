import expect from "expect";
import sinon from "sinon";
import { afterEach, describe, it } from "mocha";
import * as access from "./inbox-access";
import * as counts from "./inbox-unread-counts";
import { inboxFolder } from "../mongo/models/inbox-folder";
import { inboxThread } from "../mongo/models/inbox-thread";
import { foldersExcludedFromInboxList, InboxFolderDeleteContents } from "../../../projects/ngx-ramblers/src/app/models/inbox.model";
import { createInboxFolder, deleteInboxFolder, listInboxFolders, moveInboxFolder, moveThreadsToUserFolder, renameInboxFolder, setInboxFolderRole } from "./inbox-folders-controllers";
import * as deleted from "./inbox-deleted";

describe("inbox folder controllers", () => {
  const sandbox = sinon.createSandbox();
  afterEach(() => sandbox.restore());

  function member(folderRoleTypes: string[], readableRoleTypes: string[] = folderRoleTypes, unreadableFolderIds: string[] = [], sharedFolderIds: string[] = []): void {
    sandbox.stub(access, "permittedInboxRoleTypes").resolves(readableRoleTypes);
    sandbox.stub(access, "inboxFolderRequester").resolves({folderRoleTypes, readableRoleTypes, sharedFolderIds});
    sandbox.stub(inboxThread, "distinct").resolves(unreadableFolderIds);
  }

  it("lists folders with unread counts for the member", async () => {
    member(["webmaster"]);
    sandbox.stub(access, "requestingMemberId").returns("member-1");
    sandbox.stub(inboxFolder, "find").returns({sort: () => ({lean: async () => [{_id: "folder-1", name: "Walks", sortIndex: 0}]})} as any);
    sandbox.stub(counts, "conversationCount").resolves(2);
    const response = {json: sandbox.spy(), status: sandbox.stub().returnsThis()};
    await listInboxFolders({user: {memberId: "member-1"}} as any, response as any);
    expect(response.json.firstCall.args[0].response.folders).toEqual([
      {id: "folder-1", name: "Walks", slug: "walks", sortIndex: 0, unreadCount: 2, parentId: null, roleType: null, sharedRoleTypes: [], holdsHiddenFolders: false, holdsUnreadableMail: false}
    ]);
  });

  it("says a folder cannot be deleted when it holds one the member cannot see", async () => {
    member(["secretary"]);
    sandbox.stub(counts, "conversationCount").resolves(0);
    sandbox.stub(inboxFolder, "find").returns({sort: () => ({lean: async () => [
      {_id: "shared", name: "Shared", sortIndex: 0, parentId: null},
      {_id: "finance", name: "Finance", sortIndex: 1, parentId: "shared", roleType: "treasurer"},
      {_id: "minutes", name: "Minutes", sortIndex: 2, parentId: null, roleType: "secretary"}
    ]})} as any);
    const response = {json: sandbox.spy(), status: sandbox.stub().returnsThis()};
    await listInboxFolders({user: {memberId: "member-1"}} as any, response as any);
    expect(response.json.firstCall.args[0].response.folders.map(folder => [folder.name, folder.holdsHiddenFolders])).toEqual([["Shared", true], ["Minutes", false]]);
  });

  it("shows a folder only to the roles ticked for it, not to everyone who can read one of their inboxes", async () => {
    member(["treasurer"], ["treasurer", "secretary"]);
    sandbox.stub(counts, "conversationCount").resolves(0);
    sandbox.stub(inboxFolder, "find").returns({sort: () => ({lean: async () => [
      {_id: "shared", name: "Shared", sortIndex: 0, roleType: "chair", sharedRoleTypes: ["secretary"]},
      {_id: "open", name: "Open", sortIndex: 1, roleType: null}
    ]})} as any);
    const response = {json: sandbox.spy(), status: sandbox.stub().returnsThis()};
    await listInboxFolders({user: {memberId: "member-1"}} as any, response as any);
    expect(response.json.firstCall.args[0].response.folders.map(folder => folder.name)).toEqual(["Open"]);
  });

  it("says a folder holds unreadable emails when a folder inside it does", async () => {
    member(["secretary"], ["secretary"], ["minutes"]);
    sandbox.stub(counts, "conversationCount").resolves(0);
    sandbox.stub(inboxFolder, "find").returns({sort: () => ({lean: async () => [
      {_id: "shared", name: "Shared", sortIndex: 0, parentId: null},
      {_id: "minutes", name: "Minutes", sortIndex: 1, parentId: "shared"},
      {_id: "walks", name: "Walks", sortIndex: 2, parentId: null}
    ]})} as any);
    const response = {json: sandbox.spy(), status: sandbox.stub().returnsThis()};
    await listInboxFolders({user: {memberId: "member-1"}} as any, response as any);
    expect(response.json.firstCall.args[0].response.folders.map(folder => folder.holdsUnreadableMail)).toEqual([true, true, false]);
  });

  it("refuses to delete a folder holding emails the member cannot read, whatever happens to its mail", async () => {
    member(["webmaster"], ["webmaster"], ["folder-1"]);
    sandbox.stub(inboxFolder, "findOne").returns({lean: async () => ({_id: "folder-1", name: "Walks"})} as any);
    sandbox.stub(inboxFolder, "find").returns({select: () => ({lean: async () => [{_id: "folder-1", name: "Walks", sortIndex: 0, parentId: null}]})} as any);
    const toDeleted = sandbox.stub(deleted, "moveUserFolderThreadsToDeleted");
    const unfile = sandbox.stub(inboxThread, "updateMany");
    const remove = sandbox.stub(inboxFolder, "deleteMany");
    await [InboxFolderDeleteContents.DELETED, InboxFolderDeleteContents.INBOX].reduce(async (previous, contents) => {
      await previous;
      const response = {json: sandbox.spy(), status: sandbox.stub().returnsThis()};
      await deleteInboxFolder({params: {id: "folder-1"}, query: {contents}} as any, response as any);
      expect(response.status.calledWith(403)).toBe(true);
      expect(response.json.firstCall.args[0].error).toBe("This folder holds emails you can't read, so it can't be deleted");
    }, Promise.resolve());
    expect(toDeleted.called || unfile.called || remove.called).toBe(false);
  });

  it("refuses to move a folder holding one the member cannot see", async () => {
    member(["webmaster"]);
    sandbox.stub(inboxFolder, "find").returns({lean: async () => [
      {_id: "walks", name: "Walks", sortIndex: 0, parentId: null},
      {_id: "accounts", name: "Accounts", sortIndex: 1, parentId: "walks", roleType: "treasurer"},
      {_id: "archive", name: "Archive", sortIndex: 2, parentId: null, roleType: "webmaster"}
    ]} as any);
    const update = sandbox.stub(inboxFolder, "updateOne");
    const updateMany = sandbox.stub(inboxFolder, "updateMany");
    const response = {json: sandbox.spy(), status: sandbox.stub().returnsThis()};
    await moveInboxFolder({params: {id: "walks"}, body: {parentId: "archive"}} as any, response as any);
    expect(response.status.calledWith(403)).toBe(true);
    expect(update.called || updateMany.called).toBe(false);
  });

  it("refuses to move a folder into a shared one when that would share emails the member cannot read", async () => {
    member(["webmaster"], ["webmaster"], ["walks"]);
    sandbox.stub(inboxFolder, "find").returns({lean: async () => [
      {_id: "walks", name: "Walks", sortIndex: 0, parentId: null},
      {_id: "archive", name: "Archive", sortIndex: 1, parentId: null, roleType: "webmaster"}
    ]} as any);
    const update = sandbox.stub(inboxFolder, "updateOne");
    const updateMany = sandbox.stub(inboxFolder, "updateMany");
    const response = {json: sandbox.spy(), status: sandbox.stub().returnsThis()};
    await moveInboxFolder({params: {id: "walks"}, body: {parentId: "archive"}} as any, response as any);
    expect(response.status.calledWith(403)).toBe(true);
    expect(response.json.firstCall.args[0].error).toBe("This folder holds emails you can't read, so it can't be moved");
    expect(update.called || updateMany.called).toBe(false);
  });

  it("counts every unread email in a folder shared with the member, and only readable ones elsewhere", async () => {
    member(["webmaster"], ["webmaster"], [], ["shared"]);
    const count = sandbox.stub(counts, "conversationCount").resolves(1);
    sandbox.stub(inboxFolder, "find").returns({sort: () => ({lean: async () => [
      {_id: "shared", name: "Shared", sortIndex: 0, roleType: "webmaster"},
      {_id: "open", name: "Open", sortIndex: 1, roleType: null}
    ]})} as any);
    await listInboxFolders({user: {memberId: "member-1"}} as any, {json: sandbox.spy(), status: sandbox.stub().returnsThis()} as any);
    expect(count.firstCall.args[0].roleType).toBeUndefined();
    expect(count.secondCall.args[0].roleType).toEqual({$in: ["webmaster"]});
    expect((inboxThread.distinct as sinon.SinonStub).firstCall.args[1].userFolderId).toEqual({$in: ["open"]});
  });

  it("refuses to rename a folder, or file emails in one, that the member cannot see", async () => {
    member(["webmaster"]);
    sandbox.stub(inboxFolder, "findOne").returns({lean: async () => ({_id: "accounts", name: "Accounts", roleType: "treasurer"})} as any);
    const rename = sandbox.stub(inboxFolder, "findOneAndUpdate");
    const file = sandbox.stub(inboxThread, "updateMany");
    const renamed = {json: sandbox.spy(), status: sandbox.stub().returnsThis()};
    const filed = {json: sandbox.spy(), status: sandbox.stub().returnsThis()};
    await renameInboxFolder({params: {id: "accounts"}, body: {name: "Money"}} as any, renamed as any);
    await moveThreadsToUserFolder({body: {threadIds: ["thread-1"], userFolderId: "accounts"}} as any, filed as any);
    expect(renamed.status.calledWith(404) && filed.status.calledWith(404)).toBe(true);
    expect(rename.called || file.called).toBe(false);
  });

  it("lists every folder only when a member administrator asks for them", async () => {
    member(["webmaster"]);
    sandbox.stub(inboxFolder, "find").returns({sort: () => ({lean: async () => [{_id: "finance", name: "Finance", sortIndex: 0, roleType: "treasurer"}]})} as any);
    sandbox.stub(counts, "conversationCount").resolves(0);
    const listed = async (memberAdmin: boolean) => {
      const response = {json: sandbox.spy(), status: sandbox.stub().returnsThis()};
      await listInboxFolders({user: {memberId: "member-1", memberAdmin}, query: {allFolders: "true"}} as any, response as any);
      return response.json.firstCall.args[0].response.folders.map(folder => folder.name);
    };
    expect(await listed(true)).toEqual(["Finance"]);
    expect(await listed(false)).toEqual([]);
  });

  it("shares a folder and the ones inside it with several roles, keeping its current role first", async () => {
    sandbox.stub(access, "committeeRoleTypes").resolves(["prow-admin", "secretary", "webmaster"]);
    sandbox.stub(inboxFolder, "find").returns({lean: async () => [
      {_id: "prow", name: "PROW", sortIndex: 0, parentId: null, roleType: "prow-admin"},
      {_id: "archive", name: "Archive", sortIndex: 1, parentId: "prow", roleType: "prow-admin"}
    ]} as any);
    const update = sandbox.stub(inboxFolder, "updateMany").resolves({} as any);
    sandbox.stub(inboxFolder, "findOne").returns({lean: async () => ({_id: "prow", name: "PROW", sortIndex: 0, roleType: "prow-admin", sharedRoleTypes: ["secretary", "webmaster"]})} as any);
    const response = {json: sandbox.spy(), status: sandbox.stub().returnsThis()};
    await setInboxFolderRole({user: {memberAdmin: true}, params: {id: "prow"}, body: {roleTypes: ["secretary", "prow-admin", "webmaster"]}} as any, response as any);
    expect(update.firstCall.args[0]).toMatchObject({_id: {$in: ["prow", "archive"]}});
    expect(update.firstCall.args[1]).toEqual({$set: {roleType: "prow-admin", sharedRoleTypes: ["secretary", "webmaster"]}});
    expect(response.json.firstCall.args[0].response.sharedRoleTypes).toEqual(["secretary", "webmaster"]);
  });

  it("refuses a request without a list of roles, so a folder is never opened to everyone by mistake", async () => {
    sandbox.stub(inboxFolder, "find").returns({lean: async () => [{_id: "prow", name: "PROW", sortIndex: 0, parentId: null, roleType: "prow-admin"}]} as any);
    const update = sandbox.stub(inboxFolder, "updateMany");
    const response = {json: sandbox.spy(), status: sandbox.stub().returnsThis()};
    await setInboxFolderRole({user: {memberAdmin: true}, params: {id: "prow"}, body: {roleType: "prow-admin"}} as any, response as any);
    expect(response.status.calledWith(400)).toBe(true);
    expect(update.called).toBe(false);
  });

  it("omits leftover folders that mail clients renamed into Deleted", async () => {
    member(["webmaster"]);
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
    sandbox.stub(access, "startingFolderAccess").resolves({roleType: null, sharedRoleTypes: []});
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
    member(["webmaster"]);
    sandbox.stub(inboxFolder, "findOne").returns({lean: async () => ({_id: "folder-1", name: "Walks"})} as any);
    sandbox.stub(inboxThread, "find").returns({select: () => ({lean: async () => [{_id: "thread-1"}]})} as any);
    const updateMany = sandbox.stub(inboxThread, "updateMany").resolves({matchedCount: 1, modifiedCount: 1} as any);
    const response = {json: sandbox.spy(), status: sandbox.stub().returnsThis()};
    await moveThreadsToUserFolder({
      body: {threadIds: ["thread-1"], userFolderId: "folder-1"}
    } as any, response as any);
    expect(updateMany.firstCall.args[0]._id).toEqual({$in: ["thread-1"]});
    expect(updateMany.firstCall.args[0].folder).toEqual({$nin: foldersExcludedFromInboxList()});
    expect(updateMany.firstCall.args[1]).toEqual({$set: {userFolderId: "folder-1", movedFrom: null}});
    expect(response.json.firstCall.args[0].response).toEqual({matched: 1, modified: 1});
  });

  it("remembers who moved each conversation and from where, so only they can put it back", async () => {
    member(["treasurer"], ["treasurer"], [], ["paths"]);
    sandbox.stub(inboxFolder, "findOne").returns({lean: async () => ({_id: "paths", name: "Paths", roleType: "footpaths", sharedRoleTypes: ["treasurer"]})} as any);
    const find = sandbox.stub(inboxThread, "find").returns({select: () => ({lean: async () => [{_id: "thread-1", userFolderId: "paths"}, {_id: "thread-2"}]})} as any);
    const updateMany = sandbox.stub(inboxThread, "updateMany").resolves({matchedCount: 1, modifiedCount: 1} as any);
    const move = async (userFolderId: string | null) => {
      const response = {json: sandbox.spy(), status: sandbox.stub().returnsThis()};
      await moveThreadsToUserFolder({user: {memberId: "member-1"}, body: {threadIds: ["thread-1", "thread-2"], userFolderId}} as any, response as any);
      return response.json.firstCall.args[0].response;
    };
    expect(await move(null)).toEqual({matched: 2, modified: 2});
    expect(updateMany.firstCall.args[0]._id).toEqual({$in: ["thread-1"]});
    expect(updateMany.firstCall.args[1]).toMatchObject({$set: {movedFrom: {memberId: "member-1", userFolderId: "paths"}}, $unset: {userFolderId: 1}});
    expect(updateMany.secondCall.args[1]).toMatchObject({$set: {movedFrom: {memberId: "member-1", userFolderId: null}}});
    const undoConditions = () => (find.lastCall.args[0] as any).$and[0].$or.filter((condition: any) => condition["movedFrom.memberId"]);
    expect(undoConditions()).toEqual([]);
    await move("paths");
    expect(undoConditions()).toEqual([{"movedFrom.memberId": "member-1", "movedFrom.userFolderId": "paths", "movedFrom.movedAt": {$gte: expect.any(Number)}}]);
  });

  it("returns filed conversations to the inbox when a folder and its subfolders are deleted", async () => {
    member(["webmaster"]);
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
    member(["webmaster"]);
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
    member(["webmaster"]);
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
    await setInboxFolderRole({user: {memberAdmin: true}, params: {id: "prow"}, body: {roleTypes: ["prow-admin"]}} as any, response as any);
    expect(update.firstCall.args[0]).toMatchObject({_id: {$in: ["prow", "archive"]}});
    expect(update.firstCall.args[1]).toEqual({$set: {roleType: "prow-admin", sharedRoleTypes: []}});
    expect(response.json.firstCall.args[0].response.roleType).toBe("prow-admin");
  });

  it("only lets a member administrator change who sees a folder", async () => {
    const find = sandbox.stub(inboxFolder, "find");
    const update = sandbox.stub(inboxFolder, "updateMany");
    const response = {json: sandbox.spy(), status: sandbox.stub().returnsThis()};
    await setInboxFolderRole({user: {memberId: "member-1", memberAdmin: false}, params: {id: "prow"}, body: {roleTypes: []}} as any, response as any);
    expect(response.status.calledWith(403)).toBe(true);
    expect(find.called).toBe(false);
    expect(update.called).toBe(false);
  });

  it("refuses a role that is not on the committee", async () => {
    sandbox.stub(access, "committeeRoleTypes").resolves(["webmaster"]);
    sandbox.stub(inboxFolder, "find").returns({lean: async () => [{_id: "walks", name: "Walks", sortIndex: 0, parentId: null}]} as any);
    const update = sandbox.stub(inboxFolder, "updateMany");
    const response = {json: sandbox.spy(), status: sandbox.stub().returnsThis()};
    await setInboxFolderRole({user: {memberAdmin: true}, params: {id: "walks"}, body: {roleTypes: ["made-up"]}} as any, response as any);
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
    await setInboxFolderRole({user: {memberAdmin: true}, params: {id: "committee"}, body: {roleTypes: []}} as any, response as any);
    expect(response.status.calledWith(409)).toBe(true);
    expect(response.json.firstCall.args[0].error).toContain("Finance");
    expect(update.called).toBe(false);
  });
});
