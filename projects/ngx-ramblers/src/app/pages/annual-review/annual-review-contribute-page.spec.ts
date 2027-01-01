import { TestBed } from "@angular/core/testing";
import { ActivatedRoute } from "@angular/router";
import { NEVER } from "rxjs";
import { AnnualReviewContributePageComponent } from "./annual-review-contribute-page";
import { AnnualReviewContributionForm, AnnualReviewSection, AnnualReviewSectionStatus } from "../../models/annual-review.model";
import { AnnualReviewAccessService } from "../../services/annual-review-access.service";
import { AnnualReviewService } from "../../services/annual-review.service";
import { DateUtilsService } from "../../services/date-utils.service";
import { PageService } from "../../services/page.service";
import { UrlService } from "../../services/url.service";

describe("correcting a section that has been sent in", () => {
  const section = {id: "section-1", title: "One", body: "Tpyo", status: AnnualReviewSectionStatus.SUBMITTED, updatedAt: 5} as AnnualReviewSection;
  const service = {saveContribution: vi.fn(), contributionPhotoUrl: () => ""};

  function page(administrator: boolean): AnnualReviewContributePageComponent {
    vi.resetAllMocks();
    TestBed.configureTestingModule({providers: [
      {provide: AnnualReviewService, useValue: service},
      {provide: AnnualReviewAccessService, useValue: {available: () => administrator}},
      {provide: ActivatedRoute, useValue: {paramMap: NEVER}},
      ...[DateUtilsService, PageService, UrlService].map(provide => ({provide, useValue: {}}))
    ]});
    TestBed.overrideComponent(AnnualReviewContributePageComponent, {set: {template: "", imports: []}});
    const created = TestBed.createComponent(AnnualReviewContributePageComponent).componentInstance;
    created.form.set({review: {}, section, editable: true} as AnnualReviewContributionForm);
    created.draft.set(section);
    created.change({body: "Typo"});
    return created;
  }

  it("leaves a co-ordinator able to approve it straight after saving", async () => {
    const contribute = page(true);
    service.saveContribution.mockResolvedValue({review: {}, section: {...section, body: "Typo", updatedAt: 6}, editable: true});
    await contribute.save(false);
    expect(contribute.decisionNeeded()).toBe(true);
    expect(contribute.unsaved()).toBe(false);
    expect(contribute.form().section.updatedAt).toBe(6);
    expect(contribute.savedMessage()).toBe("Your changes have been saved.");
  });

  it("asks once before unsaved wording is lost, and asks again after more typing", () => {
    const contribute = page(false);
    expect(contribute.confirmNavigationAway()).toBe(false);
    expect(contribute.errorMessage()).toContain("not saved");
    contribute.change({body: "More"});
    expect(contribute.confirmNavigationAway()).toBe(false);
    expect(contribute.confirmNavigationAway()).toBe(true);
  });

  it("lets someone leave freely once their wording is saved", async () => {
    const contribute = page(false);
    service.saveContribution.mockResolvedValue({review: {}, section: {...section, body: "Typo", updatedAt: 6}, editable: true});
    await contribute.save(false);
    expect(contribute.confirmNavigationAway()).toBe(true);
  });

  it("never offers a contributor the decision", () => {
    expect(page(false).decisionNeeded()).toBe(false);
  });
});
