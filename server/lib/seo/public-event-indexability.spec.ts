import expect from "expect";
import { describe, it } from "mocha";
import { EventSource, ExtendedGroupEvent } from "../../../projects/ngx-ramblers/src/app/models/group-event.model";
import { EventType } from "../../../projects/ngx-ramblers/src/app/models/walk.model";
import { RamblersEventType, WalkStatus } from "../../../projects/ngx-ramblers/src/app/models/ramblers-walks-manager.model";
import {
  eventHasNonIndexableStatus,
  eventHasNonIndexableTitleOrSlug,
  eventIsPublic,
  eventIsPubliclyIndexable,
  eventShouldNoindex
} from "./public-event-indexability";

function event(partial: { title?: string; status?: string; url?: string }): ExtendedGroupEvent {
  return {
    groupEvent: {
      title: partial.title ?? "Coastal walk from Deal",
      status: partial.status as WalkStatus,
      url: partial.url ?? "https://www.example.co.uk/walks/coastal-walk-from-deal"
    }
  } as ExtendedGroupEvent;
}

describe("public-event-indexability", () => {
  it("treats cancelled and deleted statuses as non-indexable", () => {
    expect(eventHasNonIndexableStatus(WalkStatus.CANCELLED)).toBe(true);
    expect(eventHasNonIndexableStatus("deleted")).toBe(true);
    expect(eventHasNonIndexableStatus(WalkStatus.CONFIRMED)).toBe(false);
  });

  it("detects cancelled and fully-booked wording in titles and slugs", () => {
    expect(eventHasNonIndexableTitleOrSlug("Walk cancelled due to weather", "")).toBe(true);
    expect(eventHasNonIndexableTitleOrSlug("", "walk-fully-booked-margate")).toBe(true);
    expect(eventHasNonIndexableTitleOrSlug("Christmas party fully booked", "")).toBe(true);
    expect(eventHasNonIndexableTitleOrSlug("We regret this walk cannot go ahead", "")).toBe(true);
    expect(eventHasNonIndexableTitleOrSlug("Lunch booked at the Spitfire pub", "lunch-booked-at-spitfire")).toBe(false);
  });

  function localEvent(itemType: RamblersEventType, ...eventTypes: EventType[]): ExtendedGroupEvent {
    const created = event({status: WalkStatus.DRAFT, url: "coastal-walk-from-deal"});
    return {
      ...created,
      source: EventSource.LOCAL,
      groupEvent: {...created.groupEvent, item_type: itemType},
      events: eventTypes.map((eventType, index) => ({eventType, date: index + 1}))
    } as ExtendedGroupEvent;
  }

  it("includes social events and approved walks made on the site, even though they are stored as draft", () => {
    expect(eventIsPubliclyIndexable(localEvent(RamblersEventType.GROUP_EVENT))).toBe(true);
    expect(eventIsPubliclyIndexable(localEvent(RamblersEventType.GROUP_WALK, EventType.APPROVED, EventType.WALK_DETAILS_UPDATED))).toBe(true);
  });

  it("keeps deleted walks, and walks nobody has approved, out of sight", () => {
    expect(eventIsPublic(localEvent(RamblersEventType.GROUP_WALK, EventType.APPROVED, EventType.DELETED))).toBe(false);
    expect(eventIsPublic(localEvent(RamblersEventType.GROUP_WALK, EventType.AWAITING_LEADER))).toBe(false);
    expect(eventIsPublic(localEvent(RamblersEventType.GROUP_WALK, EventType.APPROVED, EventType.AWAITING_APPROVAL))).toBe(false);
    expect(eventIsPublic(localEvent(RamblersEventType.GROUP_WALK))).toBe(false);
    expect(eventIsPublic(null)).toBe(false);
  });

  it("leaves Walks Manager drafts out of the public sitemap", () => {
    expect(eventIsPubliclyIndexable({...localEvent(RamblersEventType.GROUP_WALK), source: EventSource.WALKS_MANAGER} as ExtendedGroupEvent)).toBe(false);
  });

  it("allows confirmed walks with ordinary titles into the public sitemap", () => {
    expect(eventIsPubliclyIndexable(event({status: WalkStatus.CONFIRMED}))).toBe(true);
  });

  it("excludes cancelled status and cancelled wording from the public sitemap", () => {
    expect(eventIsPubliclyIndexable(event({status: WalkStatus.CANCELLED}))).toBe(false);
    expect(eventIsPubliclyIndexable(event({
      status: WalkStatus.CONFIRMED,
      title: "Walk cancelled due to coronavirus",
      url: "https://example.org/walks/walk-cancelled-due-to-coronavirus"
    }))).toBe(false);
  });

  it("asks crawlers not to index cancelled events", () => {
    expect(eventShouldNoindex(event({status: WalkStatus.CANCELLED}))).toBe(true);
    expect(eventShouldNoindex(event({
      status: WalkStatus.CONFIRMED,
      title: "Cancelled ABBA night",
      url: "https://example.org/walks/cancelled-abba-night"
    }))).toBe(true);
    expect(eventShouldNoindex(event({
      status: WalkStatus.CONFIRMED,
      title: "Christmas party fully booked",
      url: "https://example.org/walks/christmas-party-fully-booked"
    }))).toBe(false);
  });
});
