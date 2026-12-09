import { ParamMap, Params } from "@angular/router";
import { isArray, isBoolean, isNil, isNumber, keys, values } from "es-toolkit/compat";
import { DateTime, Info } from "luxon";
import {
  AdvancedCriteriaQuery,
  AdvancedSearchCriteria,
  AdvancedSearchFieldType,
  ADVANCED_SEARCH_CRITERIA_FIELDS,
  DateDirection,
  DateRangePresetLabel,
  LocationMethod,
  RelativeDateRange,
  isUnboundedDateRangeLabel,
  PRESET_MATCH_THRESHOLD_MS,
  resolvePresetByLabel,
  SavedSearchCriteria,
  WalkLeaderOption
} from "../../models/search.model";
import { UIDateFormat } from "../../models/date-format.model";
import { StoredValue } from "../../models/ui-actions.model";
import { WALK_GRADES, WalkListView, WalkType } from "../../models/walk.model";
import { FilterCriteria } from "../../models/api-request.model";
import { FEATURE_CATEGORIES, FeatureCategory } from "../../models/walk-feature.model";
import { QueryValueSpec } from "../../models/query-value.model";
import { StringUtilsService } from "../../services/string-utils.service";
import { DateUtilsService } from "../../services/date-utils.service";
import {
  encodedQueryParams,
  QUERY_BOOLEAN,
  QUERY_CODE,
  QUERY_DATE,
  QUERY_ID,
  QUERY_KEBAB,
  QUERY_NUMBER,
  QUERY_TEXT,
  queryEnum,
  queryList,
  QueryParamSpecs,
  QueryParamValues,
  queryValueFrom,
  queryValuesFrom
} from "../query-params";
import { kebabValue } from "../query-value-codec";

const DATE_STORED_VALUES: Set<StoredValue> = new Set([StoredValue.DATE_FROM, StoredValue.DATE_TO]);

function featureDescriptions(category: FeatureCategory): string[] {
  return FEATURE_CATEGORIES.find(item => item.category === category)?.features.map(feature => feature.description) || [];
}

export const ADVANCED_SEARCH_DIFFICULTY_OPTIONS: string[] = WALK_GRADES.map(grade => grade.description);
export const ADVANCED_SEARCH_WALK_TYPE_OPTIONS: string[] = values(WalkType);
export const ADVANCED_SEARCH_ACCESSIBILITY_OPTIONS: string[] = featureDescriptions(FeatureCategory.ACCESSIBILITY);
export const ADVANCED_SEARCH_FACILITY_OPTIONS: string[] = featureDescriptions(FeatureCategory.FACILITIES);
const DAY_OF_WEEK_OPTIONS: string[] = Info.weekdays("long", {locale: "en-GB"});

export const EVENT_LIST_QUERY_SPECS: QueryParamSpecs = {
  [StoredValue.ADVANCED_SEARCH]: QUERY_BOOLEAN,
  [StoredValue.DATE_RANGE_PRESET]: QUERY_KEBAB,
  [StoredValue.PAGE]: QUERY_NUMBER,
  [StoredValue.SEARCH]: QUERY_TEXT,
  [StoredValue.WALK_LIST_VIEW]: queryEnum(WalkListView),
  [StoredValue.WALK_SELECT_TYPE]: queryEnum(FilterCriteria),
  [StoredValue.WALK_SORT_ASC]: QUERY_BOOLEAN
};

export function eventListQueryValue(params: ParamMap | Params, storedValue: StoredValue, queryKey: string = storedValue): string | null {
  return queryValueFrom(params, queryKey, EVENT_LIST_QUERY_SPECS[storedValue]);
}

export function eventListQueryParams(values: QueryParamValues): Params {
  return encodedQueryParams(values, EVENT_LIST_QUERY_SPECS);
}

function encodedSearch(search: string | null): string | null {
  return eventListQueryParams({[StoredValue.SEARCH]: search})[StoredValue.SEARCH] ?? null;
}

export function searchTermFromQuery(params: ParamMap | Params, currentSearch: string | null, queryKey: string = StoredValue.SEARCH): string | null {
  const decoded = eventListQueryValue(params, StoredValue.SEARCH, queryKey);
  if (isNil(decoded)) {
    return null;
  } else if (encodedSearch(currentSearch) === encodedSearch(decoded)) {
    return currentSearch;
  } else {
    return decoded;
  }
}

