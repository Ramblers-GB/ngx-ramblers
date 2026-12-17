import { MemberAction, MemberFieldResolution, MemberUpdateAudit } from "../models/member.model";
import {
  differenceKey,
  lastLoadOfEachMonth,
  memberUpdateAuditWorthKeeping,
  normalisedMemberLoadHistorySettings,
  withoutRepeatedDifferences
} from "./member-load-history";

describe("member-load-history", () => {
  const kept = {fieldName: "mobileNumber", from: "07700 900123", to: "07700900999", resolution: MemberFieldResolution.KEPT};

  it("drops audits for members with no changes, no differences and no error", () => {
    expect(memberUpdateAuditWorthKeeping({memberAction: MemberAction.skipped, fieldChanges: []} as MemberUpdateAudit)).toBe(false);
    expect(memberUpdateAuditWorthKeeping({memberAction: MemberAction.skipped, fieldChanges: [kept]} as MemberUpdateAudit)).toBe(true);
    expect(memberUpdateAuditWorthKeeping({memberAction: MemberAction.updated, fieldChanges: []} as MemberUpdateAudit)).toBe(true);
    expect(memberUpdateAuditWorthKeeping({memberAction: MemberAction.skipped, fieldChanges: [], auditErrorMessage: {message: "failed"}} as MemberUpdateAudit)).toBe(true);
  });

  it("leaves out a kept difference already recorded the same way for that member", () => {
    const audit = {memberId: "m1", memberAction: MemberAction.skipped, fieldChanges: [kept]} as MemberUpdateAudit;
    const previous = new Map([[differenceKey("m1", "mobileNumber"), {...kept}]]);
    expect(withoutRepeatedDifferences(audit, previous).fieldChanges).toEqual([]);
  });

  it("records a kept difference when the values differ from the last one recorded", () => {
    const audit = {memberId: "m1", memberAction: MemberAction.skipped, fieldChanges: [kept]} as MemberUpdateAudit;
    const previous = new Map([[differenceKey("m1", "mobileNumber"), {...kept, to: "07700900000"}]]);
    expect(withoutRepeatedDifferences(audit, previous).fieldChanges).toEqual([kept]);
  });

  it("always records applied changes", () => {
    const updated = {fieldName: "postcode", from: "CT1 1AA", to: "CT2 2BB", resolution: MemberFieldResolution.UPDATED};
    const audit = {memberId: "m1", memberAction: MemberAction.updated, fieldChanges: [updated]} as MemberUpdateAudit;
    const previous = new Map([[differenceKey("m1", "postcode"), {...updated}]]);
    expect(withoutRepeatedDifferences(audit, previous).fieldChanges).toEqual([updated]);
  });

  it("keeps the last load with members in each month", () => {
    const monthOf = (createdDate: number) => createdDate < 100 ? "2026-11" : "2026-12";
    const keep = lastLoadOfEachMonth([
      {id: "a", createdDate: 10, memberCount: 4500},
      {id: "b", createdDate: 20, memberCount: 4500},
      {id: "c", createdDate: 30, memberCount: 0},
      {id: "d", createdDate: 110, memberCount: 4500}
    ], monthOf);
    expect([...keep].sort()).toEqual(["b", "d"]);
  });

  it("keeps settings within their limits", () => {
    expect(normalisedMemberLoadHistorySettings({keepMemberRecordsDays: 0, keepLoadsDays: 5})).toEqual({keepMemberRecordsDays: 1, keepLoadsDays: 30});
    expect(normalisedMemberLoadHistorySettings(null)).toEqual({keepMemberRecordsDays: 7, keepLoadsDays: 90});
  });
});
