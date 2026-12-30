import { get, isArray, isNil, isObject, isString, keys, uniq } from "es-toolkit/compat";
import { ChangedItem } from "../../models/changed-item.model";
import { ExtendedGroupEvent } from "../../models/group-event.model";
import { AUDITED_FIELDS, WalkEvent } from "../../models/walk-event.model";
import { EventField, EventType, GroupEventField } from "../../models/walk.model";
import { asDateTime } from "../dates";
import { changedFieldValues } from "../field-change";
import { normalisedWalkLeaderName, walkLeaderNamesMatch } from "./joint-walk-leaders";
import { normaliseWalkEventSnapshot } from "./walk-event-snapshot";
import { walkEventsLatestFirst } from "./walk-status";

export { defaultWalkStatus, latestWalkEventWithStatusChange, walkEventsLatestFirst, walkStatusFor } from "./walk-status";

const ISO_DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})?$/;

export function latestWalkEventOfType(walk: ExtendedGroupEvent, eventType: EventType): WalkEvent | null {
  return walkEventsLatestFirst(walk).find(event => event.eventType === eventType) || null;
}

export function latestPublishedToRamblersData(walk: ExtendedGroupEvent): object | null {
  return normaliseWalkEventSnapshot(latestWalkEventOfType(walk, EventType.PUBLISHED_TO_RAMBLERS)?.data) || null;
}

export function hasHadImages(walk: ExtendedGroupEvent): boolean {
  return walkEventsLatestFirst(walk)
    .some(event => (get(event.data, GroupEventField.MEDIA) || []).length > 0);
}

export function walkLeaderContactNameFromData(data: object): string {
  return data ? normalisedWalkLeaderName(get(data, EventField.PUBLISHING_RAMBLERS_CONTACT_NAME) || get(data, GroupEventField.WALK_LEADER_NAME) || "") : "";
}

export function priorWalkLeaderContactName(walk: ExtendedGroupEvent, currentWalkLeaderName: string): string {
  const current = normalisedWalkLeaderName(currentWalkLeaderName || "");
  const fromPublished = walkLeaderContactNameFromData(latestPublishedToRamblersData(walk));
  const fromHistory = () => walkEventsLatestFirst(walk)
    .map(event => walkLeaderContactNameFromData(event?.data))
    .find(priorName => !!priorName && !walkLeaderNamesMatch(current, priorName));
  return fromPublished || fromHistory() || "";
}

function valueIsBlank(value: any): boolean {
  return isNil(value) || (isArray(value) && value.length === 0) || (isString(value) && value.trim().length === 0);
}

function valueIsMissing(value: any): boolean {
  return isNil(value) || (isArray(value) && value.length === 0);
}

export function walkValuesEqual(previousValue: any, currentValue: any): boolean {
  if (previousValue === currentValue) {
    return true;
  } else if ((valueIsMissing(previousValue) && valueIsBlank(currentValue)) || (valueIsMissing(currentValue) && valueIsBlank(previousValue))) {
    return true;
  } else if (isString(previousValue) && isString(currentValue)) {
    return ISO_DATE_TIME.test(previousValue) && ISO_DATE_TIME.test(currentValue)
      && asDateTime(previousValue).toMillis() === asDateTime(currentValue).toMillis();
  } else if (isArray(previousValue) && isArray(currentValue)) {
    return previousValue.length === currentValue.length && previousValue.every((item, index) => walkValuesEqual(item, currentValue[index]));
  } else if (isObject(previousValue) && isObject(currentValue)) {
    return uniq([...keys(currentValue), ...keys(previousValue)]).every(key => isNil(previousValue[key]) || isNil(currentValue[key])
      ? isNil(previousValue[key]) && isNil(currentValue[key])
      : walkValuesEqual(previousValue[key], currentValue[key]));
  } else {
    return false;
  }
}

export function changedWalkItems(currentData: object, previousData: object): ChangedItem[] {
  const candidates: ChangedItem[] = AUDITED_FIELDS.map(field => ({
    field,
    from: get(previousData, field.split(".")),
    to: get(currentData, field.split("."))
  }));
  return changedFieldValues(candidates, change => walkValuesEqual(change.from, change.to));
}
