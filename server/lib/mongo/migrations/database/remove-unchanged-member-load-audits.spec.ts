import expect from "expect";
import { describe, it } from "mocha";
import { applySummariesFromCounts } from "./20261217120000-remove-unchanged-member-load-audits";

describe("remove-unchanged-member-load-audits migration", () => {
  it("keeps each load's totals before its unchanged audits are removed", () => {
    const summaries = applySummariesFromCounts([
      {_id: {uploadSessionId: "s1", memberAction: "skipped"}, count: 4500},
      {_id: {uploadSessionId: "s1", memberAction: "updated"}, count: 12},
      {_id: {uploadSessionId: "s1", memberAction: "created"}, count: 3},
      {_id: {uploadSessionId: "s1", memberAction: "error"}, count: 1},
      {_id: {uploadSessionId: "s2", memberAction: "skipped"}, count: 10}
    ]);
    expect(summaries.get("s1")).toEqual({total: 4516, created: 3, updated: 12, skipped: 4500, failed: 1});
    expect(summaries.get("s2")).toEqual({total: 10, created: 0, updated: 0, skipped: 10, failed: 0});
  });
});