function leaderIdsOf(leaderOptions: WalkLeaderOption[]): string[] {
  return leaderOptions.flatMap(option => [option.id, ...(option.allIds || [])]).filter(id => !!id);
}

export function advancedSearchQuerySpecs(leaderOptions: WalkLeaderOption[] = []): QueryParamSpecs {
  const leaderIds = leaderIdsOf(leaderOptions);
  return {
    [StoredValue.DATE_FROM]: QUERY_DATE,
    [StoredValue.DATE_TO]: QUERY_DATE,
    [StoredValue.LEADERS]: queryList(leaderIds.length > 0 ? queryEnum(leaderIds) : QUERY_ID),
    [StoredValue.GROUP_CODES]: queryList(QUERY_CODE),
    [StoredValue.LOCATION_METHOD]: queryEnum(LocationMethod),
    [StoredValue.PROXIMITY_LAT]: QUERY_NUMBER,
    [StoredValue.PROXIMITY_LNG]: QUERY_NUMBER,
    [StoredValue.PROXIMITY_RADIUS]: QUERY_NUMBER,
    [StoredValue.DAYS_OF_WEEK]: queryList(queryEnum(DAY_OF_WEEK_OPTIONS)),
    [StoredValue.DIFFICULTY]: queryList(queryEnum(ADVANCED_SEARCH_DIFFICULTY_OPTIONS)),
    [StoredValue.DISTANCE_MIN]: QUERY_NUMBER,
    [StoredValue.DISTANCE_MAX]: QUERY_NUMBER,
    [StoredValue.ACCESSIBILITY]: queryList(queryEnum(ADVANCED_SEARCH_ACCESSIBILITY_OPTIONS)),
    [StoredValue.FACILITIES]: queryList(queryEnum(ADVANCED_SEARCH_FACILITY_OPTIONS)),
    [StoredValue.WALK_TYPES]: queryList(queryEnum(ADVANCED_SEARCH_WALK_TYPE_OPTIONS)),
    [StoredValue.FREE_ONLY]: QUERY_BOOLEAN,
    [StoredValue.CANCELLED]: QUERY_BOOLEAN,
    [StoredValue.NO_LOCATION]: QUERY_BOOLEAN
  };
}

function fallbackDate(value: string, endOfDay: boolean): number | null {
  const parsedDate = DateTime.fromISO(value, {zone: "Europe/London"});
  return parsedDate.isValid ? (endOfDay ? parsedDate.endOf("day") : parsedDate).toMillis() : null;
}

function dateFromQuery(params: ParamMap, queryKey: string, endOfDay: boolean): number | null {
  const raw = params.get(queryKey);
  const decoded = queryValueFrom(params, queryKey, QUERY_DATE);
  const millis = Number(decoded);
  if (isNil(decoded)) {
    return null;
  } else if (Number.isNaN(millis)) {
    return fallbackDate(decoded, endOfDay);
  } else if (endOfDay && raw !== decoded) {
    return DateTime.fromMillis(millis, {zone: "Europe/London"}).endOf("day").toMillis();
  } else {
    return millis;
  }
}

function numberFromQuery(params: ParamMap, queryKey: string): number | null {
  const decoded = queryValueFrom(params, queryKey, QUERY_NUMBER);
  const parsed = Number(decoded);
  return isNil(decoded) || Number.isNaN(parsed) ? null : parsed;
}

function leaderLookup(leaderOptions: WalkLeaderOption[], stringUtils: StringUtilsService): Map<string, string> {
  return leaderOptions.reduce((lookup, option) => {
    const allLabels = option.allLabels || [option.label];
    const allIds = option.allIds || [option.id];
    allLabels.forEach(label => lookup.set(stringUtils.kebabCase(label), option.id));
    allIds.forEach(id => {
      lookup.set(kebabValue(id), option.id);
      lookup.set(id, option.id);
    });
    return lookup;
  }, new Map<string, string>());
}

