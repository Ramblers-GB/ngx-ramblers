import expect from "expect";
import { describe, it } from "mocha";
import { ExtendedGroupEvent } from "../../../projects/ngx-ramblers/src/app/models/group-event.model";
import { Organisation } from "../../../projects/ngx-ramblers/src/app/models/system.model";
import { RamblersEventType } from "../../../projects/ngx-ramblers/src/app/models/ramblers-walks-manager.model";
import {
  eventHasIndexablePublicSlug,
  eventListRootsFrom,
  eventRedirectTarget,
  homeRedirectTarget,
  isReservedSeoAppPath,
  missingPageSeoDescriptor,
  privateLinkSeoDescriptor
} from "./public-path-indexability";

describe("public-path-indexability", () => {

  const group = {eventAreas: {
    walks: {area: "walks", programmePath: "walks", programmePaths: ["walks"]},
    socialEvents: {area: "social", programmePath: "social", programmePaths: ["social"]}
  }} as Organisation;
  const siteRoots = eventListRootsFrom(group);

  it("keeps known app routes out of the not-found response", () => {
    expect(isReservedSeoAppPath("admin/members", siteRoots)).toBe(true);
    expect(isReservedSeoAppPath("login", siteRoots)).toBe(true);
    expect(isReservedSeoAppPath("search", siteRoots)).toBe(true);
    expect(isReservedSeoAppPath("walks", siteRoots)).toBe(true);
    expect(isReservedSeoAppPath("social", siteRoots)).toBe(true);
    expect(isReservedSeoAppPath("walks/add", siteRoots)).toBe(true);
    expect(isReservedSeoAppPath("walks/my-walks", siteRoots)).toBe(true);
    expect(isReservedSeoAppPath("walks/abc123/edit", siteRoots)).toBe(true);
    expect(isReservedSeoAppPath("home", siteRoots)).toBe(true);
    expect(isReservedSeoAppPath("committee/minutes/unsubscribe", siteRoots)).toBe(true);
    expect(isReservedSeoAppPath("home/extra", siteRoots)).toBe(false);
    expect(isReservedSeoAppPath("search/extra", siteRoots)).toBe(false);
  });

  it("does not treat unknown public pages as reserved app routes", () => {
    expect(isReservedSeoAppPath("this-page-does-not-exist-xyz", siteRoots)).toBe(false);
    expect(isReservedSeoAppPath("walks/missing-walk-slug", siteRoots)).toBe(false);
    expect(isReservedSeoAppPath("social/missing-event-slug", siteRoots)).toBe(false);
    expect(isReservedSeoAppPath("how-to/committee/missing", siteRoots)).toBe(false);
  });

  it("reserves whatever addresses the site uses for walks and social events", () => {
    const roots = eventListRootsFrom({
      eventAreas: {
        walks: {area: "go-walking", programmePath: "go-walking/programme", programmePaths: ["go-walking/programme"]},
        socialEvents: {area: "events", programmePath: "events", programmePaths: ["events"]}
      }
    } as Organisation);
    expect(isReservedSeoAppPath("go-walking", roots)).toBe(true);
    expect(isReservedSeoAppPath("go-walking/programme", roots)).toBe(true);
    expect(isReservedSeoAppPath("events", roots)).toBe(true);
    expect(isReservedSeoAppPath("go-walking/add", roots)).toBe(true);
    expect(isReservedSeoAppPath("walks", roots)).toBe(false);
  });

  it("describes a missing page as a not-found response crawlers should ignore", () => {
    expect(missingPageSeoDescriptor()).toEqual({
      title: "Page not found",
      description: "",
      contentHtml: "",
      robots: "noindex",
      httpStatus: 404
    });
  });

  it("serves private annual review links as found pages that search engines leave alone", () => {
    const found = {title: "Annual Review", description: "", contentHtml: "", robots: "noindex"};
    expect(privateLinkSeoDescriptor("annual-review/preview/AbC123")).toEqual(found);
    expect(privateLinkSeoDescriptor("/annual-review/contribute/AbC123")).toEqual(found);
  });

  it("leaves other annual review addresses to the usual checks", () => {
    expect(privateLinkSeoDescriptor("annual-review")).toBeNull();
    expect(privateLinkSeoDescriptor("annual-review/preview")).toBeNull();
    expect(privateLinkSeoDescriptor("annual-review/other/AbC123")).toBeNull();
    expect(privateLinkSeoDescriptor("annual-review/preview/AbC123/extra")).toBeNull();
    expect(privateLinkSeoDescriptor("publications/annual-reviews/2026")).toBeNull();
    expect(privateLinkSeoDescriptor(null)).toBeNull();
  });

  it("redirects an object-id walk address to the slug address", () => {
    const event = {
      id: "64b7f0c2e1a2b3c4d5e6f708",
      groupEvent: {url: "https://example.org/walks/chilham-circular", item_type: RamblersEventType.GROUP_WALK}
    } as unknown as ExtendedGroupEvent;
    expect(eventRedirectTarget("walks/64b7f0c2e1a2b3c4d5e6f708", event, group))
      .toEqual("/walks/chilham-circular");
  });

  it("redirects a social event filed under walks to the social address", () => {
    const event = {
      id: "abc123",
      groupEvent: {url: "christmas-meal", item_type: RamblersEventType.GROUP_EVENT}
    } as unknown as ExtendedGroupEvent;
    expect(eventRedirectTarget("walks/christmas-meal", event, group)).toEqual("/social/christmas-meal");
  });

  it("does not redirect when the request is already the official address", () => {
    const event = {
      id: "abc123",
      groupEvent: {url: "chilham-circular", item_type: RamblersEventType.GROUP_WALK}
    } as unknown as ExtendedGroupEvent;
    expect(eventRedirectTarget("walks/chilham-circular", event, group)).toBeNull();
  });

  it("only treats a real slug as publicly indexable", () => {
    expect(eventHasIndexablePublicSlug({
      groupEvent: {url: "https://example.org/walks/chilham-circular"}
    } as unknown as ExtendedGroupEvent)).toBe(true);
    expect(eventHasIndexablePublicSlug({
      id: "64b7f0c2e1a2b3c4d5e6f708",
      groupEvent: {url: "64b7f0c2e1a2b3c4d5e6f708"}
    } as unknown as ExtendedGroupEvent)).toBe(false);
    expect(eventHasIndexablePublicSlug({
      id: "64b7f0c2e1a2b3c4d5e6f708",
      groupEvent: {url: null}
    } as unknown as ExtendedGroupEvent)).toBe(false);
  });

  it("collapses /home onto the site root", () => {
    expect(homeRedirectTarget("/home")).toEqual("/");
    expect(homeRedirectTarget("/home/")).toEqual("/");
    expect(homeRedirectTarget("/")).toBeNull();
    expect(homeRedirectTarget("/contact-us")).toBeNull();
  });
});
