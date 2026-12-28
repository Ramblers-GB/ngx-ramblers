import expect from "expect";
import { describe, it } from "mocha";
import { Request, Response } from "express";
import { contributionFrom, figuresFrom, photosFrom, previewContent, publishedContent, requireAnnualReviewAdmin, sectionForNewReview } from "./annual-review-access";
import { AnnualReview, AnnualReviewChapter, AnnualReviewSection, AnnualReviewSectionStatus, AnnualReviewStatus } from "../../../projects/ngx-ramblers/src/app/models/annual-review.model";

const review = {id: "review-1", path: "annual-review/2026", title: "Annual Review", status: AnnualReviewStatus.PUBLISHED, previewToken: "private-preview"} as AnnualReview;
const section = {
  id: "section-1", reviewId: "review-1", slug: "example-group", title: "Example Group", chapter: AnnualReviewChapter.GROUPS, order: 1, body: "Our year",
  contributorName: "Alex Reed", contributorEmail: "alex@group.example.org.uk", reviewNote: "Shorter please", token: "private-link",
  photos: [{imageSource: "site-content/one.jpeg"}], figures: [], status: AnnualReviewSectionStatus.APPROVED
} as AnnualReviewSection;

function outcomeFor(user: object | null): {allowed: boolean; status: number | null} {
  const outcome: {allowed: boolean; status: number | null} = {allowed: false, status: null};
  const res = {
    status: (code: number) => {
      outcome.status = code;
      return {json: () => null};
    }
  };
  requireAnnualReviewAdmin({user} as unknown as Request, res as unknown as Response, () => outcome.allowed = true);
  return outcome;
}

describe("annual review access rules", () => {
  it("lets annual review admins and content admins in and refuses everyone else", () => {
    expect(outcomeFor({annualReviewAdmin: true})).toEqual({allowed: true, status: null});
    expect(outcomeFor({contentAdmin: true})).toEqual({allowed: true, status: null});
    expect(outcomeFor({committee: true, memberAdmin: true})).toEqual({allowed: false, status: 403});
    expect(outcomeFor(null)).toEqual({allowed: false, status: 403});
  });

  it("publishes approved sections only, without private links or contributor contact details", () => {
    const content = publishedContent(review, [section, {...section, id: "section-2", status: AnnualReviewSectionStatus.SUBMITTED}]);
    expect(content.sections.map(item => item.id)).toEqual(["section-1"]);
    const published = JSON.stringify(content);
    ["private-preview", "private-link", "alex@group.example.org.uk", "Shorter please"].forEach(secret => expect(published).not.toContain(secret));
  });

  it("publishes no sections while the review is still being collected", () => {
    expect(publishedContent({...review, status: AnnualReviewStatus.COLLECTING}, [section]).sections).toEqual([]);
  });

  it("previews every section but never the private links", () => {
    const content = previewContent(review, [{...section, status: AnnualReviewSectionStatus.DRAFT}]);
    expect(content.sections).toHaveLength(1);
    expect(JSON.stringify(content)).not.toContain("private-link");
  });

  it("accepts stored photos only, so outside addresses cannot be slipped in", () => {
    const photos = [{imageSource: "site-content/two.jpeg"}, {imageSource: "https://elsewhere.example/track.png"}, {imageSource: "site-content/../secret"}, {imageSource: 5}];
    expect(photosFrom(photos, []).map(photo => photo.imageSource)).toEqual(["site-content/two.jpeg"]);
  });

  it("drops figures that are missing a number or a label", () => {
    expect(figuresFrom([{value: "103", label: "walks"}, {value: "5"}, null])).toEqual([{value: "103", label: "walks"}]);
    expect(figuresFrom("nonsense")).toEqual([]);
  });

  it("takes only the contributor's own fields from what they send", () => {
    const saved = contributionFrom({title: "", body: "New", byline: "Somebody Else", status: AnnualReviewSectionStatus.APPROVED, token: "mine"} as object, section);
    expect(saved.title).toBe("Example Group");
    expect(saved.body).toBe("New");
    expect(saved).not.toHaveProperty("byline");
    expect(saved).not.toHaveProperty("status");
    expect(saved).not.toHaveProperty("token");
  });

  it("starts a new year with the same contributors, an empty story and a fresh link", () => {
    const next = sectionForNewReview(section, "review-2");
    expect(next).toMatchObject({reviewId: "review-2", title: "Example Group", contributorName: "Alex Reed", status: AnnualReviewSectionStatus.NOT_STARTED, photos: []});
    expect(next.byline).toBe("Alex Reed");
    expect(sectionForNewReview({...section, contributorMemberId: "member-1", byline: "Alex Reed, Chair"}, "review-2")).toMatchObject({contributorMemberId: "member-1", byline: "Alex Reed, Chair"});
    expect(next).not.toHaveProperty("body");
    expect(next.token).not.toBe("private-link");
  });
});
