import { PageContentType } from "../../models/content-text.model";
import { RamblersEventType } from "../../models/ramblers-walks-manager.model";
import {
  albumRowMatchesEventDate,
  albumRowReferencesEvent,
  normalisedAlbumBasePaths,
  defaultPhotoAlbumBasePath,
  navbarPageContentCriteria,
  navbarPagePaths,
  photoAlbumLookupPrefixes,
  preferredWalkAlbumPage,
  walkAlbumEventIds
} from "./walk-album-lookup";

describe("walk-album-lookup", () => {
  it("includes the migrated walk id among album event ids", () => {
    expect(walkAlbumEventIds({
      id: "new-id",
      ramblersId: null,
      groupEvent: {id: null},
      fields: {migratedFromId: "67a9ec8aef3ed5028cd59e9b"}
    } as any)).toEqual(["new-id", "67a9ec8aef3ed5028cd59e9b"]);
  });

  it("normalises album base paths and drops blanks and duplicates", () => {
    expect(normalisedAlbumBasePaths([" /walks/photos/ ", "walks/weekends-away", "walks/photos", ""])).toEqual([
      "walks/photos",
      "walks/weekends-away"
    ]);
  });

  it("matches a carousel event id", () => {
    expect(albumRowReferencesEvent({carousel: {eventId: "67a9ec8aef3ed5028cd59e9b"}} as any, ["new-id", "67a9ec8aef3ed5028cd59e9b"])).toBe(true);
  });

  it("matches a carousel event date", () => {
    expect(albumRowMatchesEventDate({carousel: {eventDate: 1746831600000}} as any, 1746831600000)).toBe(true);
    expect(albumRowMatchesEventDate({carousel: {eventDate: 1746831600000}} as any, 1746918000000)).toBe(false);
  });

  it("prefers a nested weekend-away album over an index page when the event id matches", () => {
    const chosen = preferredWalkAlbumPage([
      {path: "walks/weekends-away/shropshire-may-2025", rows: [{type: PageContentType.TEXT, carousel: {name: "walks/weekends-away/shropshire-may-2025"}}]},
      {
        path: "walks/weekends-away/shropshire-may-2025/day-2",
        rows: [{
          type: PageContentType.ALBUM,
          carousel: {name: "walks/weekends-away/shropshire-may-2025/day-2", eventId: "old-id"}
        }]
      }
    ] as any, ["new-id", "old-id"], null);
    expect(chosen?.path).toEqual("walks/weekends-away/shropshire-may-2025/day-2");
  });

  it("can match an album under an extra path by event date when no event id is stored", () => {
    const chosen = preferredWalkAlbumPage([
      {
        path: "walks/weekends-away/shropshire-may-2025/day-2",
        rows: [{
          type: PageContentType.ALBUM,
          carousel: {name: "walks/weekends-away/shropshire-may-2025/day-2", eventDate: 1746831600000}
        }]
      }
    ] as any, ["new-id"], 1746831600000);
    expect(chosen?.path).toEqual("walks/weekends-away/shropshire-may-2025/day-2");
  });

  const eventsRow = (eventType: RamblersEventType) => ({type: PageContentType.EVENTS, events: {eventTypes: [eventType]}});

  it("puts walk and event albums under the navbar pages that list them, ignoring the header buttons", () => {
    const config = {
      group: {pages: [{title: "Home", href: ""}, {title: "Rambles", href: "rambles"}, {title: "Get Together", href: "/get-together/"}]},
      header: {navigationButtons: [{title: "Current Group Site", href: "https://www.ramblers.org.uk/go-walking/ramblers-groups/finchley-hornsey-group"}]}
    } as any;
    const pageContents = [
      {path: "rambles", rows: [{type: PageContentType.TEXT, columns: [{rows: [eventsRow(RamblersEventType.GROUP_WALK)]}]}]},
      {path: "get-together", rows: [eventsRow(RamblersEventType.GROUP_EVENT)]}
    ] as any;
    expect(defaultPhotoAlbumBasePath(config, pageContents, RamblersEventType.GROUP_WALK)).toEqual("rambles/photos");
    expect(defaultPhotoAlbumBasePath(config, pageContents, RamblersEventType.GROUP_EVENT)).toEqual("get-together/photos");
  });

  it("finds an events list on a page beneath a navbar item when the navbar page itself has none", () => {
    const config = {group: {pages: [{title: "Walks", href: "walks"}, {title: "Events", href: "events"}, {title: "Photos", href: "photos"}]}} as any;
    const pageContents = [
      {path: "walks", rows: [eventsRow(RamblersEventType.GROUP_WALK)]},
      {path: "events", rows: [{type: PageContentType.TEXT}, {type: PageContentType.ACTION_BUTTONS}]},
      {path: "events/social", rows: [{type: PageContentType.TEXT}, eventsRow(RamblersEventType.GROUP_EVENT)]},
      {path: "events/social/archive", rows: [eventsRow(RamblersEventType.GROUP_EVENT)]},
      {path: "photos", rows: [{type: PageContentType.ALBUM_INDEX}]}
    ] as any;
    expect(defaultPhotoAlbumBasePath(config, pageContents, RamblersEventType.GROUP_EVENT)).toEqual("events/social/photos");
    expect(defaultPhotoAlbumBasePath(config, pageContents, RamblersEventType.GROUP_WALK)).toEqual("walks/photos");
  });

  it("chooses the same album place whatever order equally ranked listings are found in", () => {
    const config = {group: {pages: [{title: "Calendar", href: "calendar"}]}} as any;
    const meetings = {path: "calendar/meetings", rows: [eventsRow(RamblersEventType.GROUP_EVENT)]};
    const archive = {path: "calendar/archive", rows: [eventsRow(RamblersEventType.GROUP_EVENT)]};
    expect(defaultPhotoAlbumBasePath(config, [meetings, archive] as any, RamblersEventType.GROUP_EVENT)).toEqual("calendar/archive/photos");
    expect(defaultPhotoAlbumBasePath(config, [archive, meetings] as any, RamblersEventType.GROUP_EVENT)).toEqual("calendar/archive/photos");
  });

  it("uses the event listing the site found, including one shown through a shared fragment", () => {
    const config = {group: {pages: [{title: "Events", href: "events"}], eventAreas: {
      socialEvents: {area: "events", programmePath: "events/social", programmePaths: ["events/social"]}
    }}} as any;
    expect(defaultPhotoAlbumBasePath(config, [], RamblersEventType.GROUP_EVENT)).toEqual("events/social/photos");
    expect(defaultPhotoAlbumBasePath(config, [], RamblersEventType.GROUP_WALK)).toBeNull();
  });

  it("loads the navbar pages and only those pages beneath them that list events", () => {
    const criteria = navbarPageContentCriteria([{title: "Events", href: "/events/"}, {title: "Website", href: "https://www.example.org.uk"}]) as any;
    expect(criteria.$or[0]).toEqual({path: {$in: ["events"]}});
    expect(criteria.$or[1].$and[1]).toEqual({$or: [{"rows.type": PageContentType.EVENTS}, {"rows.columns.rows.type": PageContentType.EVENTS}]});
    expect(criteria.$or.length).toBe(2);
    expect(navbarPageContentCriteria([])).toBeNull();
  });

  it("does not use an events list on a page outside the navbar", () => {
    const config = {group: {pages: [{title: "Events", href: "events"}]}} as any;
    const pageContents = [{path: "hidden/socials", rows: [eventsRow(RamblersEventType.GROUP_EVENT)]}] as any;
    expect(defaultPhotoAlbumBasePath(config, pageContents, RamblersEventType.GROUP_EVENT)).toBeNull();
  });

  it("ignores navbar links to other websites", () => {
    const config = {group: {pages: [{title: "Find a walk", href: "https://www.ramblers.org.uk/go-walking"}]}} as any;
    const pageContents = [{path: "https://www.ramblers.org.uk/go-walking", rows: [eventsRow(RamblersEventType.GROUP_WALK)]}] as any;
    expect(navbarPagePaths(config.group.pages)).toEqual([]);
    expect(defaultPhotoAlbumBasePath(config, pageContents, RamblersEventType.GROUP_WALK)).toBeNull();
  });

  it("has no album path when no navbar page lists the event type and none is configured", () => {
    const config = {group: {pages: [{title: "Walks", href: "walks"}]}} as any;
    expect(photoAlbumLookupPrefixes(config, [{path: "walks", rows: []}] as any, RamblersEventType.GROUP_WALK)).toEqual([]);
  });

  it("prefers configured album paths over the navbar", () => {
    const config = {group: {pages: [{title: "Walks", href: "walks"}], walkPhotoAlbumBasePath: "/gallery/walks/"}} as any;
    const pageContents = [{path: "walks", rows: [eventsRow(RamblersEventType.GROUP_WALK)]}] as any;
    expect(photoAlbumLookupPrefixes(config, pageContents, RamblersEventType.GROUP_WALK)).toEqual(["gallery/walks"]);
  });
});
