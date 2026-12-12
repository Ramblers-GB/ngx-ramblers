import { EventArea, EventAreas, Organisation } from "../../models/system.model";
import { PageContent, PageContentRow, PageContentType } from "../../models/content-text.model";
import { RamblersEventType } from "../../models/ramblers-walks-manager.model";
import { Link } from "../../models/page.model";
import { SystemMergeField, SystemMergeFields } from "../../models/mail.model";
import { rowsWithin } from "../map-location-markers";
import { navbarEventPage, navbarPagePaths } from "./walk-album-lookup";

const FRAGMENTS_PREFIX = "fragments/";
const WALK_EVENT_TYPES: RamblersEventType[] = [RamblersEventType.GROUP_WALK, RamblersEventType.WELLBEING_WALK];
const SOCIAL_EVENT_TYPES: RamblersEventType[] = [RamblersEventType.GROUP_EVENT];

function cleanPath(path: string): string {
  return (path || "").trim().replace(/^\/+|\/+$/g, "");
}

function beneath(path: string, parent: string): boolean {
  return path.startsWith(`${parent}/`);
}

export function isFragmentPage(page: PageContent): boolean {
  return cleanPath(page?.path).startsWith(FRAGMENTS_PREFIX);
}

function rowsWithFragments(rows: PageContentRow[], pageContents: PageContent[], visitedIds: string[]): PageContentRow[] {
  return rowsWithin(rows).flatMap(row => {
    const fragmentId = row.type === PageContentType.SHARED_FRAGMENT ? row.fragment?.pageContentId : null;
    const fragment = fragmentId && !visitedIds.includes(fragmentId) ? pageContents.find(page => page.id === fragmentId) : null;
    return fragment ? [row, ...rowsWithFragments(fragment.rows, pageContents, [...visitedIds, fragmentId])] : [row];
  });
}

function withFragmentRows(pageContents: PageContent[]): PageContent[] {
  return (pageContents || []).map(page => ({...page, rows: rowsWithFragments(page.rows, pageContents, [])}));
}

function programmePathsFor(pageContents: PageContent[], eventType: RamblersEventType): string[] {
  return (pageContents || [])
    .filter(page => rowsWithin(page?.rows).some(row => row.type === PageContentType.EVENTS && row.events?.eventTypes?.includes(eventType)))
    .map(page => cleanPath(page.path))
    .filter((path, index, all) => !!path && !path.includes("#") && !isFragmentPage({path} as PageContent) && all.indexOf(path) === index)
    .sort((left, right) => left.split("/").length - right.split("/").length || left.localeCompare(right));
}

function eventAreaFrom(navbarLinks: Link[], configuredPath: string, pageContents: PageContent[], eventTypes: RamblersEventType[]): EventArea | null {
  const navbarPaths = navbarPagePaths(navbarLinks);
  const programmes = eventTypes.map(eventType => {
    const paths = programmePathsFor(pageContents, eventType);
    const navbarPage = cleanPath(navbarEventPage(navbarLinks, pageContents, eventType)?.href);
    return {paths, navbarArea: navbarPage || navbarPaths.find(parent => paths.some(path => beneath(path, parent)))};
  });
  const programme = programmes.find(item => item.navbarArea) || programmes.find(item => item.paths.length > 0);
  const programmePaths = programme?.paths || [];
  const area = programme?.navbarArea || cleanPath(configuredPath) || programmePaths[0];
  const pathsBeneath = programmePaths.filter(path => beneath(path, area));
  return area ? {
    area,
    programmePath: !programmePaths.includes(area) && pathsBeneath.length === 1 ? pathsBeneath[0] : area,
    programmePaths
  } : null;
}

export function eventAreasFrom(group: Organisation, pageContents: PageContent[]): EventAreas {
  const pages = withFragmentRows(pageContents);
  return {
    walks: eventAreaFrom(group?.pages, group?.walksBasePath, pages, WALK_EVENT_TYPES),
    socialEvents: eventAreaFrom(group?.pages, group?.socialEventsBasePath, pages, SOCIAL_EVENT_TYPES)
  };
}

export function eventAreaFor(group: Organisation, eventType: RamblersEventType): EventArea | null {
  return (eventType === RamblersEventType.GROUP_EVENT ? group?.eventAreas?.socialEvents : null) || group?.eventAreas?.walks || null;
}

export function eventPageMergeFields(group: Organisation, siteUrl: string): Pick<SystemMergeFields, SystemMergeField.WALKS_URL | SystemMergeField.SOCIAL_EVENTS_URL> {
  const pageUrl = (eventType: RamblersEventType) => [siteUrl, eventAreaFor(group, eventType)?.programmePath].filter(Boolean).join("/");
  return {
    [SystemMergeField.WALKS_URL]: pageUrl(RamblersEventType.GROUP_WALK),
    [SystemMergeField.SOCIAL_EVENTS_URL]: pageUrl(RamblersEventType.GROUP_EVENT)
  };
}
