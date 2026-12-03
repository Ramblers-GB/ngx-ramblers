import { Injectable } from "@angular/core";
import { RiskAssessmentRecord } from "../../models/walk.model";
import { AlertMessage } from "../../models/alert-target.model";
import { WalkRiskAssessmentSection } from "../../models/walks-config.model";
import { pluraliseWithCount } from "../../functions/strings";
import {
  configuredRiskAssessmentSections,
  riskAssessmentWarningMessage,
  unconfirmedRiskAssessmentSections
} from "../../functions/walks/risk-assessment";

@Injectable({
  providedIn: "root"
})
export class RiskAssessmentService {

  public configuredSections(sections: WalkRiskAssessmentSection[]): WalkRiskAssessmentSection[] {
    return configuredRiskAssessmentSections(sections);
  }

  public unconfirmedSections(riskAssessment: RiskAssessmentRecord[], sections?: WalkRiskAssessmentSection[]): WalkRiskAssessmentSection[] {
    return unconfirmedRiskAssessmentSections(riskAssessment, sections);
  }

  public unconfirmedRiskAssessments(riskAssessment: RiskAssessmentRecord[], sections?: WalkRiskAssessmentSection[]): RiskAssessmentRecord[] {
    return this.unconfirmedSections(riskAssessment, sections).map(section => {
      const record = (riskAssessment || []).find(item => item.riskAssessmentKey === section.key);
      return record || {
        memberId: null,
        confirmed: false,
        confirmationDate: null,
        riskAssessmentSection: section.title,
        riskAssessmentKey: section.key
      };
    });
  }

  public unconfirmedRiskAssessmentsExist(riskAssessment: RiskAssessmentRecord[], sections?: WalkRiskAssessmentSection[]): boolean {
    return this.unconfirmedSections(riskAssessment, sections).length > 0;
  }

  public warningMessage(riskAssessment: RiskAssessmentRecord[], sections?: WalkRiskAssessmentSection[]): AlertMessage {
    return riskAssessmentWarningMessage(riskAssessment, sections);
  }

  public successMessage(riskAssessment: RiskAssessmentRecord[], sections?: WalkRiskAssessmentSection[]): AlertMessage {
    const configured = this.configuredSections(sections);
    return {
      title: "Risk Assessment complete",
      message: `All ${pluraliseWithCount(configured.length, "section")} have been confirmed`
    };
  }

}
