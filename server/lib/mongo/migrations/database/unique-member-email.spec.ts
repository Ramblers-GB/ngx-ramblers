import expect from "expect";
import { after, afterEach, before, describe, it } from "mocha";
import { MongoMemoryServer } from "mongodb-memory-server";
import { Db, MongoClient } from "mongodb";
import { down, up } from "./20261212120000-unique-member-email";
import { MEMBER_UPDATE_AUDIT_COLLECTION, MEMBERS_COLLECTION } from "../shared/collection-names";
import { memberSchema } from "../../models/member";

describe("unique member email migration", function () {
  this.timeout(60000);
  let server: MongoMemoryServer;
  let client: MongoClient;
  let db: Db;

  before(async () => {
    server = await MongoMemoryServer.create();
    client = await MongoClient.connect(server.getUri());
    db = client.db("unique-member-email");
  });

  afterEach(async () => {
    await db.dropDatabase();
  });

  after(async () => {
    await client?.close();
    await server?.stop();
  });

  it("clears blank emails so any number of members can have no email", async () => {
    const members = db.collection(MEMBERS_COLLECTION);
    await members.insertMany([{displayName: "Alex"}, {displayName: "Blair", email: ""}, {displayName: "Casey", email: ""}, {displayName: "Drew", email: null}]);
    await up(db, client);
    expect(await members.countDocuments({email: {$exists: true}})).toEqual(0);
    await members.insertMany([{displayName: "Ellis"}, {displayName: "Frankie"}]);
    expect(await members.countDocuments()).toEqual(6);
  });

  it("leaves a shared email with the person who has a membership number, and records who lost it", async () => {
    const members = db.collection(MEMBERS_COLLECTION);
    const volunteer = await members.insertOne({displayName: "Alex Reed", email: "shared@example.org"});
    await members.insertOne({displayName: "Blair Reed", email: "shared@example.org", membershipNumber: "1"});
    await up(db, client);
    expect(await members.distinct("displayName", {email: "shared@example.org"})).toEqual(["Blair Reed"]);
    const audits = await db.collection(MEMBER_UPDATE_AUDIT_COLLECTION).find({}).toArray();
    expect(audits.map(audit => ({memberId: audit.memberId, fieldChanges: audit.fieldChanges}))).toEqual([{
      memberId: volunteer.insertedId.toString(),
      fieldChanges: [{fieldName: "email", from: "shared@example.org", to: "(none)", resolution: "Removed: Blair Reed already has this email address"}]
    }]);
  });

  it("refuses a second member with the same email, and can be run again", async () => {
    const members = db.collection(MEMBERS_COLLECTION);
    await members.insertOne({displayName: "Alex Reed", email: "alex@example.org"});
    await up(db, client);
    await up(db, client);
    await expect(members.insertOne({displayName: "Blair Reed", email: "alex@example.org"})).rejects.toMatchObject({code: 11000});
    await down(db, client);
    expect(await members.indexExists("email_1")).toBe(false);
  });

  it("creates the same index that a new site gets from the member definition", async () => {
    await up(db, client);
    const {key, unique, sparse} = (await db.collection(MEMBERS_COLLECTION).indexes()).find(index => index.name === "email_1");
    const [keys, options] = memberSchema.indexes().find(([fields]) => "email" in fields);
    expect({key, unique, sparse}).toEqual({key: keys, unique: options.unique, sparse: options.sparse});
  });
});
