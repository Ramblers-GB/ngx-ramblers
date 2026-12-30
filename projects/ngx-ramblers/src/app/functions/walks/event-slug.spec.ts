import { convertTitleToSlug } from "../strings";
import { ExtendedGroupEvent } from "../../models/group-event.model";
import { addressMatchesTitle, eventHasPreviousSlug, eventMatchesIdentifier, previousSlugsAfterChange } from "./event-slug";

describe("previous walk addresses", () => {
  function walk(url: string, previousSlugs?: string[]): ExtendedGroupEvent {
    return {groupEvent: {url}, fields: {previousSlugs}} as ExtendedGroupEvent;
  }

  it("remembers the address being replaced, once", () => {
    expect(previousSlugsAfterChange(walk("hillside-park"), "riverside-loop")).toEqual(["hillside-park"]);
    expect(previousSlugsAfterChange(walk("riverside-loop", ["hillside-park"]), "woodland-walk")).toEqual(["hillside-park", "riverside-loop"]);
  });

  it("forgets an address the walk goes back to", () => {
    expect(previousSlugsAfterChange(walk("riverside-loop", ["hillside-park"]), "hillside-park")).toEqual(["riverside-loop"]);
  });

  it("records nothing when the address is unchanged or the walk had none", () => {
    expect(previousSlugsAfterChange(walk("hillside-park"), "hillside-park")).toEqual([]);
    expect(previousSlugsAfterChange(walk(null), "hillside-park")).toEqual([]);
  });

  it("recognises a walk by an address it used to have", () => {
    const moved = walk("riverside-loop", ["hillside-park"]);
    expect(eventHasPreviousSlug(moved, "hillside-park")).toBe(true);
    expect(eventHasPreviousSlug(moved, "riverside-loop")).toBe(false);
    expect(eventMatchesIdentifier(moved, "hillside-park")).toBe(true);
    expect(eventMatchesIdentifier(moved, "woodland-walk")).toBe(false);
  });
});

describe("addressMatchesTitle", () => {
  const walk = (title: string, url: string): any => ({groupEvent: {title, url}});

  it("accepts the title's own address, with or without a number added to keep it unique", () => {
    expect(addressMatchesTitle(walk("Riverside Loop", "riverside-loop"))).toBe(true);
    expect(addressMatchesTitle(walk("Riverside Loop", "riverside-loop-2"))).toBe(true);
    expect(addressMatchesTitle(walk("Riverside Loop", null))).toBe(true);
  });

  it("accepts addresses that leave out small words and punctuation, as generated ones do", () => {
    ["Circular walk from Hillside Park", "The Top of St Mary's Hill, via Riverside & Woodland"].forEach(title =>
      expect(addressMatchesTitle(walk(title, convertTitleToSlug(title)))).toBe(true));
    expect(addressMatchesTitle(walk("Circular walk from Hillside Park", "circular-walk-from-hillside-park"))).toBe(true);
  });

  it("ignores the difference between & and and, and between apostrophe styles", () => {
    expect(addressMatchesTitle(walk("Hillside & Riverside", "hillside-and-riverside"))).toBe(true);
    expect(addressMatchesTitle(walk("St Mary’s Hill", "st-marys-hill-0"))).toBe(true);
  });

  it("spots an address left over from an old title", () => {
    expect(addressMatchesTitle(walk("Riverside Loop", "hillside-park"))).toBe(false);
    expect(addressMatchesTitle(walk("Riverside", "riverside-loop"))).toBe(false);
  });
});
