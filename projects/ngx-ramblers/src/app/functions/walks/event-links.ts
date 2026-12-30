import { ExtendedFields } from "../../models/group-event.model";
import { LinkSource, LinkWithSource } from "../../models/walk.model";

export function linkWithSourceFrom(fields: ExtendedFields, linkSource: LinkSource): LinkWithSource {
  return fields?.links?.find(item => item.source === linkSource);
}

export function linksWithout(links: LinkWithSource[], linkSource: LinkSource): LinkWithSource[] {
  return (links || []).filter(item => item.source !== linkSource);
}

export function linksWith(links: LinkWithSource[], linkWithSource: LinkWithSource): LinkWithSource[] {
  const existing = links || [];
  return existing.some(item => item.source === linkWithSource.source)
    ? existing.map(item => item.source === linkWithSource.source ? linkWithSource : item)
    : [...existing, linkWithSource];
}
