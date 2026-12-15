import { ExtendedGroupEvent } from "../../models/group-event.model";
import { PageContent, PageContentRow, PageContentType } from "../../models/content-text.model";
import { SystemConfig } from "../../models/system.model";
import { RamblersEventType } from "../../models/ramblers-walks-manager.model";
import { Link } from "../../models/page.model";
import { rowsWithin } from "../map-location-markers";
import { fieldStartsWithPath } from "../mongo";

export function walkAlbumEventIds(walk: ExtendedGroupEvent): string[] {
  return [walk?.id, walk?.groupEvent?.id, walk?.ramblersId, walk?.fields?.migratedFromId]
    .filter(Boolean)
    .map(id => String(id))
    .filter((id, index, all) => all.indexOf(id) === index);
}

export function normalisedAlbumBasePaths(paths: string[]): string[] {
  return (paths || [])
    .map(path => (path || "").trim().replace(/^\/+|\/+$/g, ""))
    .filter((path, index, all) => !!path && all.indexOf(path) === index);
}

export function albumRowReferencesEvent(row: PageContentRow, eventIds: string[]): boolean {
  const eventId = row?.carousel?.eventId;
  return eventId != null && eventIds.includes(String(eventId));
}

export function albumRowMatchesEventDate(row: PageContentRow, eventDateMs: number | null): boolean {
  if (eventDateMs == null || row?.carousel?.eventDate == null) {
    return false;
  } else {
    return Number(row.carousel.eventDate) === eventDateMs;
  }
}

export function preferredWalkAlbumPage(pages: PageContent[], eventIds: string[], eventDateMs: number | null): PageContent | null {
  const withPath = (pages || []).filter(page => !!page?.path);
  if (withPath.length === 0) {
    return null;
  } else {
    const scored = withPath.map(page => {
      const path = page.path || "";
      const segments = path.split("/").filter(Boolean).length;
      const matchingRows = (page.rows || []).filter(row =>
        albumRowReferencesEvent(row, eventIds) || albumRowMatchesEventDate(row, eventDateMs));
      const albumRows = matchingRows.filter(row => row?.type === PageContentType.ALBUM || !!row?.carousel?.name);
      const carouselNameLooksLikeAlbum = albumRows.some(row => (row?.carousel?.name || "").includes("/"));
      const eventIdMatch = matchingRows.some(row => albumRowReferencesEvent(row, eventIds));
      return {
        page,
        score: (eventIdMatch ? 200 : 0)
          + (albumRows.length > 0 ? 80 : 0)
          + (carouselNameLooksLikeAlbum ? 50 : 0)
          + segments
          + matchingRows.length
      };
    }).filter(candidate => candidate.score >= 80);
    return scored.reduce((best, candidate) => {
      if (!best || candidate.score > best.score) {
        return candidate;
      } else {
        return best;
      }
    }, null as { page: PageContent; score: number } | null)?.page || null;
  }
}

function withoutSurroundingSlashes(path: string): string {
  return (path || "").trim().replace(/^\/+|\/+$/g, "");
}

function siteRelativeHref(href: string): boolean {
  const trimmed = (href || "").trim();
  return !!trimmed && !trimmed.startsWith("//") && !/^[a-z][a-z0-9+.-]*:/i.test(trimmed);
}

export const PHOTO_ALBUM_EVENT_TYPES: RamblersEventType[] = [RamblersEventType.GROUP_WALK, RamblersEventType.GROUP_EVENT];

export function navbarPagePaths(pages: Link[]): string[] {
  return (pages || [])
    .map(page => page?.href)
    .filter(siteRelativeHref)
    .map(withoutSurroundingSlashes)
    .filter((path, index, all) => !!path && all.indexOf(path) === index);
}

export function navbarPageContentCriteria(pages: Link[]): Record<string, unknown> | null {
  const paths = navbarPagePaths(pages);
  const listsEvents = {$or: [{"rows.type": PageContentType.EVENTS}, {"rows.columns.rows.type": PageContentType.EVENTS}]};
  return paths.length ? {$or: [{path: {$in: paths}}, ...paths.map(path => ({$and: [{path: fieldStartsWithPath(path)}, listsEvents]}))]} : null;
}

