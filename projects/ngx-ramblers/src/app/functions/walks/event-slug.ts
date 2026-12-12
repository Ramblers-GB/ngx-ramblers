import { ExtendedGroupEvent } from "../../models/group-event.model";
import { toSlug } from "../strings";

export function eventSlug(event: ExtendedGroupEvent): string {
  const identifier = event?.groupEvent?.url || event?.groupEvent?.id || event?.id;
  return identifier?.split("/").filter(segment => segment).pop();
}

export function eventHasId(event: ExtendedGroupEvent, eventId: string): boolean {
  return !!eventId && [event?.id, event?.groupEvent?.id, event?.fields?.migratedFromId].includes(eventId);
}

export function eventMatchesIdentifier(event: ExtendedGroupEvent, identifier: string): boolean {
  const slug = toSlug(identifier);
  return eventHasId(event, identifier) || (!!slug && [eventSlug(event), event?.groupEvent?.title].some(value => toSlug(value) === slug));
}
