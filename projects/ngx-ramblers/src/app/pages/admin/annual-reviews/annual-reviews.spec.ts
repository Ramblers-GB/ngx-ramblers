import { TestBed } from "@angular/core/testing";
import { ActivatedRoute, convertToParamMap, Router } from "@angular/router";
import { NEVER } from "rxjs";
import { AnnualReviewsComponent } from "./annual-reviews";
import { AnnualReviewContent, AnnualReviewSection, AnnualReviewSectionStatus } from "../../../models/annual-review.model";
import { AnnualReviewService } from "../../../services/annual-review.service";
import { ClipboardService } from "../../../services/clipboard.service";
import { DateUtilsService } from "../../../services/date-utils.service";
import { MemberLoginService } from "../../../services/member/member-login.service";
import { PageService } from "../../../services/page.service";
import { SystemConfigService } from "../../../services/system/system-config.service";
import { UrlService } from "../../../services/url.service";

describe("managing Annual Reviews", () => {
  const section = {id: "section-1", reviewId: "review-1", title: "One", status: AnnualReviewSectionStatus.SUBMITTED, updatedAt: 5} as AnnualReviewSection;
  const service = {createPdf: vi.fn()};

  function component(): AnnualReviewsComponent {
    vi.resetAllMocks();
    TestBed.configureTestingModule({providers: [
      {provide: AnnualReviewService, useValue: service},
      {provide: ActivatedRoute, useValue: {snapshot: {queryParamMap: convertToParamMap({})}, queryParamMap: NEVER}},
      {provide: SystemConfigService, useValue: {events: () => NEVER}},
      ...[Router, ClipboardService, DateUtilsService, MemberLoginService, PageService, UrlService].map(provide => ({provide, useValue: {}}))
    ]});
    TestBed.overrideComponent(AnnualReviewsComponent, {set: {template: "", imports: []}});
    const created = TestBed.createComponent(AnnualReviewsComponent).componentInstance;
    created.reviews.set([{review: {id: "review-2"}, sections: []}, {review: {id: "review-1"}, sections: [section]}] as AnnualReviewContent[]);
    created.requestedId.set("review-1");
    return created;
  }

  it("puts a finished PDF on its own year, even when another year has been chosen meanwhile", async () => {
    const page = component();
    service.createPdf.mockImplementation(async () => {
      page.requestedId.set("review-2");
      return {id: "review-1", pdfFile: "site-content/one.pdf"};
    });
    await page.createPdf(page.reviews()[1].review);
    expect(page.reviews().map(content => content.review.pdfFile)).toEqual([undefined, "site-content/one.pdf"]);
  });

  it("asks once before unsaved front page changes are lost", () => {
    const page = component();
    vi.spyOn(window, "scrollTo").mockImplementation(() => null);
    expect(page.confirmNavigationAway()).toBe(true);
    Object.defineProperty(page, "frontPageEditor", {value: () => ({anyUnsaved: () => true, changes: () => null})});
    expect(page.confirmNavigationAway()).toBe(false);
    expect(page.leaving()).toBe(true);
    expect(page.confirmNavigationAway()).toBe(true);
  });
});
