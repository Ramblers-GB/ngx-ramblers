import { describe, expect, it } from "vitest";
import { groupForSection } from "./annual-review-groups";
import { AreaGroup } from "../models/system.model";
import { ANNUAL_REVIEW_NO_GROUP, AnnualReviewChapter } from "../models/annual-review.model";

const groups = [
  {groupCode: "XX01", name: "Hilltop (Shire) Group"},
  {groupCode: "XX02", name: "River & Vale Group"},
  {groupCode: "XX03", name: "East Shire Walking Group"},
  {groupCode: "XX04", name: "River Group"}
] as AreaGroup[];

function codeFor(title: string, values = {}): string | null {
  return groupForSection({title, chapter: AnnualReviewChapter.GROUPS, ...values}, groups)?.groupCode || null;
}

describe("matching a review section to its group", () => {
  it("matches short titles, ampersands and extra wording", () => {
    expect(codeFor("Hilltop")).toBe("XX01");
    expect(codeFor("River and Vale")).toBe("XX02");
    expect(codeFor("River & Vale: your host group")).toBe("XX02");
    expect(codeFor("East Shire")).toBe("XX03");
    expect(codeFor("River")).toBe("XX04");
  });

  it("does not guess from part of a word, an unknown name or another part of the review", () => {
    expect(codeFor("Riverside walks")).toBeNull();
    expect(codeFor("Lakeside")).toBeNull();
    expect(codeFor("Hilltop", {chapter: AnnualReviewChapter.FEATURES})).toBeNull();
  });

  it("follows the co-ordinator's choice over the title", () => {
    expect(codeFor("Our year", {groupCode: "XX03"})).toBe("XX03");
    expect(codeFor("Hilltop", {groupCode: ANNUAL_REVIEW_NO_GROUP})).toBeNull();
    expect(codeFor("Hilltop", {groupCode: "XX99"})).toBeNull();
  });
});
