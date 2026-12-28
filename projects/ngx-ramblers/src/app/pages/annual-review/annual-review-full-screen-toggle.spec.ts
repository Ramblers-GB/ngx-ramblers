import { ComponentFixture, TestBed } from "@angular/core/testing";
import { AnnualReview } from "../../models/annual-review.model";
import { AnnualReviewService } from "../../services/annual-review.service";
import { AnnualReviewFullScreenToggleComponent } from "./annual-review-full-screen-toggle";

describe("the Annual Review full-screen toggle", () => {
  const service = {changeFullScreen: vi.fn(), errorMessage: (error: Error) => error.message};
  const context: {fixture: ComponentFixture<AnnualReviewFullScreenToggleComponent>; changes: boolean[]} = {fixture: null, changes: []};

  beforeEach(() => {
    vi.resetAllMocks();
    service.changeFullScreen.mockResolvedValue({});
    TestBed.configureTestingModule({providers: [{provide: AnnualReviewService, useValue: service}]});
    context.changes = [];
    context.fixture = TestBed.createComponent(AnnualReviewFullScreenToggleComponent);
    context.fixture.componentRef.setInput("review", {id: "review-1"} as AnnualReview);
    context.fixture.componentInstance.fullScreenChange.subscribe(change => context.changes.push(change));
    context.fixture.detectChanges();
  });

  it("says in words what pressing it will do", () => {
    const label = () => context.fixture.nativeElement.querySelector("button span").textContent;
    expect(label()).toBe("Full screen");
    context.fixture.componentRef.setInput("review", {id: "review-1", fullScreen: true} as AnnualReview);
    context.fixture.detectChanges();
    expect(label()).toBe("Exit full screen");
  });

  it("shows and saves full screen when pressed", async () => {
    context.fixture.nativeElement.querySelector("button").click();
    await vi.waitFor(() => expect(service.changeFullScreen).toHaveBeenCalledExactlyOnceWith("review-1", true));
    expect(context.changes).toEqual([true]);
  });

  it("turns off again when already full screen", async () => {
    context.fixture.componentRef.setInput("review", {id: "review-1", fullScreen: true} as AnnualReview);
    await context.fixture.componentInstance.toggle();
    expect(service.changeFullScreen).toHaveBeenCalledExactlyOnceWith("review-1", false);
    expect(context.changes).toEqual([false]);
  });

  it("goes back and says so when the change was not saved", async () => {
    service.changeFullScreen.mockRejectedValue(new Error("Please try again"));
    await context.fixture.componentInstance.toggle();
    context.fixture.detectChanges();
    expect(context.changes).toEqual([true, false]);
    expect(context.fixture.nativeElement.querySelector("[role=alert]").textContent).toContain("Full screen not saved. Please try again");
  });
});
