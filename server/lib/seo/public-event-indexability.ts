import { ExtendedGroupEvent } from "../../../projects/ngx-ramblers/src/app/models/group-event.model";
import { WalkStatus } from "../../../projects/ngx-ramblers/src/app/models/ramblers-walks-manager.model";
import { EventType } from "../../../projects/ngx-ramblers/src/app/models/walk.model";
import { eventHasWalkWorkflow } from "../../../projects/ngx-ramblers/src/app/models/walk-programme.model";
import { walkStatusFor } from "../../../projects/ngx-ramblers/src/app/functions/walks/walk-status";
import { walkEventIsWalksManagerSourced } from "../../../projects/ngx-ramblers/src/app/functions/walks/walk-leader-fields";
import { lastItemFrom } from "../shared/string-utils";

const DELETED_STATUS = "deleted";
const NON_INDEXABLE_STATUSES = new Set<string>([
  WalkStatus.CANCELLED,
  DELETED_STATUS
]);
const PUBLISHED_WALK_STATUSES = new Set<string>([
  WalkStatus.CONFIRMED,
  WalkStatus.CANCELLED
]);

const NON_INDEXABLE_TITLE_OR_SLUG = /\bcancelled\b|fully[- ]?booked|fully[- ]?subscribed|we[- ]regret/i;

export function eventHasNonIndexableStatus(status: string): boolean {
  return NON_INDEXABLE_STATUSES.has((status || "").toLowerCase());
}

export function eventHasNonIndexableTitleOrSlug(title: string, slug: string): boolean {
  return NON_INDEXABLE_TITLE_OR_SLUG.test(`${title || ""} ${slug || ""}`);
}

export function eventIsPublic(event: ExtendedGroupEvent): boolean {
  const status = (event?.groupEvent?.status || "").toLowerCase();
  const workflowStatus = walkStatusFor(event);
  if (!event?.groupEvent || status === DELETED_STATUS || workflowStatus === EventType.DELETED) {
    return false;
  } else {
    return !eventHasWalkWorkflow(event.groupEvent.item_type)
      || walkEventIsWalksManagerSourced(event)
      || PUBLISHED_WALK_STATUSES.has(status)
      || workflowStatus === EventType.APPROVED;
  }
}

function draftInWalksManager(event: ExtendedGroupEvent): boolean {
  return walkEventIsWalksManagerSourced(event) && (event.groupEvent.status || "").toLowerCase() === WalkStatus.DRAFT;
}

export function eventIsPubliclyIndexable(event: ExtendedGroupEvent): boolean {
  const groupEvent = event?.groupEvent;
  if (!groupEvent?.title) {
    return false;
  } else {
    const status = groupEvent.status || "";
    const slug = lastItemFrom(groupEvent.url) || "";
    if (!eventIsPublic(event) || draftInWalksManager(event) || eventHasNonIndexableStatus(status)) {
      return false;
    } else if (eventHasNonIndexableTitleOrSlug(groupEvent.title, slug)) {
      return false;
    } else {
      return true;
    }
  }
}

export function eventShouldNoindex(event: ExtendedGroupEvent): boolean {
  const groupEvent = event?.groupEvent;
  if (!groupEvent) {
    return false;
  } else {
    const status = (groupEvent.status || "").toLowerCase();
    const slug = lastItemFrom(groupEvent.url) || "";
    if (status === WalkStatus.CANCELLED) {
      return true;
    } else if (eventHasNonIndexableTitleOrSlug(groupEvent.title || "", slug) && /\bcancelled\b|we[- ]regret/i.test(`${groupEvent.title || ""} ${slug}`)) {
      return true;
    } else {
      return false;
    }
  }
}
