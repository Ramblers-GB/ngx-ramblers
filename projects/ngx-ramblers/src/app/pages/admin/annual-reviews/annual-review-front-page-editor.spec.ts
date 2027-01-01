import { signal } from "@angular/core";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { AnnualReviewFrontPageEditorComponent } from "./annual-review-front-page-editor";
import { AnnualReview, AnnualReviewStatus } from "../../../models/annual-review.model";
import { AnnualReviewService } from "../../../services/annual-review.service";
import { UrlService } from "../../../services/url.service";

describe("the Annual Review front page editor", () => {
  const review = {id: "review-1", title: "Annual Review", introduction: "Hello", year: 2030, status: AnnualReviewStatus.COLLECTING, updatedAt: 5} as AnnualReview;
  const service = {update: vi.fn(), photoUrl: () => signal("/photos"), errorMessage: (error: Error) => error.message};
  const context: {fixture: ComponentFixture<AnnualReviewFrontPageEditorComponent>} = {fixture: null};

  beforeEach(() => {
    vi.resetAllMocks();
    TestBed.configureTestingModule({providers: [
      {provide: AnnualReviewService, useValue: service},
      {provide: UrlService, useValue: {imageSource: (source: string) => source}}
    ]});
    TestBed.overrideComponent(AnnualReviewFrontPageEditorComponent, {set: {template: "", imports: []}});
    context.fixture = TestBed.createComponent(AnnualReviewFrontPageEditorComponent);
    context.fixture.componentRef.setInput("review", review);
    context.fixture.detectChanges();
  });

  it("keeps unsaved wording when a PDF is created, and shows the new PDF", () => {
    context.fixture.componentInstance.change({introduction: "Unsaved"});
    context.fixture.componentRef.setInput("review", {...review, pdfFile: "site-content/new.pdf"});
    context.fixture.detectChanges();
    expect(context.fixture.componentInstance.draft()).toMatchObject({introduction: "Unsaved", pdfFile: "site-content/new.pdf"});
    expect(context.fixture.componentInstance.unsaved()).toBe(true);
  });

  it("sends only what was changed, with the version it was based on", async () => {
    service.update.mockResolvedValue({...review, introduction: "New", updatedAt: 6});
    context.fixture.componentInstance.change({introduction: "New"});
    await context.fixture.componentInstance.save();
    expect(service.update).toHaveBeenCalledExactlyOnceWith("review-1", {introduction: "New", updatedAt: 5});
    expect(context.fixture.componentInstance.unsaved()).toBe(false);
  });

  it("checks against the version that was on the page when editing began, even after a PDF brings in a newer one", async () => {
    service.update.mockRejectedValue(new Error("Someone else has saved"));
    context.fixture.componentInstance.change({introduction: "Mine"});
    context.fixture.componentRef.setInput("review", {...review, introduction: "Theirs", updatedAt: 9});
    context.fixture.detectChanges();
    await context.fixture.componentInstance.save();
    expect(service.update).toHaveBeenCalledExactlyOnceWith("review-1", {introduction: "Mine", updatedAt: 5});
  });

  it("saves twice in a row, basing the second save on the first and keeping what was typed in between", async () => {
    const editor = context.fixture.componentInstance;
    editor.saved.subscribe(saved => context.fixture.componentRef.setInput("review", saved));
    service.update.mockImplementationOnce(async () => {
      editor.change({title: "Typed while saving"});
      return {...review, introduction: "First", updatedAt: 6};
    }).mockResolvedValueOnce({...review, introduction: "First", title: "Typed while saving", updatedAt: 7});
    editor.change({introduction: "First"});
    await editor.save();
    expect(editor.unsaved()).toBe(true);
    await editor.save();
    expect(service.update).toHaveBeenLastCalledWith("review-1", {title: "Typed while saving", updatedAt: 6});
    expect(editor.unsaved()).toBe(false);
  });

  it("keeps the wording when it could not be saved", async () => {
    service.update.mockRejectedValue(new Error("Someone else has saved"));
    context.fixture.componentInstance.change({introduction: "New"});
    await context.fixture.componentInstance.save();
    expect(context.fixture.componentInstance.draft().introduction).toBe("New");
    expect(context.fixture.componentInstance.unsaved()).toBe(true);
  });

  it("starts afresh when another year is chosen", () => {
    context.fixture.componentInstance.change({introduction: "Unsaved"});
    context.fixture.componentRef.setInput("review", {...review, id: "review-2", introduction: "Another year"});
    context.fixture.detectChanges();
    expect(context.fixture.componentInstance.draft().introduction).toBe("Another year");
  });

  it("keeps each year's unsaved wording while another year is looked at", () => {
    const editor = context.fixture.componentInstance;
    editor.change({introduction: "Unsaved"});
    context.fixture.componentRef.setInput("review", {...review, id: "review-2", introduction: "Another year"});
    context.fixture.detectChanges();
    expect(editor.unsaved()).toBe(false);
    expect(editor.anyUnsaved()).toBe(true);
    context.fixture.componentRef.setInput("review", review);
    context.fixture.detectChanges();
    expect(editor.draft().introduction).toBe("Unsaved");
  });

  it("can take the deadline away again", async () => {
    context.fixture.componentRef.setInput("review", {...review, deadline: 1000});
    context.fixture.detectChanges();
    service.update.mockResolvedValue({...review, deadline: null, updatedAt: 6});
    context.fixture.componentInstance.deadlineChanged(null);
    await context.fixture.componentInstance.save();
    expect(service.update).toHaveBeenCalledExactlyOnceWith("review-1", {deadline: null, updatedAt: 5});
  });
});
