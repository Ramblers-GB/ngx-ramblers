import {GroupEventSummary, GroupEventTypes} from "../models/committee.model";
import {PageContentService} from "./page-content.service";
import {navbarPagePaths} from "../functions/walks/walk-album-lookup";
import {eventAreaFor} from "../functions/walks/event-areas";
import {PageContent} from "../models/content-text.model";
import {RamblersEventType} from "../models/ramblers-walks-manager.model";
import { inject, Injectable, Injector, signal } from "@angular/core";
import { Title } from "@angular/platform-browser";
import { last } from "es-toolkit/compat";
import { NgxLoggerLevel } from "ngx-logger";
import { Link } from "../models/page.model";
import { EventArea, Organisation } from "../models/system.model";
import { Logger, LoggerFactory } from "./logger-factory.service";
import { StringUtilsService } from "./string-utils.service";
import { SystemConfigService } from "./system/system-config.service";
import { UrlService } from "./url.service";
import { walksAdminPath, WalksAdminSegment } from "../models/walks-route-paths.model";
import { isEmpty } from "es-toolkit/compat";
import { first } from "es-toolkit/compat";
import { uniq } from "es-toolkit/compat";
@Injectable({
  providedIn: "root"
})

export class PageService {

  private injector = inject(Injector);
  private logger: Logger = inject(LoggerFactory).createLogger("PageService", NgxLoggerLevel.ERROR);
  private stringUtils = inject(StringUtilsService);
  private titleService = inject(Title);
  private systemConfigService = inject(SystemConfigService);
  private urlService = inject(UrlService);
  public group: Organisation;
  private previouslySetTitles: string[] = [];
  private contentHeading = signal<string | null>(null);

  constructor() {
    this.logger.info("subscribing to systemConfigService events");
    this.systemConfigService.events().subscribe(item => {
      this.group = item.group;
      this.setTitle(...this.previouslySetTitles);
    });
  }

  contentPageTitle(): string | null {
    return this.contentHeading();
  }

  setContentPageTitle(title: string | null): void {
    this.contentHeading.set(title);
  }

  areaTitle(): string {
    return this.stringUtils.asTitle(this.urlService.area() || "home");
  }

  eventArea(eventType: RamblersEventType): EventArea | null {
    return eventAreaFor(this.group, eventType);
  }

  walksArea(currentArea = this.urlService.area()): string {
    const eventArea = this.eventArea(RamblersEventType.GROUP_WALK);
    const onProgramme = eventArea?.programmePaths.some(path => first(path.split("/")) === currentArea);
    return !eventArea || onProgramme ? currentArea : first(eventArea.area.split("/"));
  }

  walksAdminLink(segment?: WalksAdminSegment): string | null {
    const eventArea = this.eventArea(RamblersEventType.GROUP_WALK);
    return eventArea ? "/" + walksAdminPath(first(eventArea.area.split("/")), segment) : null;
  }

  walksLinkArea(): string {
    return this.eventArea(RamblersEventType.GROUP_WALK)?.area || this.urlService.area();
  }

  walksProgrammePath(): string {
    return this.eventArea(RamblersEventType.GROUP_WALK)?.programmePath || "";
  }

  socialEventsArea(): string {
    return this.eventArea(RamblersEventType.GROUP_EVENT)?.area || this.urlService.area();
  }

  public currentAreaPage(): Link {
    return this.group?.pages?.find(page => page.href === this.urlService.area());
  }

  async navbarPageContents(pages: Link[]): Promise<PageContent[]> {
    const paths = navbarPagePaths(pages);
    return paths.length ? this.injector.get(PageContentService).all({criteria: {path: {$in: paths}}}) : [];
  }

  eventPageLink(event: Pick<GroupEventSummary, "slug" | "id" | "ramblersEventType">): string {
    const id = event.slug || event.id;
    const area = event.ramblersEventType === GroupEventTypes.COMMITTEE.eventType ? GroupEventTypes.COMMITTEE.area : this.eventArea(event.ramblersEventType as RamblersEventType)?.area;
    return id && area ? this.urlService.publicLinkUrl({area, id}) : null;
  }