export function navbarEventPage(pages: Link[], pageContents: PageContent[], eventType: RamblersEventType): Link | null {
  return (pages || []).find(page => (pageContents || []).some(content => content?.path === withoutSurroundingSlashes(page?.href)
    && rowsWithin(content.rows).some(row => row.type === PageContentType.EVENTS && row.events?.eventTypes?.includes(eventType)))) || null;
}

function listsEventType(content: PageContent, eventType: RamblersEventType): boolean {
  return rowsWithin(content?.rows).some(row => row.type === PageContentType.EVENTS && row.events?.eventTypes?.includes(eventType));
}

export function eventListingPagePath(pages: Link[], pageContents: PageContent[], eventType: RamblersEventType): string | null {
  const navbarPaths = navbarPagePaths(pages);
  const candidates = (pageContents || [])
    .map(content => ({content, path: withoutSurroundingSlashes(content?.path)}))
    .filter(candidate => listsEventType(candidate.content, eventType))
    .map(candidate => ({...candidate, navbarIndex: navbarPaths.findIndex(navbarPath => candidate.path === navbarPath || candidate.path.startsWith(`${navbarPath}/`))}))
    .filter(candidate => candidate.navbarIndex >= 0);
  const best = candidates.reduce((chosen, candidate) => {
    const depth = candidate.path.split("/").length;
    const chosenDepth = chosen ? chosen.path.split("/").length : Number.MAX_SAFE_INTEGER;
    const sameRank = depth === chosenDepth && candidate.navbarIndex === chosen?.navbarIndex;
    if (!chosen || depth < chosenDepth || (depth === chosenDepth && candidate.navbarIndex < chosen.navbarIndex) || (sameRank && candidate.path.localeCompare(chosen.path) < 0)) {
      return candidate;
    } else {
      return chosen;
    }
  }, null as {path: string; navbarIndex: number} | null);
  return best?.path || null;
}

function discoveredListingPath(config: SystemConfig, eventType: RamblersEventType): string | null {
  const eventArea = eventType === RamblersEventType.GROUP_EVENT ? config?.group?.eventAreas?.socialEvents : config?.group?.eventAreas?.walks;
  const area = withoutSurroundingSlashes(eventArea?.area);
  return area ? (eventArea.programmePaths ?? []).map(withoutSurroundingSlashes).find(path => path === area || path.startsWith(`${area}/`)) ?? null : null;
}

export function defaultPhotoAlbumBasePath(config: SystemConfig, pageContents: PageContent[], eventType: RamblersEventType): string | null {
  const area = discoveredListingPath(config, eventType) || eventListingPagePath(config?.group?.pages, pageContents, eventType);
  return area ? `${area}/photos` : null;
}

export function photoAlbumLookupPrefixes(config: SystemConfig, pageContents: PageContent[], eventType: RamblersEventType = RamblersEventType.GROUP_WALK): string[] {
  const group = config?.group;
  const socialEvent = eventType === RamblersEventType.GROUP_EVENT;
  const primary = socialEvent ? group?.socialPhotoAlbumBasePath : group?.walkPhotoAlbumBasePath;
  const extras = socialEvent ? group?.socialPhotoAlbumExtraBasePaths : group?.walkPhotoAlbumExtraBasePaths;
  const configured = normalisedAlbumBasePaths([primary, ...(extras || [])]);
  if (configured.length > 0) {
    return configured;
  } else {
    return [defaultPhotoAlbumBasePath(config, pageContents, eventType)].filter(Boolean);
  }
}

export function isEventPhotoAlbumName(config: SystemConfig, pageContents: PageContent[], albumName: string): boolean {
  const name = withoutSurroundingSlashes(albumName);
  const prefixes = PHOTO_ALBUM_EVENT_TYPES.flatMap(eventType => photoAlbumLookupPrefixes(config, pageContents, eventType));
  return prefixes.some(prefix => name.startsWith(`${prefix}/`));
}
