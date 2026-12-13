import expect from "expect";
import sinon from "sinon";
import { afterEach, describe, it } from "mocha";
import * as config from "../mongo/controllers/config";
import { inboxFolder } from "../mongo/models/inbox-folder";
import { inboxThread } from "../mongo/models/inbox-thread";
import * as access from "./inbox-access";
import * as aliases from "./inbox-aliases";
import { InboxPrivacyMode } from "../../../projects/ngx-ramblers/src/app/models/inbox.model";
import { listFolderRoleCounts, previewThreadRoleChange, runThreadRoleChange } from "./inbox-thread-role-controllers";

describe("changing which role conversations belong to", () => {
  const sandbox = sinon.createSandbox();
  const stubs: {find: sinon.SinonStub | null} = {find: null};
  afterEach(() => sandbox.restore());

  const administrator = {memberId: "sam-id", memberAdmin: true};
  const folders = [
    {_id: "paths", name: "Paths", sortIndex: 0, parentId: null, roleType: "officer"},
    {_id: "archive", name: "Archive", sortIndex: 1, parentId: "paths", roleType: "officer"},
    {_id: "walks", name: "Walks", sortIndex: 2, parentId: null, roleType: null}
  ];
  const roles = [
    {type: "officer", description: "Paths Officer", fullName: "Alex Reed", memberId: "alex-id", inboxVisibleToAllRoles: false},
    {type: "webmaster", description: "Webmaster", fullName: "Sam Field", memberId: "sam-id", inboxVisibleToAllRoles: false},
    {type: "footpaths", description: "Footpaths", fullName: null, memberId: null, inboxVisibleToAllRoles: false, inboxVisibleToRoleTypes: ["officer", "webmaster"]}
  ];

  function response(): any {
    return {json: sandbox.spy(), status: sandbox.stub().returnsThis()};
  }

  function threads(ids: string[]): any {
    return {select: () => ({lean: async () => ids.map(id => ({_id: id, roleType: "officer"}))})};
  }

  async function previewedVersion(selection: object): Promise<string> {
    const res = response();
    await previewThreadRoleChange({user: administrator, body: selection} as any, res);
    return res.json.firstCall.args[0].response.version;
  }

  function stubData(): sinon.SinonStub {
    sandbox.stub(inboxFolder, "find").returns({select: () => ({lean: async () => folders})} as any);
    sandbox.stub(aliases, "derivedAliases").resolves(roles.map(role => ({roleType: role.type, roleEmail: `${role.type}@example.org`, additionalEmails: [], enabled: true})) as any);
    sandbox.stub(config, "queryKey").resolves({value: {roles}} as any);
    sandbox.stub(access, "inboxPrivacyMode").resolves(InboxPrivacyMode.CONFIGURABLE);
    sandbox.stub(access, "permittedInboxRoleTypes").resolves(["webmaster", "footpaths"]);
    stubs.find = sandbox.stub(inboxThread, "find").returns(threads(["one", "two"]));
    return sandbox.stub(inboxThread, "updateMany").resolves({matchedCount: 3, modifiedCount: 3} as any);
  }

  it("changes a folder and the folders inside it, and nothing else", async () => {
    const update = stubData();
    const res = response();
    const version = await previewedVersion({folderId: "paths"});
    await runThreadRoleChange({user: administrator, body: {folderId: "paths", targetRoleType: "footpaths", version}} as any, res);
    expect(stubs.find.lastCall.args[0]).toMatchObject({userFolderId: {$in: ["paths", "archive"]}});
    expect(update.firstCall.args[0]).toMatchObject({_id: {$in: ["one", "two"]}});
    expect(update.firstCall.args[1]).toEqual({$set: {roleType: "footpaths"}});
    expect(res.json.firstCall.args[0].response.modified).toBe(3);
  });

  it("changes only the conversations that were selected", async () => {
    const update = stubData();
    const version = await previewedVersion({threadIds: ["one", "two"]});
    await runThreadRoleChange({user: administrator, body: {threadIds: ["one", "two"], targetRoleType: "footpaths", version}} as any, response());
    expect(stubs.find.lastCall.args[0]).toMatchObject({_id: {$in: ["one", "two"]}});
    expect(update.firstCall.args[0]).toMatchObject({_id: {$in: ["one", "two"]}});
  });

  it("changes nothing when an email was filed in the folder after the preview", async () => {
    const update = stubData();
    const version = await previewedVersion({folderId: "paths"});
    stubs.find.returns(threads(["one", "two", "private"]));
    const res = response();
    await runThreadRoleChange({user: administrator, body: {folderId: "paths", targetRoleType: "footpaths", version}} as any, res);
    expect(res.status.calledWith(409)).toBe(true);
    expect(update.called).toBe(false);
  });

  it("says who has them now and who would be able to read them", async () => {
    stubData();
    const res = response();
    await previewThreadRoleChange({user: administrator, body: {folderId: "paths"}} as any, res);
    const preview = res.json.firstCall.args[0].response;
    expect(preview.total).toBe(2);
    expect(preview.current).toEqual([{roleType: "officer", label: "Paths Officer - Alex Reed", count: 2}]);
    expect(preview.options.map((option: any) => [option.roleType, option.readers, option.readableByYou])).toEqual([
      ["officer", ["Alex Reed"], false],
      ["webmaster", ["Sam Field"], true],
      ["footpaths", ["Alex Reed", "Sam Field"], true]
    ]);
  });

  it("changes nothing without a selection, a top-level folder or a role", async () => {
    const update = stubData();
    await [{targetRoleType: "footpaths"}, {folderId: "missing", targetRoleType: "footpaths"}, {folderId: "archive", targetRoleType: "footpaths"}, {threadIds: ["one"]}].reduce(async (previous, body) => {
      await previous;
      const res = response();
      await runThreadRoleChange({user: administrator, body} as any, res);
      expect(res.status.calledWith(400)).toBe(true);
    }, Promise.resolve());
    expect(update.called).toBe(false);
  });

  it("is only for member administrators", async () => {
    const update = stubData();
    const aggregate = sandbox.stub(inboxThread, "aggregate");
    await [runThreadRoleChange, previewThreadRoleChange, listFolderRoleCounts].reduce(async (previous, controller) => {
      await previous;
      const res = response();
      await controller({user: {memberId: "alex-id", memberAdmin: false}, body: {threadIds: ["one"], targetRoleType: "officer"}} as any, res);
      expect(res.status.calledWith(403)).toBe(true);
    }, Promise.resolve());
    expect(update.called || aggregate.called).toBe(false);
  });
});
