import { convertToParamMap } from "@angular/router";
import { kebabCase } from "es-toolkit/compat";
import { describe, expect, it } from "vitest";
import { DateTime } from "luxon";
import { AdvancedSearchCriteria, LocationMethod } from "../../models/search.model";
import { FilterCriteria } from "../../models/api-request.model";
import { StoredValue } from "../../models/ui-actions.model";
import { WalkListView } from "../../models/walk.model";
import { StringUtilsService } from "../../services/string-utils.service";
import {
  advancedCriteriaQueryParams,
  advancedSearchCriteriaFromParams,
  eventListQueryParams,
  eventListQueryValue,
  searchTermFromQuery
} from "./advanced-search";

const stringUtils = {kebabCase: (...values: string[]) => kebabCase(values.join(" "))} as StringUtilsService;

function londonMillis(date: string, endOfDay = false): number {
  const day = DateTime.fromISO(date, {zone: "Europe/London"});
  return (endOfDay ? day.endOf("day") : day.startOf("day")).toMillis();
}

describe("advanced search query parameters", () => {
  const criteria: AdvancedSearchCriteria = {
    dateFrom: londonMillis("2026-03-01"),
    dateTo: londonMillis("2026-03-31", true),
    groupCodes: ["KE01", "KE02"],
    locationMethod: LocationMethod.ENTER_LOCATION,
    proximityLat: 51.2785,
    proximityLng: -1.0834,
    proximityRadiusMiles: 10,
    daysOfWeek: ["Saturday", "Sunday"],
    difficulty: ["Easy access", "Moderate"],
    distanceMin: 2.5,
    distanceMax: 8,
    facilities: ["Refreshments available (Pub/cafe)"],
    walkTypes: ["Circular"],
    freeOnly: true,
    cancelled: true
  };

  it("writes every value as kebab-case", () => {
    const params = advancedCriteriaQueryParams(criteria, stringUtils);
    expect(params[StoredValue.DATE_FROM]).toBe("2026-03-01");
    expect(params[StoredValue.DATE_TO]).toBe("2026-03-31");
    expect(params[StoredValue.GROUP_CODES]).toBe("ke01--ke02");
    expect(params[StoredValue.LOCATION_METHOD]).toBe("enter-location");
    expect(params[StoredValue.PROXIMITY_LNG]).toBe("-1.0834");
    expect(params[StoredValue.DAYS_OF_WEEK]).toBe("saturday--sunday");
    expect(params[StoredValue.DIFFICULTY]).toBe("easy-access--moderate");
    expect(params[StoredValue.FACILITIES]).toBe("refreshments-available-pub-cafe");
    expect(params[StoredValue.WALK_TYPES]).toBe("circular");
    expect(params[StoredValue.FREE_ONLY]).toBe("true");
    expect(params[StoredValue.NO_LOCATION]).toBeNull();
  });

  it("reads the written values back to the exact criteria", () => {
    const params = advancedCriteriaQueryParams(criteria, stringUtils);
    expect(advancedSearchCriteriaFromParams(convertToParamMap(params), stringUtils)).toEqual(criteria);
  });

  it("still reads old comma-separated links", () => {
    const params = convertToParamMap({
      [StoredValue.GROUP_CODES]: "KE01,KE02",
      [StoredValue.DIFFICULTY]: "Easy access,Moderate",
      [StoredValue.DATE_FROM]: String(londonMillis("2026-03-01"))
    });
    expect(advancedSearchCriteriaFromParams(params, stringUtils)).toEqual({
      groupCodes: ["KE01", "KE02"],
      difficulty: ["Easy access", "Moderate"],
      dateFrom: londonMillis("2026-03-01")
    });
  });

  it("maps kebab leader ids back to the leader option", () => {
    const leaderOptions = [{id: "Leader_42", label: "Alex Reed", allIds: ["Leader_42"], allLabels: ["Alex Reed"]}];
    const params = advancedCriteriaQueryParams({leaderIds: ["Leader_42"]}, stringUtils, leaderOptions);
    expect(params[StoredValue.LEADERS]).toBe("leader-42");
    expect(advancedSearchCriteriaFromParams(convertToParamMap(params), stringUtils)?.leaderIds).toEqual(["leader-42"]);
    expect(advancedSearchCriteriaFromParams(convertToParamMap(params), stringUtils, leaderOptions)?.leaderIds).toEqual(["Leader_42"]);
  });
});

describe("event list query parameters", () => {
  it("writes the filter type and list view as kebab-case and reads them back", () => {
    const params = eventListQueryParams({
      [StoredValue.WALK_SELECT_TYPE]: FilterCriteria.NO_CONTACT_DETAILS,
      [StoredValue.WALK_LIST_VIEW]: WalkListView.TABLE,
      [StoredValue.WALK_SORT_ASC]: false,
      [StoredValue.PAGE]: 3
    });
    expect(params).toEqual({"walk-select-type": "no-contact-details", "walk-list-view": "table", "walk-sort-asc": "false", page: "3"});
    expect(eventListQueryValue(params, StoredValue.WALK_SELECT_TYPE)).toBe(FilterCriteria.NO_CONTACT_DETAILS);
    expect(eventListQueryValue({[StoredValue.WALK_SELECT_TYPE]: "PAST_EVENTS"}, StoredValue.WALK_SELECT_TYPE)).toBe(FilterCriteria.PAST_EVENTS);
  });

  it("keeps the search box text while it matches the link", () => {
    expect(eventListQueryParams({[StoredValue.SEARCH]: "Hillside Park "})[StoredValue.SEARCH]).toBe("Hillside Park ");
    expect(searchTermFromQuery({search: "Hillside Park "}, "Hillside Park ")).toBe("Hillside Park ");
    expect(searchTermFromQuery({search: "hillside-park"}, "")).toBe("hillside-park");
    expect(searchTermFromQuery({}, "Hillside")).toBeNull();
  });
});
