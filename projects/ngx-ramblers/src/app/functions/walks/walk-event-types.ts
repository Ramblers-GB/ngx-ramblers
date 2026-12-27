import { values } from "es-toolkit/compat";
import { WalkEventType } from "../../models/walk-event-type.model";
import { EventType } from "../../models/walk.model";

export const WALK_EVENT_TYPE_MAPPINGS = {
  awaitingLeader: {
    eventType: EventType.AWAITING_LEADER,
    statusChange: true,
    description: "Awaiting walk leader"
  } as WalkEventType,
  awaitingWalkDetails: {
    eventType: EventType.AWAITING_WALK_DETAILS,
    mustHaveLeader: true,
    statusChange: true,
    description: "Awaiting walk details from leader",
    notifyLeader: true,
    notifyCoordinator: true
  } as WalkEventType
  , walkDetailsRequested: {
    eventType: EventType.WALK_DETAILS_REQUESTED,
    mustHaveLeader: true,
    description: "Walk details requested from leader",
    notifyLeader: true,
    notifyCoordinator: true
  } as WalkEventType,
  walkDetailsUpdated: {
    eventType: EventType.WALK_DETAILS_UPDATED,
    description: "Walk details updated",
    notifyLeader: true,
    notifyCoordinator: true
  } as WalkEventType,
  walkDetailsCopied: {
    eventType: EventType.WALK_DETAILS_COPIED,
    description: "Walk details copied"
  },
  awaitingApproval: {
    eventType: EventType.AWAITING_APPROVAL,
    mustHaveLeader: true,
    mustPassValidation: true,
    statusChange: true,
    readyToBe: "approved",
    description: "Awaiting confirmation of walk details",
    notifyLeader: true,
    notifyCoordinator: true
  } as WalkEventType,
  approved: {
    eventType: EventType.APPROVED,
    mustHaveLeader: true,
    mustPassValidation: true,
    showDetails: true,
    statusChange: true,
    readyToBe: "published",
    description: "Approved",
    notifyLeader: true,
    notifyCoordinator: true
  } as WalkEventType,
  publishedToRamblers: {
    eventType: EventType.PUBLISHED_TO_RAMBLERS,
    description: "Published to Ramblers"
  } as WalkEventType,
  deleted: {
    eventType: EventType.DELETED,
    statusChange: true,
    description: "Deleted",
    notifyLeader: true,
    notifyCoordinator: true
  } as WalkEventType,
  locationGeocoded: {
    eventType: EventType.LOCATION_GEOCODED,
    description: "Location geocoded"
  } as WalkEventType,
  finishTimeFixed: {
    eventType: EventType.FINISH_TIME_FIXED,
    description: "Finish time fixed"
  } as WalkEventType
};

export const WALK_EVENT_TYPES: WalkEventType[] = values(WALK_EVENT_TYPE_MAPPINGS);

export function toWalkEventType(eventType: EventType | string): WalkEventType {
  const walkEventType = WALK_EVENT_TYPES.find(item => item.eventType === eventType || item.description === eventType);
  if (eventType && !walkEventType) {
    throw new Error("WalkEventType could not be resolved from eventType " + eventType + ". Must be one of: " + WALK_EVENT_TYPES.map(item => item.eventType).join(", "));
  } else {
    return walkEventType;
  }
}
