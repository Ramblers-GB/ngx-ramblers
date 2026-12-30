import { ExtendedGroupEvent } from "../../models/group-event.model";
import { convertTitleToSlug, toSlug } from "../strings";
import { uniq } from "es-toolkit/compat";

export function eventSlug(event: ExtendedGroupEvent): string {
  const identifier = event?.groupEvent?.url || event?.groupEvent?.id || event?.id;
  return identifier?.split("/").filter(segment => segment).pop();
}

function comparableAddress(text: string | null | undefined): string {
  const words = (text || "").replace(/['’‘]/g, "").replace(/&/g, " and ");
  return (convertTitleToSlug(words) || "").split("-").filter(word => word !== "and").join("");
}

export function addressMatchesTitle(event: ExtendedGroupEvent): boolean {
  const title = comparableAddress(event?.groupEvent?.title);
  const address = event?.groupEvent?.url ? comparableAddress(eventSlug(event)) : "";
  return !title || !address || (address.startsWith(title) && /^\d*$/.test(address.slice(title.length)));
}

export function eventHasPreviousSlug(event: ExtendedGroupEvent, identifier: string): boolean {
  const slug = toSlug(identifier);
  return !!slug && toSlug(eventSlug(event)) !== slug && (event?.fields?.previousSlugs || []).includes(slug);
}

export function previousSlugsAfterChange(event: ExtendedGroupEvent, changedUrl: string | null): string[] {
  const replaced = event?.groupEvent?.url ? toSlug(eventSlug(event)) : null;
  const current = changedUrl ? toSlug(changedUrl.split("/").filter(segment => segment).pop()) : null;
  return uniq([...(event?.fields?.previousSlugs || []), replaced]).filter(slug => slug && slug !== current);
}

export function eventHasId(event: ExtendedGroupEvent, eventId: string): boolean {
  return !!eventId && [event?.id, event?.groupEvent?.id, event?.fields?.migratedFromId].includes(eventId);
}

export function eventMatchesIdentifier(event: ExtendedGroupEvent, identifier: string): boolean {
  const slug = toSlug(identifier);
  return eventHasId(event, identifier) || eventHasPreviousSlug(event, identifier) || (!!slug && [eventSlug(event), event?.groupEvent?.title].some(value => toSlug(value) === slug));
}
