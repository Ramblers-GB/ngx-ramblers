import { describe, expect, it } from "vitest";
import { PageContent, PageContentType } from "../../models/content-text.model";
import { RamblersEventType } from "../../models/ramblers-walks-manager.model";
import { Organisation } from "../../models/system.model";
import { eventAreaFor, eventAreasFrom, eventPageMergeFields } from "./event-areas";

function eventsPage(path: string, ...eventTypes: RamblersEventType[]): PageContent {
  return {path, rows: [{type: PageContentType.EVENTS, events: {eventTypes}}]} as PageContent;
}

function site(navbar: string[], pages: PageContent[], configured: Partial<Organisation> = {}): Organisation {
  const group = {pages: navbar.map(href => ({href, title: href})), ...configured} as Organisation;
  return {...group, eventAreas: eventAreasFrom(group, pages)};
}

describe("event areas", () => {
  it("takes the navbar page that has the events row, whatever it is called", () => {
    const group = site(["about-us", "go-walking", "notice-board"], [
      eventsPage("walks", RamblersEventType.GROUP_WALK),
      eventsPage("go-walking", RamblersEventType.GROUP_WALK),
      eventsPage("notice-board", RamblersEventType.GROUP_EVENT)
    ]);
    expect(eventAreaFor(group, RamblersEventType.GROUP_WALK)).toMatchObject({area: "go-walking", programmePath: "go-walking"});
    expect(eventAreaFor(group, RamblersEventType.GROUP_EVENT)).toMatchObject({area: "notice-board", programmePath: "notice-board"});
  });

  it("takes the navbar page above the programme when the events row is on a page beneath it", () => {
    const group = site(["go-walking"], [eventsPage("go-walking/programme", RamblersEventType.GROUP_WALK)]);
    expect(eventAreaFor(group, RamblersEventType.GROUP_WALK)).toMatchObject({area: "go-walking", programmePath: "go-walking/programme"});
  });

  it("takes the navbar page itself when several pages beneath it list events", () => {
    const group = site(["events"], [eventsPage("events/holidays", RamblersEventType.GROUP_EVENT), eventsPage("events/social", RamblersEventType.GROUP_EVENT)]);
    expect(eventAreaFor(group, RamblersEventType.GROUP_EVENT)).toMatchObject({area: "events", programmePath: "events"});
  });

  it("uses the navbar before a stored address, and the stored address before an unlinked page", () => {
    const pages = [eventsPage("old-programme", RamblersEventType.GROUP_WALK), eventsPage("programme", RamblersEventType.GROUP_WALK)];
    expect(eventAreaFor(site(["programme"], pages, {walksBasePath: "old-programme"}), RamblersEventType.GROUP_WALK)?.area).toBe("programme");
    expect(eventAreaFor(site(["about-us"], pages, {walksBasePath: "/programme/"}), RamblersEventType.GROUP_WALK)?.area).toBe("programme");
    expect(eventAreaFor(site(["about-us"], [pages[0]]), RamblersEventType.GROUP_WALK)?.area).toBe("old-programme");
  });

  it("finds a programme shown through a shared fragment, at the page showing it", () => {
    const fragment = {...eventsPage("fragments/programme", RamblersEventType.GROUP_WALK), id: "programme"};
    const outer = {id: "outer", path: "fragments/outer", rows: [{type: PageContentType.SHARED_FRAGMENT, fragment: {pageContentId: "programme"}}, {type: PageContentType.SHARED_FRAGMENT, fragment: {pageContentId: "outer"}}]} as PageContent;
    const showing = (path: string, pageContentId: string) => ({id: path, path, rows: [{type: PageContentType.TEXT, columns: [{rows: [{type: PageContentType.SHARED_FRAGMENT, fragment: {pageContentId}}]}]}]}) as PageContent;
    expect(eventAreaFor(site(["go-walking"], [fragment, showing("go-walking", "programme")]), RamblersEventType.GROUP_WALK)).toMatchObject({area: "go-walking", programmePaths: ["go-walking"]});
    expect(eventAreaFor(site(["go-walking"], [fragment, outer, showing("go-walking/programme", "outer")]), RamblersEventType.GROUP_WALK)).toMatchObject({area: "go-walking", programmePath: "go-walking/programme"});
    expect(eventAreaFor(site(["go-walking"], [fragment]), RamblersEventType.GROUP_WALK)).toBeNull();
  });

  it("uses the wellbeing walks programme when no page in the navbar lists group walks", () => {
    const wellbeing = eventsPage("wellbeing", RamblersEventType.WELLBEING_WALK);
    const walks = eventsPage("go-walking", RamblersEventType.GROUP_WALK);
    expect(eventAreaFor(site(["wellbeing"], [wellbeing]), RamblersEventType.WELLBEING_WALK)?.area).toBe("wellbeing");
    expect(eventAreaFor(site(["wellbeing"], [walks, wellbeing], {walksBasePath: "old-programme"}), RamblersEventType.WELLBEING_WALK)?.area).toBe("wellbeing");
    expect(eventAreaFor(site(["wellbeing", "go-walking"], [walks, wellbeing]), RamblersEventType.WELLBEING_WALK)?.area).toBe("go-walking");
  });

  it("never guesses an address when no page lists events", () => {
    expect(eventAreaFor(site(["about-us"], []), RamblersEventType.GROUP_WALK)).toBeNull();
  });

  it("puts social events under the walks programme when a site has no social events page", () => {
    const group = site(["go-walking"], [eventsPage("go-walking", RamblersEventType.GROUP_WALK)]);
    expect(eventAreaFor(group, RamblersEventType.GROUP_EVENT)?.area).toBe("go-walking");
    expect(group.eventAreas?.socialEvents).toBeNull();
  });

  it("gives emails the full programme addresses, or the home page when there is none", () => {
    const group = site(["go-walking"], [eventsPage("go-walking/programme", RamblersEventType.GROUP_WALK)]);
    expect(eventPageMergeFields(group, "https://group.example.org.uk").WALKS_URL).toBe("https://group.example.org.uk/go-walking/programme");
    expect(eventPageMergeFields(site([], []), "https://group.example.org.uk").WALKS_URL).toBe("https://group.example.org.uk");
  });
});