function criteriaValueFromQuery(field: { key: keyof AdvancedSearchCriteria; storedValue: StoredValue; type: AdvancedSearchFieldType }, params: ParamMap, queryKey: string, spec: QueryValueSpec, leaders: Map<string, string>): AdvancedSearchCriteria[keyof AdvancedSearchCriteria] | null {
  if (field.type === AdvancedSearchFieldType.ARRAY) {
    const items = queryValuesFrom(params, queryKey, spec);
    const mapped = field.key === "leaderIds" ? Array.from(new Set(items.map(item => leaders.get(item) || item).filter(id => !!id))) : items;
    return mapped.length > 0 ? mapped : null;
  } else if (field.type === AdvancedSearchFieldType.BOOLEAN) {
    return queryValueFrom(params, queryKey, spec) === "true" ? true : null;
  } else if (field.type === AdvancedSearchFieldType.STRING) {
    const value = queryValueFrom(params, queryKey, spec);
    return value && value.trim().length > 0 ? value as AdvancedSearchCriteria[keyof AdvancedSearchCriteria] : null;
  } else if (DATE_STORED_VALUES.has(field.storedValue)) {
    return dateFromQuery(params, queryKey, field.storedValue === StoredValue.DATE_TO);
  } else {
    return numberFromQuery(params, queryKey);
  }
}

export function advancedSearchCriteriaFromParams(params: ParamMap, stringUtils: StringUtilsService, leaderOptions: WalkLeaderOption[] = []): AdvancedSearchCriteria | null {
  const specs = advancedSearchQuerySpecs(leaderOptions);
  const leaders = leaderLookup(leaderOptions, stringUtils);
  const criteria: AdvancedSearchCriteria = ADVANCED_SEARCH_CRITERIA_FIELDS.reduce((result, field) => {
    const queryKey = stringUtils.kebabCase(field.storedValue);
    const value = params.has(queryKey) ? criteriaValueFromQuery(field, params, queryKey, specs[field.storedValue], leaders) : null;
    return isNil(value) ? result : {...result, [field.key]: value};
  }, {} as AdvancedSearchCriteria);
  return hasAdvancedCriteria(criteria) ? criteria : null;
}

function queryValueForField(type: AdvancedSearchFieldType, value: AdvancedSearchCriteria[keyof AdvancedSearchCriteria]): string | string[] | number | boolean | null {
  if (type === AdvancedSearchFieldType.ARRAY) {
    return isArray(value) && value.length > 0 ? value as string[] : null;
  } else if (type === AdvancedSearchFieldType.BOOLEAN) {
    return value ? true : null;
  } else if (type === AdvancedSearchFieldType.STRING) {
    return value && String(value).trim().length > 0 ? String(value) : null;
  } else if (isNumber(value) && !Number.isNaN(value)) {
    return value;
  } else {
    return null;
  }
}

function primaryLeaderIds(leaderIds: string[], leaderOptions: WalkLeaderOption[]): string[] {
  const primaryIds = leaderOptions.reduce((lookup, option) => {
    (option.allIds || []).filter(id => !lookup.has(id)).forEach(id => lookup.set(id, option.id));
    return lookup.set(option.id, option.id);
  }, new Map<string, string>());
  return leaderIds.map(id => primaryIds.get(id) || id);
}

export function advancedCriteriaQuery(criteria: AdvancedSearchCriteria | null, stringUtils: StringUtilsService, leaderOptions: WalkLeaderOption[] = []): AdvancedCriteriaQuery {
  const fieldSpecs = advancedSearchQuerySpecs(leaderOptions);
  return ADVANCED_SEARCH_CRITERIA_FIELDS.reduce((query, field) => {
    const queryKey = stringUtils.kebabCase(field.storedValue);
    const value = queryValueForField(field.type, criteria?.[field.key]);
    return {
      values: {...query.values, [queryKey]: field.key === "leaderIds" && isArray(value) ? primaryLeaderIds(value, leaderOptions) : value},
      specs: {...query.specs, [queryKey]: fieldSpecs[field.storedValue]}
    };
  }, {values: {}, specs: {}} as AdvancedCriteriaQuery);
}

export function advancedCriteriaQueryParams(criteria: AdvancedSearchCriteria | null, stringUtils: StringUtilsService, leaderOptions: WalkLeaderOption[] = []): Params {
  const query = advancedCriteriaQuery(criteria, stringUtils, leaderOptions);
  return encodedQueryParams(query.values, query.specs);
}

export function hasAdvancedCriteria(criteria: AdvancedSearchCriteria | null | undefined): boolean {
  if (!criteria) {
    return false;
  }
  return values(criteria).some(value => {
    if (isArray(value)) {
      return value.length > 0;
    }
    if (isBoolean(value)) {
      return value;
    }
    return value;
  });
}

