import { TestBed } from "@angular/core/testing";
import { AnnualReviewDecisionComponent } from "./annual-review-decision";
import { AnnualReviewSection, AnnualReviewSectionStatus } from "../../models/annual-review.model";
import { AnnualReviewService } from "../../services/annual-review.service";

describe("deciding on an Annual Review section", () => {
  const section = {id: "section-1", reviewId: "review-1", title: "One", status: AnnualReviewSectionStatus.SUBMITTED, updatedAt: 5} as AnnualReviewSection;
  const service = {updateSection: vi.fn(), errorMessage: (error: Error) => error.message};

  function component(): AnnualReviewDecisionComponent {
    vi.resetAllMocks();
    TestBed.configureTestingModule({providers: [{provide: AnnualReviewService, useValue: service}]});
    TestBed.overrideComponent(AnnualReviewDecisionComponent, {set: {template: "", imports: []}});
    const fixture = TestBed.createComponent(AnnualReviewDecisionComponent);
    fixture.componentRef.setInput("section", section);
    return fixture.componentInstance;
  }

  it("approves the version that is on the page being read", async () => {
    const decision = component();
    await decision.approve();
    expect(service.updateSection).toHaveBeenCalledExactlyOnceWith("section-1", {status: AnnualReviewSectionStatus.APPROVED, reviewNote: "", updatedAt: 5});
  });

  it("asks for changes to the version that is on the page being read", async () => {
    const decision = component();
    decision.startAsking();
    decision.note = " Shorter please ";
    await decision.askForChanges();
    expect(service.updateSection).toHaveBeenCalledExactlyOnceWith("section-1", {status: AnnualReviewSectionStatus.CHANGES_REQUESTED, reviewNote: "Shorter please", updatedAt: 5});
  });

  it("says why when the contributor has saved since", async () => {
    const decision = component();
    const failed = vi.fn();
    const decided = vi.fn();
    decision.failed.subscribe(failed);
    decision.decided.subscribe(decided);
    service.updateSection.mockRejectedValue(new Error("Changed since"));
    await decision.approve();
    expect(failed).toHaveBeenCalledExactlyOnceWith("Changed since");
    expect(decided).not.toHaveBeenCalled();
  });
});
