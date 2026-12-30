import { TestBed } from "@angular/core/testing";
import { beforeEach, describe, expect, it } from "vitest";
import { LoggerTestingModule } from "ngx-logger/testing";
import { ExtendedGroupEventQueryService } from "./extended-group-event-query.service";
import { GroupEventService } from "./group-event.service";
import { provideHttpClientTesting } from "@angular/common/http/testing";
import { provideHttpClient } from "@angular/common/http";
import { provideRouter } from "@angular/router";

describe("ExtendedGroupEventQueryService", () => {
  beforeEach(() => TestBed.configureTestingModule({
    imports: [LoggerTestingModule],
    providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]), {provide: GroupEventService, useValue: {}}]
  }));

  function matches(identifier: string, url: string): boolean {
    const criteria = TestBed.inject(ExtendedGroupEventQueryService).eventIdCriteriaFor(identifier) as any;
    const segmentPattern = criteria.$or[0].$expr.$regexMatch.regex;
    const urlPattern = criteria.$or[1]["groupEvent.url"].$regex;
    return new RegExp(segmentPattern, "i").test(url.split("/").pop()) || new RegExp(urlPattern, "i").test(url);
  }

  it("finds an event by its whole address", () => {
    expect(matches("example-woodland-walk-2026", "https://example.com/group-walks/example-woodland-walk-2026")).toBe(true);
    expect(matches("example-woodland-walk-2026", "example-woodland-walk-2026")).toBe(true);
    expect(matches("example-woodland-walk-2026", "https://example.com/group-walks/example-woodland-walk-2026/")).toBe(true);
  });

  it("also looks for an event that used to have the address", () => {
    const criteria = TestBed.inject(ExtendedGroupEventQueryService).eventIdCriteriaFor("example-woodland-walk") as any;
    expect(criteria.$or).toContainEqual({"fields.previousSlugs": "example-woodland-walk"});
  });

  it("does not open an event when only part of its address matches", () => {
    expect(matches("2026", "https://example.com/group-walks/example-woodland-walk-2026")).toBe(false);
    expect(matches("2026", "https://example.com/group-walks/example-2026-woodland-walk")).toBe(false);
    expect(matches("walk", "https://example.com/group-walks/example-woodland-walk")).toBe(false);
  });
});
