import { range } from "es-toolkit/compat";
import { describe, expect, it } from "vitest";
import {
  annualReviewBody,
  annualReviewFilesBeingMade,
  annualReviewSlug,
  automaticWidth,
  bodyAfterPhotoRemoved,
  bodyAfterPhotosSwapped,
  bodyWithPhotoPlaced,
  chapterPhoto,
  chaptersFrom,
  contributorCanEdit,
  nearestWidth,
  partsForBooklet,
  partsWithPullQuote,
  photoPlacement,
  photoRows,
  reviewProgress,
  meetingPageFrom,
  reviewVenue,
  sectionSummary,
  storyIsShort,
  wordsForPaper
} from "./annual-review";
import { AnnualReview, AnnualReviewChapter, AnnualReviewLayout, AnnualReviewPhoto, AnnualReviewSection, AnnualReviewSectionStatus, AnnualReviewStatus } from "../models/annual-review.model";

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

  it("opens a chapter on the largest suitable photo from its most photographed story", () => {
    const photo = (caption: string, width = 1200, height = 900) => ({imageSource: caption, caption, width, height});
    const chapterOf = (...sections: AnnualReviewSection[]) => ({chapter: AnnualReviewChapter.GROUPS, title: "Groups", sections});
    const quiet = section({photos: [photo("lead"), photo("only", 3000, 2000)]});
    const busy = section({photos: [photo("lead"), photo("small"), photo("large", 1600, 1200), photo("tall", 900, 1600), photo("Route map", 4000, 3000), photo("", 4000, 3000)]});
    expect(chapterPhoto(chapterOf(quiet, busy)).caption).toBe("large");
    expect(chapterPhoto(chapterOf(section({photos: [photo("first")]}), section({photos: [photo("second")]}))).caption).toBe("second");
    expect(chapterPhoto(chapterOf(section({photos: [photo("first")]})))).toBeNull();
  });

  it("finds the meeting's venue from the postcode in its text", () => {
    const meeting = (id: string, body: string, chapter = AnnualReviewChapter.MEETING) => ({id, body, chapter}) as AnnualReviewSection;
    const agenda = meeting("agenda", "The meeting is at The Hall, Anytown, AB1 2CD. The agenda follows, with reports, elections and any other business.");
    const venue = meeting("venue", "The Hall, Anytown, AB1 2CD");
    const group = meeting("group", "AB1 2CD", AnnualReviewChapter.GROUPS);
    expect(reviewVenue([agenda, venue, group], "Saturday 6 February 2031")).toMatchObject({sectionId: "venue", postcode: "AB1 2CD"});
    expect(reviewVenue([agenda, venue, group], "Saturday 6 February 2031").wording).toContain("6 February 2031");
    expect(reviewVenue([group], null)).toBeNull();
  });

  it("opens the meeting page for the date the review gives, not a later meeting at the same venue", () => {
    const pages = ["events/agm/2032-02-07", "events/agm/2031-02-06", "events/agm/2030-02-02"].map(path => ({path, rows: []}));
    expect(meetingPageFrom(pages, "Saturday 6 February 2031 at 10am, with the minutes of 2 February 2030").path).toBe("events/agm/2031-02-06");
    expect(meetingPageFrom(pages, "Saturday 6th February 2031").path).toBe("events/agm/2031-02-06");
    expect(meetingPageFrom(pages, "Sunday 16 February 2031")).toBeNull();
    expect(meetingPageFrom([...pages, {path: "events/agm", rows: []}], "The Hall, AB1 2CD").path).toBe("events/agm");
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

  it("moves a closing photo up into the story for a booklet, and never away from its heading's text", () => {
    const photo = {imageSource: "site-content/end.jpeg"};
    expect(partsForBooklet([{markdown: "One\n\nTwo"}, {photo}], [])).toEqual([{markdown: "One"}, {photo}, {markdown: "Two"}]);
    expect(partsForBooklet([{markdown: "### Walks\n\nTwo"}], [photo])).toEqual([{photo}, {markdown: "### Walks\n\nTwo"}]);
    expect(partsForBooklet([{photo}, {markdown: "One\n\nTwo"}], [])).toEqual([{photo}, {markdown: "One\n\nTwo"}]);
  });

  it("sets photos in full rows without leaving one on its own", () => {
    const rows = (count: number) => photoRows(range(count).map(index => ({imageSource: `site-content/${index}.jpeg`}))).map(row => row.length);
    expect([0, 1, 2, 3, 4, 5, 6, 7].map(rows)).toEqual([[], [1], [2], [3], [2, 2], [2, 3], [3, 3], [2, 2, 3]]);
  });

  it("stops waiting for files that were never finished", () => {
    const started = 1000000;
    expect([60000, 16 * 60000].map(later => annualReviewFilesBeingMade({filesStartedAt: started} as AnnualReview, started + later))).toEqual([true, false]);
    expect(annualReviewFilesBeingMade(null, started)).toBe(false);
  });

  it("spells out contact addresses and finds page numbers for people reading on paper", () => {
    const paper = {host: "group.example.org.uk", anchors: {"buy-books": "/print#story-7"}};
    expect(wordsForPaper("Send it to our [contact form](/review?contact-us=true&role=secretary).", paper)).toBe("Send it to our [contact form](/review?contact-us=true&role=secretary) at group.example.org.uk.");
    expect(wordsForPaper("|Hill|[contact form](https://www.hill.example.org.uk/contact-us)|", paper)).toBe("|Hill|[hill.example.org.uk/contact-us](https://www.hill.example.org.uk/contact-us)|");
    expect(wordsForPaper("Offers are on the [back page](/review?section=buy-books).", paper)).toBe("Offers are on [page 00](/print#story-7).");
    expect(wordsForPaper("Offers are on the [back page](/review?section=buy-books).", {...paper, anchors: {}})).toBe("Offers are on the [back page](/review?section=buy-books).");
    expect(wordsForPaper("A [walk](https://hill.example.org.uk/walks) in June", paper)).toBe("A [walk](https://hill.example.org.uk/walks) in June");
  });

  it("keeps short stories together on a page, but not galleries", () => {
    expect([storyIsShort(section({body: "Short"})), storyIsShort(section({body: "Long ".repeat(400)})), storyIsShort(section({body: "Short", layout: AnnualReviewLayout.GALLERY}))]).toEqual([true, false, false]);
  });
});
