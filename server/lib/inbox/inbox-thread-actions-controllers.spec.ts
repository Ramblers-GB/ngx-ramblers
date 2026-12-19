import expect from "expect";
import sinon from "sinon";
import { afterEach, describe, it } from "mocha";
import { InboxThreadFolder } from "../../../projects/ngx-ramblers/src/app/models/inbox.model";
import { inboxMessage } from "../mongo/models/inbox-message";
import * as context from "./inbox-thread-context";
import * as deleted from "./inbox-deleted";
import * as access from "./inbox-access";
import { inboxFolder } from "../mongo/models/inbox-folder";
import { inboxThread } from "../mongo/models/inbox-thread";
import { deleteInboxThread, restoreInboxThread } from "./inbox-controllers";

describe("deleteInboxThread", () => {
  const sandbox = sinon.createSandbox();
  afterEach(() => sandbox.restore());

  it("leaves a conversation in Deleted instead of permanently deleting it", async () => {
    sandbox.stub(context, "accessibleThread").resolves({id: "0123456789abcdef01234567", folder: InboxThreadFolder.DELETED} as any);
    sandbox.stub(inboxMessage, "find").returns({lean: async () => []} as any);
    const permanent = sandbox.stub(deleted, "permanentlyDeleteThread");
    const record = sandbox.stub(deleted, "recordThreadDeletion");
    const json = sandbox.spy();
    await deleteInboxThread({params: {id: "0123456789abcdef01234567"}} as any, {json} as any);
    expect(permanent.called).toBe(false);
    expect(record.called).toBe(false);
    expect(json.firstCall.args[0].response).toEqual({deletedCount: 1});
  });
});

describe("undoing a deletion from a shared folder", () => {
  const sandbox = sinon.createSandbox();
  const id = "0123456789abcdef01234567";
  afterEach(() => sandbox.restore());

  function deletedThread(thread: any, folder: any): {restore: sinon.SinonStub; checked: sinon.SinonStub; find: sinon.SinonStub} {
    sandbox.stub(access, "inboxFolderRequester").resolves({folderRoleTypes: ["treasurer"], readableRoleTypes: ["treasurer"], sharedFolderIds: ["paths"]});
    sandbox.stub(inboxFolder, "findOne").returns({lean: async () => folder} as any);
    const find = sandbox.stub(inboxThread, "findOne").returns({lean: async () => thread} as any);
    return {find, restore: sandbox.stub(deleted, "restoreDeletedThread").resolves(), checked: sandbox.stub(context, "accessibleThread").resolves(null)};
  }

  async function undo(): Promise<void> {
    await restoreInboxThread({user: {memberId: "member-1"}, params: {id}, query: {}} as any, {json: sandbox.spy(), status: sandbox.stub().returnsThis()} as any);
  }

  it("puts the email back in the folder for the person who deleted it", async () => {
    const stubs = deletedThread({id, roleType: "footpaths", folder: InboxThreadFolder.DELETED, movedFrom: {memberId: "member-1", userFolderId: "paths", movedAt: 1}}, {_id: "paths", roleType: "treasurer"});
    await undo();
    expect(stubs.find.firstCall.args[0]).toMatchObject({folder: InboxThreadFolder.DELETED, "movedFrom.memberId": "member-1"});
    expect(stubs.restore.firstCall.args[0]).toBe(id);
    expect(stubs.restore.firstCall.args[2]).toBe("paths");
  });

  it("is refused once the folder is no longer shared with them, or someone else deleted it", async () => {
    const stubs = deletedThread({id, roleType: "footpaths", folder: InboxThreadFolder.DELETED, movedFrom: {memberId: "member-1", userFolderId: "paths", movedAt: 1}}, {_id: "paths", roleType: "footpaths"});
    await undo();
    stubs.find.returns({lean: async () => null} as any);
    await undo();
    expect(stubs.checked.callCount).toBe(2);
    expect(stubs.restore.called).toBe(false);
  });
});
