import { WalkRiskAssessmentSection } from "./walks-config.model";

export enum WalkReadinessIssueKey {
  TITLE = "title",
  DISTANCE = "distance",
  START_TIME = "start-time",
  GRADE = "grade",
  DESCRIPTION = "description",
  START_LOCATION = "start-location",
  FINISH_TIME = "finish-time",
  WALK_SHAPE = "walk-shape",
  FINISH_LOCATION = "finish-location",
  RISK_ASSESSMENT = "risk-assessment",
  CANCELLATION_REASON = "cancellation-reason"
}

export interface WalkReadinessIssue {
  key: WalkReadinessIssueKey;
  label: string;
  message: string;
}

export interface WalkReadinessOptions {
  requireFinishTime: boolean;
  requireWalkShape: boolean;
  requireRiskAssessment: boolean;
  riskAssessmentSections: WalkRiskAssessmentSection[];
}
