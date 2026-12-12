import debug from "debug";
import { PageContent, PageContentType } from "../../../projects/ngx-ramblers/src/app/models/content-text.model";
import { SystemConfig } from "../../../projects/ngx-ramblers/src/app/models/system.model";
import { eventAreasFrom, isFragmentPage } from "../../../projects/ngx-ramblers/src/app/functions/walks/event-areas";
import { pageContent } from "../mongo/models/page-content";
import { dateTimeNowAsValue } from "../shared/dates";
import { envConfig } from "../env-config/env-config";

const errorDebugLog = debug("ERROR:" + envConfig.logNamespace("event-areas"));
errorDebugLog.enabled = true;
const CACHE_MILLISECONDS = 30000;
const cache: {pages: Promise<PageContent[]> | null; expires: number} = {pages: null, expires: 0};

const ROW_LEVELS = ["rows", "rows.columns.rows", "rows.columns.rows.columns.rows"];
const EVENT_PAGES_CRITERIA = {$or: ROW_LEVELS.map(rows => ({[`${rows}.type`]: PageContentType.EVENTS}))};

type PageFinder = (criteria: object) => Promise<PageContent[]>;

function withPageId(page: any): PageContent {
  return {...page, id: String(page._id)};
}

async function withPagesShowing(pages: PageContent[], newPages: PageContent[], findPages: PageFinder): Promise<PageContent[]> {
  const fragmentIds = newPages.filter(isFragmentPage).map(page => page.id);
  if (fragmentIds.length === 0) {
    return pages;
  } else {
    const showing = (await findPages({$or: ROW_LEVELS.map(rows => ({[`${rows}.fragment.pageContentId`]: {$in: fragmentIds}}))})).map(withPageId);
    const unseen = showing.filter(page => !pages.some(known => known.id === page.id));
    return withPagesShowing([...pages, ...unseen], unseen, findPages);
  }
}

export async function eventPagesFrom(findPages: PageFinder): Promise<PageContent[]> {
  const pages = (await findPages(EVENT_PAGES_CRITERIA)).map(withPageId);
  return withPagesShowing(pages, pages, findPages);
}

function queryEventPages(): Promise<PageContent[]> {
  return eventPagesFrom(criteria => pageContent.find(criteria).lean<PageContent[]>().exec());
}

function eventPages(): Promise<PageContent[]> {
  if (!cache.pages || dateTimeNowAsValue() > cache.expires) {
    cache.expires = dateTimeNowAsValue() + CACHE_MILLISECONDS;
    cache.pages = queryEventPages().catch(error => {
      cache.pages = null;
      throw error;
    });
  }
  return cache.pages;
}

export async function withEventAreas(config: SystemConfig): Promise<SystemConfig> {
  if (config?.group) {
    try {
      return {...config, group: {...config.group, eventAreas: eventAreasFrom(config.group, await eventPages())}};
    } catch (error) {
      errorDebugLog("withEventAreas: could not read event pages:", error);
      return config;
    }
  } else {
    return config;
  }
}

export function withoutEventAreas(config: SystemConfig): SystemConfig {
  if (config?.group?.eventAreas) {
    const {eventAreas, ...group} = config.group;
    return {...config, group};
  } else {
    return config;
  }
}
