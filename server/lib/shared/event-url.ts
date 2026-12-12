import { ExtendedGroupEvent } from "../../../projects/ngx-ramblers/src/app/models/group-event.model";
import { Organisation } from "../../../projects/ngx-ramblers/src/app/models/system.model";
import { stripTrailingSlash } from "../../../projects/ngx-ramblers/src/app/functions/strings";
import { eventAreaFor } from "../../../projects/ngx-ramblers/src/app/functions/walks/event-areas";

function slugFromUrl(url: string): string {
  return stripTrailingSlash((url || "").split("?")[0].split("#")[0]).split("/").filter(Boolean).pop() || "";
}

export function eventSlugFrom(event: ExtendedGroupEvent): string {
  return slugFromUrl(event?.groupEvent?.url) || event?.id || "";
}

export function eventBasePathFor(event: ExtendedGroupEvent, group: Organisation): string | null {
  return eventAreaFor(group, event?.groupEvent?.item_type)?.area || null;
}

export function eventPathForSlug(event: ExtendedGroupEvent, group: Organisation, slug: string): string | null {
  const basePath = eventBasePathFor(event, group);
  return basePath && slug ? `/${basePath}/${slug}` : null;
}

export function eventPathFor(event: ExtendedGroupEvent, group: Organisation): string | null {
  return eventPathForSlug(event, group, eventSlugFrom(event));
}

export function eventUrlFor(event: ExtendedGroupEvent, group: Organisation, baseUrl: string): string | null {
  const path = eventPathFor(event, group);
  const trimmedBase = stripTrailingSlash(baseUrl);
  return path && trimmedBase ? `${trimmedBase}${path}` : null;
}
