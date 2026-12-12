import expect from "expect";
import { after, afterEach, before, describe, it } from "mocha";
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import sinon from "sinon";
import { memberSyncNotification } from "../models/member-sync-notification";
import { reconcileMemberSyncNotifications } from "./member-sync-notification";
import {
  MemberSyncNotificationCandidate,
  MemberSyncNotificationResolution,
  MemberSyncNotificationStatus
} from "../../../../projects/ngx-ramblers/src/app/models/member-sync-notification.model";

function candidate(memberId: string, headOfficeValue: string, fieldName = "firstName"): MemberSyncNotificationCandidate {
  return {memberId, fieldName, localValue: "Alex", headOfficeValue, resolution: MemberSyncNotificationResolution.KEPT_LOCAL_DIVERGENCE};
}

describe("member sync notification reconcile", function () {
  this.timeout(60000);
  const sandbox = sinon.createSandbox();
  let server: MongoMemoryServer;
  let connection: mongoose.Connection;

  before(async () => {
    server = await MongoMemoryServer.create();
    connection = await mongoose.createConnection(server.getUri()).asPromise();
    const notifications = connection.collection("memberSyncNotifications");
    sandbox.stub(memberSyncNotification, "find").callsFake(((filter: any) => {
      const query = {sort: () => query, lean: () => query, exec: () => notifications.find(filter).sort({_id: -1}).toArray()};
      return query;
    }) as any);
    sandbox.stub(memberSyncNotification, "bulkWrite").callsFake(((operations: any[]) => notifications.bulkWrite(operations)) as any);
    sandbox.stub(memberSyncNotification, "updateMany").callsFake(((filter: any, update: any) => notifications.updateMany(filter, update)) as any);
  });

  afterEach(async () => {
    await connection.collection("memberSyncNotifications").deleteMany({});
    (memberSyncNotification.bulkWrite as unknown as sinon.SinonStub).resetHistory();
  });

  after(async () => {
    sandbox.restore();
    await connection?.close();
    await server?.stop();
  });

  it("saves many differences in a few writes", async () => {
    const candidates = Array.from({length: 1200}, (_, index) => candidate(`member-${index}`, "Alexander"));
    const result = await reconcileMemberSyncNotifications({syncRunAt: 1, candidates, processedMemberIds: candidates.map(item => item.memberId)});
    expect(result).toEqual({inserted: 1200, updated: 0, superseded: 0});
    expect((memberSyncNotification.bulkWrite as unknown as sinon.SinonStub).callCount).toEqual(3);
  });

  it("keeps a difference that is still there and closes one that has gone", async () => {
    await reconcileMemberSyncNotifications({syncRunAt: 1, candidates: [candidate("one", "Alexander"), candidate("two", "Alexandra")], processedMemberIds: ["one", "two"]});
    const result = await reconcileMemberSyncNotifications({syncRunAt: 2, candidates: [candidate("one", "Alexander")], processedMemberIds: ["one", "two"]});
    expect(result).toEqual({inserted: 0, updated: 1, superseded: 1});
    const rows = await connection.collection("memberSyncNotifications").find({}).sort({memberId: 1}).toArray();
    expect(rows.map(row => [row.memberId, row.status, row.firstSeenAt, row.lastSeenInSyncRunAt])).toEqual([
      ["one", MemberSyncNotificationStatus.PENDING, 1, 2],
      ["two", MemberSyncNotificationStatus.SUPERSEDED, 1, 1]
    ]);
  });

  it("raises a new notification when Head office's value changes after the last one was sent", async () => {
    await reconcileMemberSyncNotifications({syncRunAt: 1, candidates: [candidate("one", "Alexander")], processedMemberIds: ["one"]});
    await connection.collection("memberSyncNotifications").updateMany({}, {$set: {status: MemberSyncNotificationStatus.SENT}});
    const result = await reconcileMemberSyncNotifications({syncRunAt: 2, candidates: [candidate("one", "Alexandra")], processedMemberIds: ["one"]});
    expect(result).toEqual({inserted: 1, updated: 0, superseded: 1});
    const rows = await connection.collection("memberSyncNotifications").find({}).sort({firstSeenAt: 1}).toArray();
    expect(rows.map(row => [row.headOfficeValue, row.status])).toEqual([["Alexander", MemberSyncNotificationStatus.SUPERSEDED], ["Alexandra", MemberSyncNotificationStatus.PENDING]]);
  });
});
