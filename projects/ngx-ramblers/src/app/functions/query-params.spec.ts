import { convertToParamMap } from "@angular/router";
import { encodedQueryParams, isKebabQueryValue, isAsTypedQueryKey, QUERY_DATE_TIME, QUERY_ID, QUERY_TEXT, queryEnum, queryList, QueryParamSpecs, queryValueFrom, queryValuesFrom } from "./query-params";
import { StoredValue } from "../models/ui-actions.model";

enum ExampleSort {
  CREATED_DATE = "createdDate",
  MEMBER_COUNT = "memberCount"
}

describe("query params", () => {
  const specs = {
    [StoredValue.SORT]: queryEnum(ExampleSort),
    [StoredValue.SEARCH]: QUERY_TEXT,
    [StoredValue.EXPANDED]: queryList(QUERY_ID),
    [StoredValue.START_DATE]: QUERY_DATE_TIME
  };

  it("writes every value in kebab-case and reads back what the screen wrote", () => {
    const written = encodedQueryParams({
      [StoredValue.SORT]: ExampleSort.MEMBER_COUNT,
      [StoredValue.SEARCH]: "[NGX production]",
      [StoredValue.EXPANDED]: ["6b17bbc08527960ca94a3e88", "6b1876fa8527960ca94a92cc"],
      [StoredValue.START_DATE]: String(Date.UTC(2026, 11, 7, 21, 30))
    }, specs);
    expect(written).toEqual({
      [StoredValue.SORT]: "member-count",
      [StoredValue.SEARCH]: "[NGX production]",
      [StoredValue.EXPANDED]: "6b17bbc08527960ca94a3e88--6b1876fa8527960ca94a92cc",
      [StoredValue.START_DATE]: "2026-12-07-21-30"
    });
    const params = convertToParamMap(written);
    expect(queryValueFrom(params, StoredValue.SORT, specs[StoredValue.SORT])).toBe(ExampleSort.MEMBER_COUNT);
    expect(queryValueFrom(params, StoredValue.SEARCH, QUERY_TEXT)).toBe("[NGX production]");
    expect(queryValuesFrom(params, StoredValue.EXPANDED, QUERY_ID)).toEqual(["6b17bbc08527960ca94a3e88", "6b1876fa8527960ca94a92cc"]);
    expect(queryValueFrom(params, StoredValue.START_DATE, QUERY_DATE_TIME)).toBe(String(Date.UTC(2026, 11, 7, 21, 30)));
  });

  it("removes a key when its value is empty", () => {
    expect(encodedQueryParams({[StoredValue.SEARCH]: "", [StoredValue.EXPANDED]: []}, specs)).toEqual({[StoredValue.SEARCH]: null, [StoredValue.EXPANDED]: null});
  });

  it("reads plain objects of params as well as param maps", () => {
    expect(queryValueFrom({[StoredValue.SORT]: "created-date"}, StoredValue.SORT, specs[StoredValue.SORT])).toBe(ExampleSort.CREATED_DATE);
    expect(queryValueFrom({}, StoredValue.SORT, specs[StoredValue.SORT])).toBeNull();
  });

  it("recognises kebab-case values, including numbers and lists", () => {
    ["scheduled-tasks", "2026-12-08", "a--b", "51.2785", "-1.08", "6b17bbc08527960ca94a3e88"].forEach(value => expect(isKebabQueryValue(value)).toBe(true));
    ["memberCount", "[NGX production]", "Leisure_27700", "▲", "a,b", "a b"].forEach(value => expect(isKebabQueryValue(value)).toBe(false));
  });
});

describe("verbatim query keys", () => {
  it("remembers keys written as typed so the development warning can skip them", () => {
    encodedQueryParams({[StoredValue.REDIRECT]: "/admin/settings", [StoredValue.SEARCH]: "Pang Valley"}, {[StoredValue.REDIRECT]: QUERY_ID, [StoredValue.SEARCH]: QUERY_TEXT});
    expect(isAsTypedQueryKey(StoredValue.SEARCH)).toBe(true);
    expect(isAsTypedQueryKey(StoredValue.REDIRECT)).toBe(true);
    expect(isAsTypedQueryKey(StoredValue.SORT)).toBe(false);
  });
});

describe("lists of typed text", () => {
  const specs: QueryParamSpecs = {[StoredValue.SYSTEM_LOG_FILTER]: queryList(QUERY_TEXT)};

  it("writes each item as its own entry, exactly as typed, and reads them back unsplit", () => {
    const items = ["Error 500", "a, b", "x--y"];
    const written = encodedQueryParams({[StoredValue.SYSTEM_LOG_FILTER]: items}, specs);
    expect(written[StoredValue.SYSTEM_LOG_FILTER]).toEqual(items);
    expect(queryValuesFrom(convertToParamMap(written), StoredValue.SYSTEM_LOG_FILTER, specs[StoredValue.SYSTEM_LOG_FILTER])).toEqual(items);
  });
});
