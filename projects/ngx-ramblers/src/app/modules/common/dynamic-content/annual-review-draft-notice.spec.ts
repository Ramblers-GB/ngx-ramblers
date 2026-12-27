import { TestBed } from "@angular/core/testing";
import { provideRouter } from "@angular/router";
import { LoggerTestingModule } from "ngx-logger/testing";
import { AnnualReviewService } from "../../../services/annual-review.service";
import { AnnualReviewDraftNotice } from "./annual-review-draft-notice";

describe("the draft Annual Review notice", () => {
  const review = {id: "review-1", path: "reviews/2030", organisation: "Example Area", title: "Annual Review", year: 2030, previewToken: "private-preview"};
  const service = {draftReviews: vi.fn().mockResolvedValue([review])};

  async function linksOn(path: string): Promise<string[]> {
    TestBed.configureTestingModule({imports: [LoggerTestingModule], providers: [provideRouter([]), {provide: AnnualReviewService, useValue: service}]});
    const fixture = TestBed.createComponent(AnnualReviewDraftNotice);
    fixture.componentRef.setInput("path", path);
    await fixture.whenStable();
    fixture.detectChanges();
    return [...fixture.nativeElement.querySelectorAll("a")].map(link => link.getAttribute("href"));
  }

  it.each(["reviews", "reviews/2030"])("links to the preview and the editor from %s", async path => {
    expect(await linksOn(path)).toEqual(["/annual-review/preview/private-preview", "/admin/content/annual-reviews?review=review-1"]);
  });

  it.each(["home", "reviews/2029"])("stays out of the way on %s", async path => {
    expect(await linksOn(path)).toEqual([]);
  });
});