  pageSubtitle(): string {
    if (this.urlService.pathContainsMongoId()) {
      return null;
    } else {
      const lastPathSegment = this.urlService.lastPathSegment();
      return this.subtitleFrom(lastPathSegment);
    }
  }

  public subtitleFrom(lastPathSegment: string) {
    return this.stringUtils.asPathSegmentTitle(lastPathSegment);
  }

  public titleFromPath(path: string): string {
    return (path || "").split("/").filter(segment => segment.length > 0).map(segment => this.stringUtils.asPathSegmentTitle(segment)).join(" / ");
  }

  contentDescription(anchor?: string): string {
    return this.stringUtils.replaceAll("/", " ", this.contentPath(anchor)).toString().toLowerCase();
  }

  contentPath(anchor?: string): string {
    const anchorSuffixWithSuffix = this.anchorWithSuffix(anchor);
    const path = this.pathSegments().join("/");
    const contentPath = `${path}${anchorSuffixWithSuffix}`;
    const normalisedContentPath = this.urlService.reformatLocalHref(contentPath);
    this.logger.info("contentPath:anchor:", anchor, "pathSegments:", this.pathSegments(), "path:", path, "contentPath:", contentPath, "normalisedContentPath:", normalisedContentPath);
    return normalisedContentPath;
  }

  public anchorWithSuffix(anchor: string) {
    return anchor ? "#" + anchor : "";
  }

  pathSegments(): string[] {
    return this.urlService.pathSegments();
  }

  public relativePages(includeLast?: boolean): Link[] {
    const pathSegments = this.urlService.pathSegments();
    return this.linksFromPathSegments(pathSegments, "View", includeLast);
  }

  public linksFromPathSegments(pathSegments: string[], replaceMongoIdWith?: string, includeLast?: boolean): Link[] {
    this.logger.debug("pathSegments:", pathSegments);
    const relativePages: Link[] = pathSegments
      ?.filter(item => includeLast || item !== last(pathSegments))
      ?.map((path, index) => ({
        title: this.urlService.isMongoId(path) ? replaceMongoIdWith : this.stringUtils.asTitle(path),
        href: this.pathSegmentsUpTo(pathSegments, index)
      }));
    this.logger.debug("linksFromPathSegments:", relativePages);
    return this.group?.pages ? [this.group.pages[0]].concat(relativePages) : relativePages;
  }

  private pathSegmentsUpTo(pathSegments: string[], upToIndex: number): string {
    return `${pathSegments.filter((item, index) => index <= upToIndex).join("/")}`;
  }

  nested() {
    return this.urlService.pathSegments().length > 1;
  }

  setTitle(...pageTitles: string[]) {
    if (this?.group?.longName) {
      this.previouslySetTitles = pageTitles;
      const areaTitle = this.areaTitle();
      const subTitle = this.pageSubtitle();
      const delimiter = ` — `;
      const rawData = pageTitles.length > 0 ? [this?.group?.shortName].concat(pageTitles) : [this?.group?.shortName, areaTitle, subTitle];
      const uniqueData = uniq(rawData.filter(item => item));
      const fullTitle = uniqueData.join(delimiter);
      this.logger.debug("group:", this?.group);
      this.logger.info("setTitle:areaTitle:", areaTitle, "subTitle:", subTitle, "pageTitles:", pageTitles, "rawData:", rawData, "uniqueData:", uniqueData, "fullTitle:", fullTitle);
      this.titleService.setTitle(fullTitle);
    } else {
      this.logger.info("setTitle:supplied pageTitles", pageTitles, "group longName not configured yet");
    }
  }

  areaExistsFor(url: string): boolean {
    this.logger.info("areaExistsFor:url", url, "pages:", this.group?.pages, "this.group", this.group);
    const area = this.urlService.pageUrl(first(this.urlService.pathSegmentsForUrl(url)));
    return !this.group || !!this.group?.pages?.find(page => {
      const pageUrl = this.urlService.pageUrl(page.href);
      this.logger.info("area:", area, "pageUrl:", pageUrl);
      return !isEmpty(page.href) && area === pageUrl;
    });
  }
}
