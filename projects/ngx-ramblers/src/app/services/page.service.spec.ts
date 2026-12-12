import {PageContent, PageContentType} from "../models/content-text.model";
import {eventAreasFrom} from "../functions/walks/event-areas";
import {WalksAdminSegment} from "../models/walks-route-paths.model";
import {Organisation} from "../models/system.model";
import {RamblersEventType} from "../models/ramblers-walks-manager.model";
import { provideHttpClientTesting } from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { RouterTestingModule } from "@angular/router/testing";
import { LoggerTestingModule } from "ngx-logger/testing";
import { FullNameWithAliasPipe } from "../pipes/full-name-with-alias.pipe";
import { FullNamePipe } from "../pipes/full-name.pipe";
import { MemberIdToFullNamePipe } from "../pipes/member-id-to-full-name.pipe";
import { PageService } from "./page.service";
import { provideHttpClient, withInterceptorsFromDi } from "@angular/common/http";

describe("PageService", () => {
  let service: PageService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [LoggerTestingModule, RouterTestingModule],
      providers: [
        MemberIdToFullNamePipe,
        FullNamePipe,
        FullNameWithAliasPipe,
        provideHttpClient(withInterceptorsFromDi()),
        provideHttpClientTesting()
      ]
    });
    service = TestBed.inject(PageService);
  });

  describe("walks and social event addresses", () => {
    function siteWith(pages: {href: string; title: string}[], contents: {path: string; eventType: RamblersEventType}[]): Organisation {
      const group = {pages} as Organisation;
      const pageContents = contents.map(item => ({path: item.path, rows: [{type: PageContentType.EVENTS, events: {eventTypes: [item.eventType]}}]})) as PageContent[];
      return {...group, eventAreas: eventAreasFrom(group, pageContents)};
    }

    it("links each event beneath the navbar page that has its events row", () => {
      service.group = siteWith([{href: "our-programme", title: "Programme"}, {href: "gatherings", title: "Gatherings"}], [
        {path: "our-programme", eventType: RamblersEventType.GROUP_WALK},
        {path: "gatherings", eventType: RamblersEventType.GROUP_EVENT}
      ]);
      expect(service.eventPageLink({id: "1", slug: "hillside-park", ramblersEventType: RamblersEventType.GROUP_WALK})).toMatch(/\/our-programme\/hillside-park$/);
      expect(service.eventPageLink({id: "2", slug: "quiz-night", ramblersEventType: RamblersEventType.GROUP_EVENT})).toMatch(/\/gatherings\/quiz-night$/);
    });

    it("uses the navbar page when the programme is on a page beneath it", () => {
      service.group = siteWith([{href: "go-walking", title: "Go Walking"}], [{path: "go-walking/programme", eventType: RamblersEventType.GROUP_WALK}]);
      expect(service.walksLinkArea()).toBe("go-walking");
      expect(service.walksProgrammePath()).toBe("go-walking/programme");
      expect(service.walksArea("admin")).toBe("go-walking");
      expect(service.walksAdminLink(WalksAdminSegment.CONFIG)).toBe("/go-walking/admin/config");
    });

    it("offers no walks address when no page lists walks", () => {
      service.group = siteWith([{href: "about-us", title: "About Us"}], []);
      expect(service.walksProgrammePath()).toBe("");
      expect(service.walksAdminLink()).toBeNull();
      expect(service.eventPageLink({id: "1", slug: "hillside-park", ramblersEventType: RamblersEventType.GROUP_WALK})).toBeNull();
    });
  });

  describe("titleFromPath", () => {
    it("should convert a simple path to a title", () => {
      expect(service.titleFromPath("council")).toBe("Council");
    });

    it("should convert a multi-segment path to a slash-separated title", () => {
      expect(service.titleFromPath("council/meetings")).toBe("Council / Meetings");
    });

    it("should convert a date-based path to a readable title", () => {
      expect(service.titleFromPath("council/meetings/2023-03-09")).toBe("Council / Meetings / 2023 03 09");
    });

    it("should handle a deeply nested path", () => {
      expect(service.titleFromPath("admin/settings/system-settings")).toBe("Admin / Settings / System Settings");
    });

    it("should handle an empty string", () => {
      expect(service.titleFromPath("")).toBe("");
    });

    it("should handle null", () => {
      expect(service.titleFromPath(null)).toBe("");
    });

    it("should handle undefined", () => {
      expect(service.titleFromPath(undefined)).toBe("");
    });

    it("should handle a path with leading slash", () => {
      expect(service.titleFromPath("/council/meetings")).toBe("Council / Meetings");
    });

    it("should handle kebab-case segments", () => {
      expect(service.titleFromPath("social-events/upcoming")).toBe("Social Events / Upcoming");
    });
  });

  describe("subtitleFrom", () => {
    it("should convert a kebab-case segment to a title", () => {
      expect(service.subtitleFrom("social-events")).toBe("Social Events");
    });

    it("should convert a simple segment to a title", () => {
      expect(service.subtitleFrom("walks")).toBe("Walks");
    });
  });
});
