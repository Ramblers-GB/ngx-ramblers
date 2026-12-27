import { ComponentFixture, TestBed } from "@angular/core/testing";
import { AnnualReview } from "../../models/annual-review.model";
import { AnnualReviewService } from "../../services/annual-review.service";
import { AnnualReviewWidthAdjusterComponent } from "./annual-review-width-adjuster";

describe("the Annual Review width adjuster", () => {
  const review = {id: "review-1", contentWidth: 50} as AnnualReview;
  const service = {changeWidth: vi.fn(), errorMessage: (error: Error) => error.message};
  const context: {fixture: ComponentFixture<AnnualReviewWidthAdjusterComponent>; widths: (number | null)[]} = {fixture: null, widths: []};

  beforeEach(() => {
    vi.resetAllMocks();
    service.changeWidth.mockResolvedValue(review);
    TestBed.configureTestingModule({providers: [{provide: AnnualReviewService, useValue: service}]});
    context.widths = [];
    context.fixture = TestBed.createComponent(AnnualReviewWidthAdjusterComponent);
    context.fixture.componentRef.setInput("review", review);
    context.fixture.componentInstance.widthChange.subscribe(width => context.widths.push(width));
    context.fixture.detectChanges();
  });

  function press(label: string): void {
    const buttons: HTMLButtonElement[] = [...context.fixture.nativeElement.querySelectorAll("button")];
    buttons.find(button => button.getAttribute("aria-label") === label).click();
  }

  it("nudges in and out one step, showing and saving each change", async () => {
    press("Narrower");
    press("Wider");
    await vi.waitFor(() => expect(service.changeWidth.mock.calls).toEqual([["review-1", 48], ["review-1", 52]]));
    expect(context.widths).toEqual([48, 52]);
  });

  it("goes back to automatic", async () => {
    press("Automatic width");
    await vi.waitFor(() => expect(service.changeWidth).toHaveBeenCalledExactlyOnceWith("review-1", null));
    expect(context.widths).toEqual([null]);
  });

  it("says when a width was not saved", async () => {
    service.changeWidth.mockRejectedValue(new Error("Please try again"));
    await context.fixture.componentInstance.save(54);
    context.fixture.detectChanges();
    expect(context.fixture.nativeElement.querySelector("[role=alert]").textContent).toContain("Width not saved. Please try again");
  });
});
