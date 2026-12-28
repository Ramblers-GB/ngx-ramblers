import { TestBed } from "@angular/core/testing";
import { ActivatedRoute, convertToParamMap } from "@angular/router";
import { BehaviorSubject, EMPTY } from "rxjs";
import { AnnualReviewChapter, AnnualReviewContent, AnnualReviewLayout, AnnualReviewSection } from "../../models/annual-review.model";
import { PageService } from "../../services/page.service";
import { UrlService } from "../../services/url.service";
import { SiteEditService } from "../../site-edit/site-edit.service";
import { AnnualReviewViewComponent } from "./annual-review-view";

describe("the Annual Review's reading strip", () => {
  const story = (id: string, chapter: AnnualReviewChapter, order: number) => ({id, slug: id, title: id, chapter, order, layout: AnnualReviewLayout.STORY, body: "Words"}) as AnnualReviewSection;
  const sections = [story("welcome-one", AnnualReviewChapter.WELCOME, 1), story("welcome-two", AnnualReviewChapter.WELCOME, 2), story("group-one", AnnualReviewChapter.GROUPS, 3)];
  const params = new BehaviorSubject(convertToParamMap({}));

  function view(): AnnualReviewViewComponent {
    TestBed.configureTestingModule({providers: [
      {provide: ActivatedRoute, useValue: {queryParamMap: params}},
      {provide: PageService, useValue: {setTitle: vi.fn()}},
      {provide: SiteEditService, useValue: {active: () => false, events: EMPTY}},
      {provide: UrlService, useValue: {imageSource: (source: string) => source}}
    ]}).overrideComponent(AnnualReviewViewComponent, {set: {template: "", imports: []}});
    const fixture = TestBed.createComponent(AnnualReviewViewComponent);
    fixture.componentRef.setInput("content", {review: {title: "Annual Review", year: 2026}, sections} as AnnualReviewContent);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  beforeEach(() => params.next(convertToParamMap({})));

  it("offers the first story until a chapter is selected, then that chapter's first story", () => {
    const review = view();
    expect(review.readNext().id).toBe("welcome-one");
    review.currentChapter.set(AnnualReviewChapter.GROUPS);
    expect(review.readNext().id).toBe("group-one");
  });

  it("offers the following story while reading, and nothing after the last", () => {
    const review = view();
    params.next(convertToParamMap({section: "welcome-two"}));
    expect(review.readNext().id).toBe("group-one");
    params.next(convertToParamMap({section: "group-one"}));
    expect(review.readNext()).toBeNull();
  });
});
