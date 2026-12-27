import { ExtendedGroupEvent, InputSource } from "../../models/group-event.model";
import { WalkEvent } from "../../models/walk-event.model";
import { eventHasWalkWorkflow } from "../../models/walk-programme.model";
import { EventType } from "../../models/walk.model";
import { sortBy } from "../arrays";
import { toWalkEventType } from "./walk-event-types";

export function walkEventsLatestFirst(walk: ExtendedGroupEvent): WalkEvent[] {
  return [...(walk?.events || [])].sort(sortBy("-date"));
}

export function latestWalkEventWithStatusChange(walk: ExtendedGroupEvent): WalkEvent {
  return walkEventsLatestFirst(walk).find(event => toWalkEventType(event.eventType)?.statusChange);
}

export function defaultWalkStatus(walk: ExtendedGroupEvent): EventType {
  const importedWalk = [InputSource.WALKS_MANAGER_CACHE, InputSource.FILE_IMPORT].includes(walk?.fields?.inputSource);
  return !eventHasWalkWorkflow(walk?.groupEvent?.item_type) || importedWalk ? EventType.APPROVED : EventType.AWAITING_WALK_DETAILS;
}

export function walkStatusFor(walk: ExtendedGroupEvent): EventType {
  return latestWalkEventWithStatusChange(walk)?.eventType || defaultWalkStatus(walk);
}
