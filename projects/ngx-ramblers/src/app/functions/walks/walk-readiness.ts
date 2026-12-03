import { isEmpty } from "es-toolkit/compat";
import { ExtendedGroupEvent } from "../../models/group-event.model";
import { WalkStatus } from "../../models/ramblers-walks-manager.model";
import { WalkType } from "../../models/walk.model";
import { WalkRiskAssessmentSection, WalksConfig } from "../../models/walks-config.model";
import { WalkReadinessIssue, WalkReadinessIssueKey, WalkReadinessOptions } from "../../models/walk-readiness.model";
import { enumValueForKey } from "../enums";
import { storedGridReference } from "../grid-reference";
import { configuredRiskAssessmentSections, riskAssessmentWarningMessage, unconfirmedRiskAssessmentSections } from "./risk-assessment";

export function walkReadinessOptions(config: Partial<WalksConfig> | null, riskAssessmentSections?: WalkRiskAssessmentSection[]): WalkReadinessOptions {
  return {
    requireFinishTime: config?.requireFinishTime !== false,
    requireWalkShape: config?.requireWalkLeaderDisplayName !== false,
    requireRiskAssessment: config?.requireRiskAssessment !== false,
    riskAssessmentSections: riskAssessmentSections ?? configuredRiskAssessmentSections(config?.riskAssessmentSections?.length ? config.riskAssessmentSections : null)
  };
}

export function walkDistanceValidationMessage(walk: ExtendedGroupEvent): string | null {
  return walk?.groupEvent?.distance_miles > 0 ? null : "Distance is missing";
}

function finishTimeMessage(walk: ExtendedGroupEvent): string | null {
  const finish = walk?.groupEvent?.end_date_time;
  if (!finish) {
    return "Estimated Finish Time has not been entered";
  } else if (!finish.includes(":")) {
    return `Estimated Finish time must be entered using hh:mm format but it's been entered as ${finish}`;
  } else if (isEmpty(finish.trim())) {
    return "Estimated Finish Time cannot be empty";
  } else {
    return null;
  }
}

function riskAssessmentMessage(walk: ExtendedGroupEvent, options: WalkReadinessOptions): string | null {
  if (unconfirmedRiskAssessmentSections(walk?.fields?.riskAssessment, options.riskAssessmentSections).length > 0) {
    const alert = riskAssessmentWarningMessage(walk?.fields?.riskAssessment, options.riskAssessmentSections);
    return `${alert.title}. ${alert.message}`;
  } else {
    return null;
  }
}

function finishLocationMessage(walk: ExtendedGroupEvent): string | null {
  const groupEvent = walk?.groupEvent;
  const walkType = enumValueForKey(WalkType, groupEvent?.shape);
  if (walkType === WalkType.LINEAR && isEmpty(storedGridReference(groupEvent?.end_location))) {
    return `Walk is ${WalkType.LINEAR} but no finish postcode has been entered in the Walk Details tab`;
  } else if (walkType === WalkType.CIRCULAR && !isEmpty(groupEvent?.end_location?.postcode) && groupEvent?.end_location?.postcode !== groupEvent?.start_location?.postcode) {
    return `Walk is ${WalkType.CIRCULAR} but the finish postcode ${groupEvent?.end_location?.postcode} does not match the Starting Postcode ${groupEvent?.start_location?.postcode} in the Walk Details tab`;
  } else {
    return null;
  }
}

export function walkReadinessIssues(walk: ExtendedGroupEvent, options: WalkReadinessOptions): WalkReadinessIssue[] {
  const groupEvent = walk?.groupEvent;
  const candidates: { key: WalkReadinessIssueKey; label: string; message: string | null }[] = [
    {key: WalkReadinessIssueKey.TITLE, label: "title", message: isEmpty(groupEvent?.title?.trim()) ? "title is missing" : null},
    {key: WalkReadinessIssueKey.DISTANCE, label: "distance", message: walkDistanceValidationMessage(walk)},
    {key: WalkReadinessIssueKey.START_TIME, label: "start time", message: isEmpty(groupEvent?.start_date_time) ? "start time is missing" : null},
    {key: WalkReadinessIssueKey.GRADE, label: "grade", message: isEmpty(groupEvent?.difficulty) ? "grade is missing" : null},
    {key: WalkReadinessIssueKey.DESCRIPTION, label: "description", message: isEmpty(groupEvent?.description) ? "description is missing" : null},
    {
      key: WalkReadinessIssueKey.START_LOCATION,
      label: "start postcode or grid reference",
      message: isEmpty(groupEvent?.start_location?.postcode) && isEmpty(storedGridReference(groupEvent?.start_location)) ? "both starting postcode and grid reference are missing" : null
    },
    {key: WalkReadinessIssueKey.FINISH_TIME, label: "finish time", message: options.requireFinishTime ? finishTimeMessage(walk) : null},
    {
      key: WalkReadinessIssueKey.WALK_SHAPE,
      label: "walk shape",
      message: options.requireWalkShape && isEmpty(groupEvent?.shape) ? "Walk shape (circular or linear) is missing. This can be entered on the Walk Details tab" : null
    },
    {key: WalkReadinessIssueKey.FINISH_LOCATION, label: "finish location", message: finishLocationMessage(walk)},
    {key: WalkReadinessIssueKey.RISK_ASSESSMENT, label: "risk assessment", message: options.requireRiskAssessment ? riskAssessmentMessage(walk, options) : null},
    {
      key: WalkReadinessIssueKey.CANCELLATION_REASON,
      label: "cancellation reason",
      message: groupEvent?.status === WalkStatus.CANCELLED && isEmpty(groupEvent?.cancellation_reason) ? "Walk cancellation reason is missing" : null
    }
  ];
  return candidates
    .filter(candidate => !!candidate.message)
    .map(candidate => ({key: candidate.key, label: candidate.label, message: candidate.message}));
}
