import { describe, expect, it } from "vitest";
import { walkReadinessIssues, walkReadinessOptions } from "./walk-readiness";
import { WalkReadinessIssueKey } from "../../models/walk-readiness.model";
import { WalkStatus } from "../../models/ramblers-walks-manager.model";

function readyWalk(): any {
  return {
    groupEvent: {
      title: "Theale Lake and Whitehouse Green",
      distance_miles: 4,
      start_date_time: "2027-02-07T10:30:00",
      difficulty: {code: "easy", description: "Easy"},
      description: "A gentle walk",
      start_location: {postcode: "RG7 4AB"},
      end_date_time: "12:15",
      shape: "CIRCULAR"
    },
    fields: {
      riskAssessment: walkReadinessOptions(null).riskAssessmentSections.map(section => ({riskAssessmentKey: section.key, confirmed: true}))
    }
  };
}

describe("walkReadinessIssues", () => {
  it("finds nothing missing on a complete walk", () => {
    expect(walkReadinessIssues(readyWalk(), walkReadinessOptions(null))).toEqual([]);
  });

  it("reports the same reasons the approval message gives, each with a short label", () => {
    const walk = readyWalk();
    walk.groupEvent.distance_miles = null;
    walk.groupEvent.description = "";
    walk.groupEvent.start_location = {};
    walk.fields.riskAssessment = [];

    const issues = walkReadinessIssues(walk, walkReadinessOptions(null));

    expect(issues.map(issue => issue.key)).toEqual([
      WalkReadinessIssueKey.DISTANCE,
      WalkReadinessIssueKey.DESCRIPTION,
      WalkReadinessIssueKey.START_LOCATION,
      WalkReadinessIssueKey.RISK_ASSESSMENT
    ]);
    expect(issues.map(issue => issue.label)).toEqual(["distance", "description", "start postcode or grid reference", "risk assessment"]);
    expect(issues[0].message).toBe("Distance is missing");
    expect(issues[3].message).toContain("Risk Assessment not yet complete. Please complete the following");
  });

  it("accepts a grid reference in place of a starting postcode", () => {
    const walk = readyWalk();
    walk.groupEvent.start_location = {grid_reference_8: "SU 6450 7090"};

    expect(walkReadinessIssues(walk, walkReadinessOptions(null))).toEqual([]);
  });

  it("skips finish time, walk shape and risk assessment when the walks settings do not require them", () => {
    const walk = readyWalk();
    walk.groupEvent.end_date_time = null;
    walk.groupEvent.shape = null;
    walk.fields.riskAssessment = [];
    const options = walkReadinessOptions({requireFinishTime: false, requireWalkLeaderDisplayName: false, requireRiskAssessment: false});

    expect(walkReadinessIssues(walk, options)).toEqual([]);
  });

  it("asks for a finish location on a linear walk and a reason on a cancelled one", () => {
    const walk = readyWalk();
    walk.groupEvent.shape = "LINEAR";
    walk.groupEvent.status = WalkStatus.CANCELLED;

    expect(walkReadinessIssues(walk, walkReadinessOptions(null)).map(issue => issue.key)).toEqual([
      WalkReadinessIssueKey.FINISH_LOCATION,
      WalkReadinessIssueKey.CANCELLATION_REASON
    ]);
  });
});