function dateRangeSummary(criteria: AdvancedSearchCriteria, dateUtils: DateUtilsService): string {
  const from = criteria.dateFrom ? dateUtils.asString(criteria.dateFrom, undefined, UIDateFormat.DAY_MONTH_YEAR_ABBREVIATED) : "start";
  const to = criteria.dateTo ? dateUtils.asString(criteria.dateTo, undefined, UIDateFormat.DAY_MONTH_YEAR_ABBREVIATED) : "end";
  return `${from} to ${to}`;
}

function presetLabelMatchesCriteria(presetLabel: string, criteria: AdvancedSearchCriteria, stringUtils: StringUtilsService): boolean {
  if (!criteria.dateFrom || !criteria.dateTo) {
    return false;
  }
  const resolved = resolvePresetByLabel(stringUtils.kebabCase(presetLabel), stringUtils);
  if (!resolved) {
    return false;
  }
  const range = resolved.range();
  const fromDiff = Math.abs(range.from - criteria.dateFrom);
  const toDiff = Math.abs(range.to - criteria.dateTo);
  return fromDiff <= PRESET_MATCH_THRESHOLD_MS && toDiff <= PRESET_MATCH_THRESHOLD_MS;
}

export function advancedSearchSummary(criteria: AdvancedSearchCriteria | null | undefined, stringUtils: StringUtilsService, dateUtils: DateUtilsService, presetLabel?: string, ascending?: boolean): string {
  if (!criteria || !hasAdvancedCriteria(criteria)) {
    if (presetLabel === DateRangePresetLabel.ALL_TIME) {
      return DateRangePresetLabel.ALL_TIME;
    } else if (ascending === false) {
      return "date descending";
    } else {
      return "";
    }
  }
  const parts: string[] = [];
  if (criteria.dateFrom || criteria.dateTo) {
    if (presetLabel === DateRangePresetLabel.ALL_TIME) {
      parts.push(presetLabel);
    } else if (presetLabel && !isUnboundedDateRangeLabel(presetLabel) && presetLabelMatchesCriteria(presetLabel, criteria, stringUtils)) {
      parts.push(presetLabel);
    } else if (!presetLabel || !isUnboundedDateRangeLabel(presetLabel)) {
      parts.push(dateRangeSummary(criteria, dateUtils));
    }
  }
  if (criteria.groupCodes?.length > 0) {
    parts.push(`${stringUtils.pluraliseWithCount(criteria.groupCodes.length, "group")}`);
  }
  if (criteria.leaderIds?.length > 0) {
    parts.push(`${stringUtils.pluraliseWithCount(criteria.leaderIds.length, "leader")}`);
  }
  if (criteria.daysOfWeek?.length > 0) {
    parts.push(criteria.daysOfWeek.map(day => stringUtils.asTitle(day)).join(", "));
  }
  if (criteria.difficulty?.length > 0) {
    parts.push(criteria.difficulty.map(level => stringUtils.asTitle(level)).join(", "));
  }
  if (criteria.distanceMin || criteria.distanceMax) {
    const min = criteria.distanceMin || 0;
    const max = criteria.distanceMax ? `${criteria.distanceMax}` : "+";
    parts.push(`${min}-${max} miles`);
  }
  if (criteria.proximityRadiusMiles) {
    parts.push(`within ${criteria.proximityRadiusMiles} miles`);
  }
  if (criteria.accessibility?.length > 0) {
    parts.push(criteria.accessibility.map(item => stringUtils.asTitle(item)).join(", "));
  }
  if (criteria.facilities?.length > 0) {
    parts.push(criteria.facilities.map(item => stringUtils.asTitle(item)).join(", "));
  }
  if (criteria.walkTypes?.length > 0) {
    parts.push(criteria.walkTypes.map(walkType => stringUtils.asTitle(walkType)).join(", "));
  }
  if (criteria.freeOnly) {
    parts.push("free only");
  }
  if (criteria.cancelled) {
    parts.push("cancelled");
  }
  if (criteria.noLocation) {
    parts.push("no location");
  }
  if (ascending === false) {
    parts.push("date descending");
  }
  return parts.join(", ");
}

