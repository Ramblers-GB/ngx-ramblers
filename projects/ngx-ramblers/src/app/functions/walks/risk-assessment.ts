import { isArray } from "es-toolkit/compat";
import { AlertMessage } from "../../models/alert-target.model";
import { RiskAssessmentRecord } from "../../models/walk.model";
import { DEFAULT_WALK_RISK_ASSESSMENT_SECTIONS, WalkRiskAssessmentSection } from "../../models/walks-config.model";
import { pluraliseWithCount } from "../strings";

export function configuredRiskAssessmentSections(sections: WalkRiskAssessmentSection[]): WalkRiskAssessmentSection[] {
  return isArray(sections) ? sections : DEFAULT_WALK_RISK_ASSESSMENT_SECTIONS;
}

export function unconfirmedRiskAssessmentSections(riskAssessment: RiskAssessmentRecord[], sections?: WalkRiskAssessmentSection[]): WalkRiskAssessmentSection[] {
  return configuredRiskAssessmentSections(sections).filter(section => {
    const record = (riskAssessment || []).find(item => item.riskAssessmentKey === section.key);
    return !record?.confirmed;
  });
}

export function riskAssessmentWarningMessage(riskAssessment: RiskAssessmentRecord[], sections?: WalkRiskAssessmentSection[]): AlertMessage {
  const unconfirmed = unconfirmedRiskAssessmentSections(riskAssessment, sections);
  return {
    title: "Risk Assessment not yet complete",
    message: `Please complete the following ${pluraliseWithCount(unconfirmed.length, "section")}: ${unconfirmed.map(section => section.title).join(", ")}`
  };
}
