import expect from "expect";
import { afterEach, describe, it } from "mocha";
import sinon from "sinon";
import { keys } from "es-toolkit/compat";
import * as configController from "../mongo/controllers/config";
import { inboxThread as inboxThreadModel } from "../mongo/models/inbox-thread";
import { inboxFolder as inboxFolderModel } from "../mongo/models/inbox-folder";
import { inboxImport as inboxImportModel } from "../mongo/models/inbox-import";
import { notificationConfig as notificationConfigModel } from "../mongo/models/notification-config";
import { config as configModel } from "../mongo/models/config";
import { moveRoleTypeReferences } from "./inbox-role-type-rename";

describe("moveRoleTypeReferences", () => {
  const sandbox = sinon.createSandbox();
  afterEach(() => sandbox.restore());

  function storeWith(roleTypes: Record<string, string>): Record<string, string> {
    const store = {...roleTypes};
    sandbox.stub(inboxThreadModel, "updateMany").callsFake(((filter: {roleType: string}, change: {$set: {roleType: string}}) => {
      const moved = keys(store).filter(id => store[id] === filter.roleType);
      moved.forEach(id => store[id] = change.$set.roleType);
      return Promise.resolve({modifiedCount: moved.length});
    }) as never);
    sandbox.stub(configController, "queryKeyProjected").resolves({value: {inbox: {specialVisibility: {junk: {inboxVisibleToRoleTypes: ["webmaster", "treasurer"]}}}}} as never);
    sandbox.stub(inboxFolderModel, "updateMany").resolves({modifiedCount: 0} as never);
    sandbox.stub(inboxImportModel, "updateMany").resolves({modifiedCount: 0} as never);
    sandbox.stub(notificationConfigModel, "find").returns({lean: async () => []} as never);
    return store;
  }

  it("swaps two roles' conversations without mixing them", async () => {
    sandbox.stub(configController, "queryKey").resolves({value: {roles: [{type: "chair"}, {type: "secretary"}]}} as never);
    const store = storeWith({"thread-chair": "chair", "thread-secretary": "secretary"});
    const result = await moveRoleTypeReferences([
      {fromRoleType: "chair", toRoleType: "secretary"},
      {fromRoleType: "secretary", toRoleType: "chair"}
    ]);
    expect(store).toEqual({"thread-chair": "secretary", "thread-secretary": "chair"});
    expect(result.map(item => item.conversations)).toEqual([1, 1]);
  });

  it("moves several roles' conversations into the one they were combined into, with its email settings and junk access", async () => {
    sandbox.stub(configController, "queryKey").resolves({value: {roles: [{type: "secretary"}, {type: "treasurer"}]}} as never);
    const store = storeWith({"thread-walks": "walks", "thread-webmaster": "webmaster", "thread-secretary": "secretary", "thread-treasurer": "treasurer"});
    (notificationConfigModel.find as sinon.SinonStub).returns({lean: async () => [{_id: "one", senderRole: "walks", signOffRoles: ["walks", "webmaster", "treasurer"]}]});
    const notificationUpdate = sandbox.stub(notificationConfigModel, "updateOne").resolves({} as never);
    const configUpdate = sandbox.stub(configModel, "updateOne").resolves({} as never);
    await moveRoleTypeReferences([
      {fromRoleType: "walks", toRoleType: "secretary"},
      {fromRoleType: "webmaster", toRoleType: "secretary"}
    ]);
    expect(store).toEqual({"thread-walks": "secretary", "thread-webmaster": "secretary", "thread-secretary": "secretary", "thread-treasurer": "treasurer"});
    expect(notificationUpdate.firstCall.args[1]).toEqual({$set: {senderRole: "secretary", signOffRoles: ["secretary", "treasurer"]}});
    expect(configUpdate.firstCall.args[1]).toEqual({$set: {"value.inbox.specialVisibility.junk.inboxVisibleToRoleTypes": ["secretary", "treasurer"]}});
  });

  it("moves a chain of renames so each role keeps its own conversations", async () => {
    sandbox.stub(configController, "queryKey").resolves({value: {roles: [{type: "minutes-secretary"}, {type: "secretary"}]}} as never);
    const store = storeWith({"thread-chair": "chair", "thread-secretary": "secretary"});
    await moveRoleTypeReferences([
      {fromRoleType: "secretary", toRoleType: "minutes-secretary"},
      {fromRoleType: "chair", toRoleType: "secretary"}
    ]);
    expect(store).toEqual({"thread-chair": "secretary", "thread-secretary": "minutes-secretary"});
  });
});