export function savedCriteriaToAdvancedCriteria(saved: SavedSearchCriteria | undefined | null): AdvancedSearchCriteria | null {
  if (!saved) {
    return null;
  }
  const criteria: AdvancedSearchCriteria = {};
  if (saved.dateRange) {
    const now = DateTime.now().startOf("day");
    if (saved.dateRange.direction === DateDirection.FUTURE) {
      criteria.dateFrom = now.toMillis();
      criteria.dateTo = now.plus(saved.dateRange.duration).toMillis();
    } else {
      criteria.dateFrom = now.minus(saved.dateRange.duration).toMillis();
      criteria.dateTo = now.toMillis();
    }
  }
  if (saved.leaderIds?.length) { criteria.leaderIds = saved.leaderIds; }
  if (saved.groupCodes?.length) { criteria.groupCodes = saved.groupCodes; }
  if (saved.locationMethod) { criteria.locationMethod = saved.locationMethod; }
  if (isNumber(saved.proximityLat)) { criteria.proximityLat = saved.proximityLat; }
  if (isNumber(saved.proximityLng)) { criteria.proximityLng = saved.proximityLng; }
  if (isNumber(saved.proximityRadiusMiles)) { criteria.proximityRadiusMiles = saved.proximityRadiusMiles; }
  if (saved.daysOfWeek?.length) { criteria.daysOfWeek = saved.daysOfWeek; }
  if (saved.difficulty?.length) { criteria.difficulty = saved.difficulty; }
  if (isNumber(saved.distanceMin)) { criteria.distanceMin = saved.distanceMin; }
  if (isNumber(saved.distanceMax)) { criteria.distanceMax = saved.distanceMax; }
  if (saved.accessibility?.length) { criteria.accessibility = saved.accessibility; }
  if (saved.facilities?.length) { criteria.facilities = saved.facilities; }
  if (saved.walkTypes?.length) { criteria.walkTypes = saved.walkTypes; }
  if (saved.freeOnly) { criteria.freeOnly = saved.freeOnly; }
  if (saved.cancelled) { criteria.cancelled = saved.cancelled; }
  if (saved.noLocation) { criteria.noLocation = saved.noLocation; }
  return hasAdvancedCriteria(criteria) ? criteria : null;
}

export function advancedCriteriaToSavedCriteria(criteria: AdvancedSearchCriteria | null, dateRange?: RelativeDateRange, presetLabel?: string): SavedSearchCriteria | null {
  if (!criteria || !hasAdvancedCriteria(criteria)) {
    return dateRange ? { presetLabel, dateRange } : null;
  }
  const saved: SavedSearchCriteria = {};
  if (presetLabel) { saved.presetLabel = presetLabel; }
  if (dateRange) { saved.dateRange = dateRange; }
  if (criteria.leaderIds?.length) { saved.leaderIds = criteria.leaderIds; }
  if (criteria.groupCodes?.length) { saved.groupCodes = criteria.groupCodes; }
  if (criteria.locationMethod) { saved.locationMethod = criteria.locationMethod; }
  if (isNumber(criteria.proximityLat)) { saved.proximityLat = criteria.proximityLat; }
  if (isNumber(criteria.proximityLng)) { saved.proximityLng = criteria.proximityLng; }
  if (isNumber(criteria.proximityRadiusMiles)) { saved.proximityRadiusMiles = criteria.proximityRadiusMiles; }
  if (criteria.daysOfWeek?.length) { saved.daysOfWeek = criteria.daysOfWeek; }
  if (criteria.difficulty?.length) { saved.difficulty = criteria.difficulty; }
  if (isNumber(criteria.distanceMin)) { saved.distanceMin = criteria.distanceMin; }
  if (isNumber(criteria.distanceMax)) { saved.distanceMax = criteria.distanceMax; }
  if (criteria.accessibility?.length) { saved.accessibility = criteria.accessibility; }
  if (criteria.facilities?.length) { saved.facilities = criteria.facilities; }
  if (criteria.walkTypes?.length) { saved.walkTypes = criteria.walkTypes; }
  if (criteria.freeOnly) { saved.freeOnly = criteria.freeOnly; }
  if (criteria.cancelled) { saved.cancelled = criteria.cancelled; }
  if (criteria.noLocation) { saved.noLocation = criteria.noLocation; }
  return keys(saved).length > 0 ? saved : null;
}
