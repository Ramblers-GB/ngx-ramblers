import expect from "expect";
import { after, afterEach, before, describe, it } from "mocha";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { Db, MongoClient } from "mongodb";
import { ConfigKey } from "../../../projects/ngx-ramblers/src/app/models/config.model";
import { InboxMessageDirection, InboxReaderProvider, InboxThreadFolder, inboxGeneralRoleTypeFor } from "../../../projects/ngx-ramblers/src/app/models/inbox.model";
import { up } from "../mongo/migrations/database/20261212130000-file-old-address-mail-with-its-role";
import { bootstrapImapUids, imapUidMemberships } from "../mail-client/mail-client-imap-uid-store";
import { fileUnassignedThreadsWithTheirRole } from "./inbox-former-domain-threads";

describe("unassigned mail sent to a former site address", function () {
  this.timeout(60000);
  const general = inboxGeneralRoleTypeFor("connection-1");
  let server: MongoMemoryReplSet;
  let client: MongoClient;
  let db: Db;

  before(async () => {
    server = await MongoMemoryReplSet.create({replSet: {count: 1}});
    client = await MongoClient.connect(server.getUri());
    db = client.db("former-domain-threads");
  });

  afterEach(async () => {
    await db.dropDatabase();
  });

  after(async () => {
    await client?.close();
    await server?.stop();
  });

  async function committeeOn(domain: string): Promise<void> {
    await db.collection("config").insertOne({key: ConfigKey.COMMITTEE, value: {roles: [
      {type: "chairman", description: "Chairman", fullName: "Alex Reed", email: `chairman@${domain}`},
      {type: "treasurer", description: "Treasurer", fullName: "Blair Reed", email: `treasurer@${domain}`}
    ]}});
  }

  async function conversation(deliveredTo: string[], thread: object = {}, externalSource: string = InboxReaderProvider.CLOUDFLARE_INGRESS): Promise<() => Promise<string>> {
    const inserted = await db.collection("inboxThreads").insertOne({tenantSlug: "group", roleType: general, folder: InboxThreadFolder.INBOX, ...thread});
    await db.collection("inboxMessages").insertOne({
      threadId: inserted.insertedId.toString(),
      direction: InboxMessageDirection.INBOUND,
      externalSource,
      to: deliveredTo.map(email => ({name: null, email})),
      deliveryRecipients: deliveredTo.map(email => ({name: null, email}))
    });
    return async () => (await db.collection("inboxThreads").findOne({_id: inserted.insertedId})).roleType;
  }

  it("moves a conversation to the role its former address belongs to, keeping the address it was sent to", async () => {
    await committeeOn("group.example.org.uk");
    const byRole = await conversation(["chairman@group.ngx-ramblers.org.uk"]);
    const byName = await conversation(["Blair.Reed@group.ngx-ramblers.org.uk"]);
    await up(db, client);
    expect(await byRole()).toEqual("chairman");
    expect(await byName()).toEqual("treasurer");
    expect(await db.collection("inboxMessages").countDocuments({"to.email": "chairman@group.ngx-ramblers.org.uk"})).toEqual(1);
    expect(await fileUnassignedThreadsWithTheirRole(db, client)).toEqual(0);
  });

  it("leaves junk, filed, already assigned, unmatched and ambiguous conversations where they are", async () => {
    await committeeOn("group.example.org.uk");
    const former = "chairman@group.ngx-ramblers.org.uk";
    const untouched = [
      await conversation([former], {folder: InboxThreadFolder.JUNK}),
      await conversation([former], {userFolderId: "folder-1"}),
      await conversation(["unknown@group.ngx-ramblers.org.uk"]),
      await conversation(["chairman@group.example.org.uk"]),
      await conversation([former, "treasurer@group.ngx-ramblers.org.uk"])
    ];
    const assigned = await conversation([former], {roleType: "treasurer"});
    expect(await fileUnassignedThreadsWithTheirRole(db, client)).toEqual(0);
    expect(await Promise.all(untouched.map(roleType => roleType()))).toEqual(untouched.map(() => general));
    expect(await assigned()).toEqual("treasurer");
  });

  it("leaves mail read from a connected Gmail inbox, which would otherwise be filed as unassigned again", async () => {
    await committeeOn("group.example.org.uk");
    const roleType = await conversation(["chairman@group.ngx-ramblers.org.uk"], {}, InboxReaderProvider.GMAIL_API);
    expect(await fileUnassignedThreadsWithTheirRole(db, client)).toEqual(0);
    expect(await roleType()).toEqual(general);
  });

  it("puts the conversation in the role's inbox in mail apps when they are allowed", async () => {
    const chairmanInbox = {tenantSlug: "group", roleType: "chairman", folder: InboxThreadFolder.INBOX, userFolderId: null};
    await committeeOn("group.example.org.uk");
    await db.collection("config").insertOne({key: ConfigKey.BREVO, value: {allowMailClientAccess: true}});
    await conversation(["chairman@group.ngx-ramblers.org.uk"]);
    await bootstrapImapUids(db, client);
    expect((await imapUidMemberships(db, chairmanInbox)).length).toEqual(0);
    await fileUnassignedThreadsWithTheirRole(db, client);
    expect((await imapUidMemberships(db, chairmanInbox)).length).toEqual(1);
    expect((await imapUidMemberships(db, {...chairmanInbox, roleType: general})).length).toEqual(0);
  });

  it("changes nothing on a site that still uses its ngx-ramblers address", async () => {
    await committeeOn("group.ngx-ramblers.org.uk");
    const roleType = await conversation(["chairman@group.ngx-ramblers.org.uk"]);
    expect(await fileUnassignedThreadsWithTheirRole(db, client)).toEqual(0);
    expect(await roleType()).toEqual(general);
  });

});
