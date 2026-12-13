import expect from "expect";
import { describe, it } from "mocha";
import sinon from "sinon";
import { ConfigKey } from "../../../../../projects/ngx-ramblers/src/app/models/config.model";
import { InboxPrivacyMode } from "../../../../../projects/ngx-ramblers/src/app/models/inbox.model";
import { CONFIG_COLLECTION } from "../shared/collection-names";
import { up } from "./20261213200000-keep-who-sees-mail-folders";

const roles = [
  {type: "chair", inboxVisibleToAllRoles: false},
  {type: "footpaths", inboxVisibleToAllRoles: false, inboxVisibleToRoleTypes: ["chair"]},
  {type: "walks"}
];

function database(folders: object[], privacyMode: InboxPrivacyMode | null = null) {
  const bulkWrite = sinon.stub().resolves({});
  const find = sinon.stub().returns({toArray: async () => folders});
  const collection = (name: string) => name === CONFIG_COLLECTION
    ? {findOne: async ({key}: {key: string}) => ({value: key === ConfigKey.COMMITTEE ? {roles} : {inbox: {privacyMode}}})}
    : {find, bulkWrite};
  return {db: {collection} as any, bulkWrite, find};
}

describe("keeping who can see existing mail folders", () => {
  const folders = ["chair", "footpaths", "walks"].map(roleType => ({_id: roleType, roleType}));
  const changes = (bulkWrite: sinon.SinonStub) => bulkWrite.firstCall.args[0].map((item: any) => item.updateOne.update.$set);

  it("shares each one-role folder with the people who can read that role's inbox now", async () => {
    const {db, bulkWrite, find} = database(folders);
    await up(db, null);
    expect(find.firstCall.args[0]).toMatchObject({sharedRoleTypes: {$exists: false}});
    expect(changes(bulkWrite)).toEqual([
      {roleType: "chair", sharedRoleTypes: []},
      {roleType: "footpaths", sharedRoleTypes: ["chair"]},
      {roleType: null, sharedRoleTypes: []}
    ]);
  });

  it("shares nothing more on a site where every inbox is private", async () => {
    const {db, bulkWrite} = database(folders, InboxPrivacyMode.PRIVATE);
    await up(db, null);
    expect(changes(bulkWrite).map((access: any) => access.roleType)).toEqual(["chair", "footpaths", "walks"]);
  });

  it("does nothing without any", async () => {
    const {db, bulkWrite} = database([]);
    await up(db, null);
    expect(bulkWrite.called).toBe(false);
  });
});
