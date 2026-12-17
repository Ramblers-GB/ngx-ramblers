import expect from "expect";
import { after, afterEach, before, describe, it } from "mocha";
import { MongoMemoryServer } from "mongodb-memory-server";
import { Db, MongoClient } from "mongodb";
import { up } from "./20261217130000-add-technical-support-committee-role";
import { CONFIG_COLLECTION } from "../shared/collection-names";
import { ConfigKey } from "../../../../../projects/ngx-ramblers/src/app/models/config.model";
import { EmailDerivation, RoleType } from "../../../../../projects/ngx-ramblers/src/app/models/committee.model";

describe("add a Technical Support committee role", function () {
  this.timeout(60000);
  let server: MongoMemoryServer;
  let client: MongoClient;
  let db: Db;
  const chair = {type: "chair", description: "Chair", email: "chair@example-ramblers.org.uk", fullName: "Pat Lee", roleType: RoleType.COMMITTEE_MEMBER};

  before(async () => {
    server = await MongoMemoryServer.create();
    client = await MongoClient.connect(server.getUri());
    db = client.db("add-technical-support-committee-role");
  });

  afterEach(async () => {
    await db.dropDatabase();
  });

  after(async () => {
    await client?.close();
    await server?.stop();
  });

  async function storeSite(roles: object[]): Promise<void> {
    await db.collection(CONFIG_COLLECTION).insertMany([
      {key: ConfigKey.COMMITTEE, value: {roles}},
      {key: ConfigKey.SYSTEM, value: {group: {href: "https://www.example-ramblers.org.uk"}}}
    ]);
  }

  async function storedRoles(): Promise<any[]> {
    return (await db.collection(CONFIG_COLLECTION).findOne({key: ConfigKey.COMMITTEE})).value.roles;
  }

  it("adds a vacant Technical Support role on the site's own domain, named as a Ramblers role load would name it", async () => {
    await storeSite([chair]);
    await up(db, client);
    const roles = await storedRoles();
    expect(roles).toHaveLength(2);
    expect(roles[1]).toEqual(expect.objectContaining({
      type: "technical-support",
      description: "Technical Support",
      email: "technical-support@example-ramblers.org.uk",
      vacant: true,
      roleType: RoleType.COMMITTEE_MEMBER,
      emailDerivation: EmailDerivation.ROLE,
      ramblersRoleNames: ["Group Technical Support"]
    }));
  });

  it("adds the role only once when run again", async () => {
    await storeSite([chair]);
    await up(db, client);
    await up(db, client);
    expect((await storedRoles()).filter(role => role.type === "technical-support")).toHaveLength(1);
  });

  it("leaves a site that already has a support role alone", async () => {
    const support = {type: "support-pat-lee", description: "Support", email: "support-pat-lee@example-ramblers.org.uk", fullName: "Pat Lee", roleType: RoleType.COMMITTEE_MEMBER};
    await storeSite([chair, support]);
    await up(db, client);
    expect(await storedRoles()).toEqual([chair, support]);
  });

  it("still adds the role when the only support role is the membership secretary's", async () => {
    await storeSite([chair, {type: "membership-secretary-support", description: "Membership Secretary Support", email: "membership@example-ramblers.org.uk", fullName: "Sam Hart", roleType: RoleType.COMMITTEE_MEMBER}]);
    await up(db, client);
    expect((await storedRoles()).map(role => role.type)).toEqual(["chair", "membership-secretary-support", "technical-support"]);
  });

  it("does nothing on a site with no committee configuration", async () => {
    await up(db, client);
    expect(await db.collection(CONFIG_COLLECTION).countDocuments()).toEqual(0);
  });
});
