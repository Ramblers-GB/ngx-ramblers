import expect from "expect";
import { after, afterEach, before, describe, it } from "mocha";
import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { memberBulkLoadAudit } from "../models/member-bulk-load-audit";
import { memberUpdateAudit } from "../models/member-update-audit";
import { MemberAction, MemberFieldResolution, SYSTEM_MEMBER_ID } from "../../../../projects/ngx-ramblers/src/app/models/member.model";
import { cleanUpMemberLoadHistory, previousRecordedDifferences } from "./member-load-history";
import { dateTimeFromIso } from "../../shared/dates";
import { differenceKey } from "../../../../projects/ngx-ramblers/src/app/functions/member-load-history";

describe("member load history clean-up", function () {
  this.timeout(60000);
  let server: MongoMemoryReplSet;
  const settings = {keepMemberRecordsDays: 7, keepLoadsDays: 90};
  const now = dateTimeFromIso("2026-12-17T06:00:00Z").toMillis();
  const at = (iso: string) => dateTimeFromIso(iso).toMillis();
  const members = [
    {membershipNumber: "1001", email: "alex@example.com", firstName: "Alex", lastName: "Reed", postcode: "CT1 1AA"},
    {membershipNumber: "1002", email: "blair@example.com", firstName: "Blair", lastName: "Reed", postcode: "CT2 2BB"}
  ];

  before(async () => {
    server = await MongoMemoryReplSet.create({replSet: {count: 1}});
    await mongoose.connect(server.getUri(), {dbName: "member-load-history"});
  });

  afterEach(async () => {
    await mongoose.connection.db.dropDatabase();
  });

  after(async () => {
    await mongoose.disconnect();
    await server?.stop();
  });

  async function load(iso: string, createdBy: string = SYSTEM_MEMBER_ID, applied = true): Promise<string> {
    const saved = await memberBulkLoadAudit.create({createdDate: at(iso), createdBy, ...(applied ? {appliedAt: at(iso)} : {}), auditLog: [], members});
    return saved.id;
  }

  it("keeps only membership numbers and emails on older loads, and full details on the latest", async () => {
    const older = await load("2026-12-01T05:30:00Z");
    const latest = await load("2026-12-02T05:30:00Z");
    const result = await cleanUpMemberLoadHistory(settings, now);
    const trimmed = await memberBulkLoadAudit.findById(older).lean().exec();
    const kept = await memberBulkLoadAudit.findById(latest).lean().exec();
    expect(result.trimmedLoads).toBe(1);
    expect(trimmed.members).toEqual([{membershipNumber: "1001", email: "alex@example.com"}, {membershipNumber: "1002", email: "blair@example.com"}]);
    expect(trimmed.memberCount).toBe(2);
    expect(kept.members[0].firstName).toBe("Alex");
  });

  it("leaves recent loads and unsaved uploads made by hand untouched", async () => {
    const recent = await load("2026-12-15T05:30:00Z");
    const unsaved = await load("2026-11-01T10:00:00Z", "member-1", false);
    await load("2026-12-16T05:30:00Z");
    await cleanUpMemberLoadHistory(settings, now);
    expect((await memberBulkLoadAudit.findById(recent).lean().exec()).members[0].firstName).toBe("Alex");
    expect((await memberBulkLoadAudit.findById(unsaved).lean().exec()).members[0].firstName).toBe("Alex");
  });

  it("removes old automatic loads except the last of each month, which the AGM figures use", async () => {
    const early = await load("2026-07-03T05:30:00Z");
    const monthEnd = await load("2026-07-31T05:30:00Z");
    const byHand = await load("2026-07-10T10:00:00Z", "member-1");
    await load("2026-12-16T05:30:00Z");
    await memberUpdateAudit.create([
      {uploadSessionId: early, memberAction: MemberAction.skipped, fieldChanges: [{fieldName: "mobileNumber", from: "1", to: "2", resolution: MemberFieldResolution.KEPT}]},
      {uploadSessionId: early, memberAction: MemberAction.updated, memberId: "m1", fieldChanges: [{fieldName: "postcode", from: "A", to: "B", resolution: MemberFieldResolution.UPDATED}]}
    ]);
    const result = await cleanUpMemberLoadHistory(settings, now);
    expect(result.deletedLoads).toBe(1);
    expect(await memberBulkLoadAudit.exists({_id: early})).toBeNull();
    expect(await memberBulkLoadAudit.exists({_id: monthEnd})).toBeTruthy();
    expect(await memberBulkLoadAudit.exists({_id: byHand})).toBeTruthy();
    expect((await memberBulkLoadAudit.findById(monthEnd).lean().exec()).members.map(member => member.membershipNumber)).toEqual(["1001", "1002"]);
    expect(await memberUpdateAudit.countDocuments({uploadSessionId: early})).toBe(1);
  });

  it("finds the last difference recorded for each member and field", async () => {
    await memberUpdateAudit.create([
      {memberId: "m1", updateTime: 1, fieldChanges: [{fieldName: "mobileNumber", from: "a", to: "b", resolution: MemberFieldResolution.KEPT}]},
      {memberId: "m1", updateTime: 2, fieldChanges: [{fieldName: "mobileNumber", from: "a", to: "c", resolution: MemberFieldResolution.KEPT}]}
    ]);
    const previous = await previousRecordedDifferences(["m1"]);
    expect(previous.get(differenceKey("m1", "mobileNumber"))?.to).toBe("c");
  });
});
