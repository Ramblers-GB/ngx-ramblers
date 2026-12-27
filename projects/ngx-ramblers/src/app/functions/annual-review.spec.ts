import { describe, expect, it } from "vitest";
import {
  annualReviewBody,
  annualReviewSlug,
  automaticWidth,
  bodyAfterPhotoRemoved,
  bodyAfterPhotosSwapped,
  bodyWithPhotoPlaced,
  chaptersFrom,
  contributorCanEdit,
  nearestWidth,
  partsWithPullQuote,
  photoPlacement,
  reviewProgress,
  sectionSummary
} from "./annual-review";
import { AnnualReviewChapter, AnnualReviewPhoto, AnnualReviewSection, AnnualReviewSectionStatus, AnnualReviewStatus } from "../models/annual-review.model";

const photos = ["one", "two", "three"].map(name => ({imageSource: `site-content/${name}.jpeg`, caption: name})) as AnnualReviewPhoto[];

function section(values: Partial<AnnualReviewSection>): AnnualReviewSection {
  return {title: "Example Group", chapter: AnnualReviewChapter.GROUPS, order: 1, body: "", photos: [], figures: [], status: AnnualReviewSectionStatus.NOT_STARTED, ...values} as AnnualReviewSection;
}

describe("annual review functions", () => {
  it("places marked photos in the story and leaves the rest for the gallery", () => {
    const body = annualReviewBody({body: "First.\n\n[photo 3]\n\nSecond.", photos});
    expect(body.lead).toEqual(photos[0]);
    expect(body.parts).toEqual([{markdown: "First."}, {photo: photos[2]}, {markdown: "Second."}]);
    expect(body.gallery).toEqual([photos[1]]);
  });

  it("ignores markers for photos that do not exist or have already been shown", () => {
    const body = annualReviewBody({body: "[photo 2]\n\nText\n\n[photo 2]\n\n[photo 9]", photos});
    expect(body.parts).toEqual([{photo: photos[1]}, {markdown: "Text"}]);
  });

  it("keeps markers pointing at the same photos when one is removed or two are swapped", () => {
    expect(bodyAfterPhotoRemoved("A\n\n[photo 2]\n\nB\n\n[photo 3]", 2)).toBe("A\n\nB\n\n[photo 2]");
    expect(bodyAfterPhotosSwapped("[photo 2]\n\nA\n\n[photo 3]", 2, 3)).toBe("[photo 3]\n\nA\n\n[photo 2]");
  });

  it("moves a photo between paragraphs and back to the gallery", () => {
    const placed = bodyWithPhotoPlaced("A\n\nB\n\nC", 2, 2);
    expect(placed).toBe("A\n\nB\n\n[photo 2]\n\nC");
    expect(photoPlacement(placed, 2)).toBe(2);
    expect(bodyWithPhotoPlaced(placed, 2, null)).toBe("A\n\nB\n\nC");
    expect(photoPlacement("A", 2)).toBeNull();
  });

  it("puts the pull quote mid-story without separating a heading from its text", () => {
    expect(partsWithPullQuote([{markdown: "A\n\n## Heading\n\nB"}], "Quote")).toEqual([{markdown: "A"}, {quote: "Quote"}, {markdown: "## Heading\n\nB"}]);
    expect(partsWithPullQuote([{markdown: "Only"}], "Quote")).toEqual([{markdown: "Only"}, {quote: "Quote"}]);
    expect(partsWithPullQuote([{photo: photos[1]}], "Quote")).toEqual([{quote: "Quote"}, {photo: photos[1]}]);
    expect(partsWithPullQuote([], "Quote")).toEqual([{quote: "Quote"}]);
    expect(partsWithPullQuote([{markdown: "A"}], "")).toEqual([{markdown: "A"}]);
  });

  it("orders chapters and leaves out empty ones", () => {
    const chapters = chaptersFrom([
      section({title: "Agenda", chapter: AnnualReviewChapter.MEETING}),
      section({title: "Second", order: 2}),
      section({title: "First", order: 1})
    ]);
    expect(chapters.map(chapter => chapter.title)).toEqual(["Around the groups", "Annual General Meeting"]);
    expect(chapters[0].sections.map(item => item.title)).toEqual(["First", "Second"]);
  });

  it("summarises from the story without headings, photo markers or link addresses", () => {
    expect(sectionSummary(section({body: "## Walks\n\n[photo 2]\n\nSee **our** [programme](https://group.example.org.uk)."}))).toBe("See our programme.");
    expect(sectionSummary(section({body: "First line,<br>second line."}))).toBe("First line, second line.");
    expect(sectionSummary(section({summary: "Written", body: "Other"}))).toBe("Written");
  });

  it("counts what has arrived and what is approved", () => {
    expect(reviewProgress([
      section({status: AnnualReviewSectionStatus.SUBMITTED}),
      section({status: AnnualReviewSectionStatus.APPROVED}),
      section({status: AnnualReviewSectionStatus.DRAFT})
    ])).toEqual({total: 3, received: 2, approved: 1});
  });

  it("stops contributors editing once approved or once the review is published", () => {
    expect(contributorCanEdit(AnnualReviewStatus.COLLECTING, AnnualReviewSectionStatus.CHANGES_REQUESTED)).toBe(true);
    expect(contributorCanEdit(AnnualReviewStatus.COLLECTING, AnnualReviewSectionStatus.APPROVED)).toBe(false);
    expect(contributorCanEdit(AnnualReviewStatus.PUBLISHED, AnnualReviewSectionStatus.DRAFT)).toBe(false);
  });

  it("widens the text and photos with the screen, within comfortable limits", () => {
    expect(automaticWidth(800)).toBe(41);
    expect(automaticWidth(1600)).toBeCloseTo(56);
    expect(automaticWidth(2560)).toBe(60);
  });

  it("keeps a chosen width on a step and within the limits", () => {
    expect(nearestWidth(50.9)).toBe(50);
    expect(nearestWidth(10)).toBe(36);
    expect(nearestWidth(200)).toBe(84);
  });

  it("makes readable page addresses", () => {
    expect(annualReviewSlug("Café & Walks: the group’s year!")).toBe("cafe-and-walks-the-groups-year");
  });
});
