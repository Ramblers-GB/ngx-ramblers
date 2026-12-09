import { ParamMap, Params } from "@angular/router";
import { isArray, isNil, isNumber, isString, keys, toPairs, upperFirst, values } from "es-toolkit/compat";
import {
  DirectionsApp,
  DirectionsLink,
  LOCATE_PAGE_PATH,
  LocateCoordinateFormat,
  LocateLinkParams,
  LocateQueryPoint,
  LocateSuggestion,
  OS_MAPS_EXPLORE_URL,
  UK_POSTCODE_PATTERN
} from "../models/locate.model";
import { MapProvider, OS_STYLE_BY_KEY } from "../models/map.model";
import { AppInstallPlatform } from "../models/route-follow.model";
import { StoredValue } from "../models/ui-actions.model";
import { WalkDetailsMapProvider } from "../models/walks-config.model";
import { QUERY_LIST_SEPARATOR } from "../models/query-value.model";
import { parseGridReference } from "./grid-reference";
import {
  encodedQueryParams,
  QUERY_BOOLEAN,
  QUERY_CODE,
  QUERY_ID,
  QUERY_NUMBER,
  QUERY_POSTCODE,
  queryEnum,
  QueryParamSpecs,
  QueryParamValues,
  queryValueFrom
} from "./query-params";
import { kebabWords } from "./query-value-codec";
import { stripTrailingSlash } from "./strings";

const LOCATE_POINTS_MAX = 50;
const LOCATE_POINT_NAME_MAX = 80;
const LOCATE_POINTS_JSON_MAX = 20000;
const LOCATE_POINT_COORDINATE = /^([nsew])(\d+)(?:p(\d+))?$/;

export const LOCATE_QUERY_SPECS: QueryParamSpecs = {
  [StoredValue.DIRECTIONS]: queryEnum(DirectionsApp),
  [StoredValue.FROM_POSTCODE]: QUERY_POSTCODE,
  [StoredValue.GRID_REF]: QUERY_CODE,
  [StoredValue.LAT]: QUERY_NUMBER,
  [StoredValue.LOCATE_ADVANCED]: QUERY_BOOLEAN,
  [StoredValue.LOCATE_COORDINATE_FORMAT]: queryEnum(LocateCoordinateFormat),
  [StoredValue.LOCATE_MAXIMISE]: QUERY_BOOLEAN,
  [StoredValue.LOCATE_POINTS]: QUERY_ID,
  [StoredValue.LOCATE_SIDEBAR_WIDTH]: QUERY_NUMBER,
  [StoredValue.LON]: QUERY_NUMBER,
  [StoredValue.MAP_OS_STYLE]: queryEnum(keys(OS_STYLE_BY_KEY)),
  [StoredValue.MAP_PROVIDER]: queryEnum([...values(MapProvider), WalkDetailsMapProvider.GOOGLE_MAPS]),
  [StoredValue.MAP_ZOOM]: QUERY_NUMBER,
  [StoredValue.POSTCODE]: QUERY_POSTCODE
};

export function locateQueryValue(params: ParamMap | Params, key: StoredValue): string | null {
  return queryValueFrom(params, key, LOCATE_QUERY_SPECS[key]);
}

export function locateQueryParams(queryValues: QueryParamValues): Params {
  return encodedQueryParams(queryValues, LOCATE_QUERY_SPECS);
}

export function postcodeFromQuery(params: ParamMap | Params, key: StoredValue.POSTCODE | StoredValue.FROM_POSTCODE): string | null {
  const postcode = locateQueryValue(params, key);
  return postcode ? formattedUkPostcode(postcode) || postcode : null;
}

export function gridRefFromQuery(params: ParamMap | Params): string | null {
  return locateQueryValue(params, StoredValue.GRID_REF) ?? queryValueFrom(params, StoredValue.GRID_REF_LEGACY, QUERY_CODE);
}

function coordinateToken(value: number, positive: string, negative: string): string {
  const digits = Math.abs(value).toFixed(7).replace(/\.?0+$/, "");
  return `${value < 0 ? negative : positive}${digits.replace(".", "p")}`;
}

function coordinateFromToken(token: string, positive: string, negative: string): number | null {
  const match = (token || "").match(LOCATE_POINT_COORDINATE);
  if (match && (match[1] === positive || match[1] === negative)) {
    const magnitude = Number(match[3] ? `${match[2]}.${match[3]}` : match[2]);
    return match[1] === negative ? -magnitude : magnitude;
  } else {
    return null;
  }
}

export function encodedLocatePoints(points: LocateQueryPoint[]): string | null {
  const encoded = points.map(point => [
    coordinateToken(point.latitude, "n", "s"),
    coordinateToken(point.longitude, "e", "w"),
    String(point.number),
    kebabWords(point.name || "")
  ].filter(token => token !== "").join("-"));
  return encoded.length > 0 ? encoded.join(QUERY_LIST_SEPARATOR) : null;
}

function validPointNumber(value: unknown, index: number): number {
  return isNumber(value) && Number.isSafeInteger(value) && value > 0 && value < 1000 ? value : index + 1;
}

function locatePointsFromJson(value: string): LocateQueryPoint[] {
  try {
    const entries = JSON.parse(value);
    return isArray(entries) ? entries.slice(0, LOCATE_POINTS_MAX).flatMap((entry, index) => isArray(entry) && (entry.length === 3 || entry.length === 4) && isNumber(entry[0]) && isNumber(entry[1]) && isString(entry[2])
      ? [{latitude: entry[0], longitude: entry[1], name: entry[2].slice(0, LOCATE_POINT_NAME_MAX), number: validPointNumber(entry[3], index)}]
      : []) : [];
  } catch {
    return [];
  }
}

function locatePointFromKebab(value: string, index: number): LocateQueryPoint[] {
  const [latitudeToken, longitudeToken, numberToken, ...nameTokens] = value.split("-");
  const latitude = coordinateFromToken(latitudeToken, "n", "s");
  const longitude = coordinateFromToken(longitudeToken, "e", "w");
  const number = /^\d+$/.test(numberToken || "") ? Number(numberToken) : null;
  return isNil(latitude) || isNil(longitude)
    ? []
    : [{latitude, longitude, name: upperFirst(nameTokens.join(" ")).slice(0, LOCATE_POINT_NAME_MAX), number: validPointNumber(number, index)}];
}

export function decodedLocatePoints(value: string | null | undefined): LocateQueryPoint[] {
  const trimmed = (value || "").trim();
  if (!trimmed || trimmed.length > LOCATE_POINTS_JSON_MAX) {
    return [];
  } else if (trimmed.startsWith("[")) {
    return locatePointsFromJson(trimmed);
  } else {
    return trimmed.split(QUERY_LIST_SEPARATOR).slice(0, LOCATE_POINTS_MAX).flatMap((point, index) => locatePointFromKebab(point, index));
  }
}

export function locatePageUrl(queryValues: QueryParamValues, basePath = ""): string {
  const query = new URLSearchParams(toPairs(locateQueryParams(queryValues)).filter(([, value]) => !isNil(value)).map(([key, value]) => [key, String(value)])).toString();
  return `${locateParentPath(basePath)}/${LOCATE_PAGE_PATH}${query ? `?${query}` : ""}`;
}

export function locateParentPath(path: string): string {
  const trimmed = stripTrailingSlash(path);
  return trimmed.endsWith(`/${LOCATE_PAGE_PATH}`) ? trimmed.slice(0, -(LOCATE_PAGE_PATH.length + 1)) : trimmed;
}

export function googleMapsDestination(latitude: number, longitude: number): string | null {
  return Number.isFinite(latitude) && Number.isFinite(longitude) && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180
    ? `${latitude.toFixed(7)},${longitude.toFixed(7)}`
    : null;
}

export function coordinateValue(value: unknown): number | null {
  const parsed = value === null || value === undefined || value === "" ? NaN : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function locatePagePath(params: LocateLinkParams, basePath = ""): string {
  const pin = googleMapsDestination(params.lat, params.lon);
  return locatePageUrl({
    [StoredValue.GRID_REF]: params.gridRef ? params.gridRef.replace(/\s+/g, "") : null,
    [StoredValue.LAT]: pin ? Number(params.lat).toFixed(7) : null,
    [StoredValue.LON]: pin ? Number(params.lon).toFixed(7) : null,
    [StoredValue.POSTCODE]: params.postcode || null,
    [StoredValue.MAP_ZOOM]: params.zoom || null,
    [StoredValue.MAP_PROVIDER]: params.provider || null
  }, basePath);
}

export function wazeEmbedUrl(latitude: number, longitude: number, zoom = 16): string {
  return `https://embed.waze.com/iframe?zoom=${zoom}&lat=${latitude.toFixed(6)}&lon=${longitude.toFixed(6)}&pin=1`;
}

export function withoutTrailingPostcode(text: string | null | undefined): string {
  const trimmed = (text || "").trim();
  const match = trimmed.match(/,?\s*([A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2})$/i);
  if (match && match.index > 0) {
    return trimmed.slice(0, match.index).replace(/,\s*$/, "").trim();
  } else {
    return trimmed;
  }
}

export function formattedUkPostcode(value: string | null | undefined): string | null {
  const trimmed = (value || "").trim();
  if (!UK_POSTCODE_PATTERN.test(trimmed)) {
    return null;
  } else {
    const compact = trimmed.replace(/\s+/g, "").toUpperCase();
    const match = compact.match(/^([A-Z]{1,2}\d[A-Z\d]?)(\d[A-Z]{2})$/);
    return match ? `${match[1]} ${match[2]}` : compact;
  }
}

export function locateSuggestionFor(query: string): LocateSuggestion | null {
  const trimmed = (query || "").trim();
  const compact = trimmed.replace(/\s+/g, "").toUpperCase();
  if (parseGridReference(compact)) {
    return {label: `Show grid reference ${compact} on the map`, queryParams: locateQueryParams({[StoredValue.GRID_REF]: compact})};
  } else if (UK_POSTCODE_PATTERN.test(trimmed)) {
    const postcode = formattedUkPostcode(trimmed) || compact;
    return {label: `Show postcode ${postcode} on the map`, queryParams: locateQueryParams({[StoredValue.POSTCODE]: postcode})};
  } else if (/^(locate|map|maps|grid ref(erence)?|where is)\b/i.test(trimmed)) {
    return {label: "Locate a place on the map", queryParams: {}};
  } else {
    return null;
  }
}

export function briefPlaceName(description: string | null | undefined): string {
  const parts = (description || "").split(",").map(part => part.trim()).filter(part => part && !/^(england|scotland|wales|uk|united kingdom)$/i.test(part) && !UK_POSTCODE_PATTERN.test(part));
  return (parts[0] || "").slice(0, 40);
}

export function savedPointName(postcode: string | null | undefined, description: string | null | undefined, fallback = ""): string {
  const place = briefPlaceName(description);
  const post = formattedUkPostcode(postcode) || (postcode || "").trim();
  return (place || post || (fallback || "").trim()).slice(0, 40);
}

export function locationLabel(postcode: string | null | undefined, description: string | null | undefined, fallback = ""): string {
  const trimmedPostcode = formattedUkPostcode(postcode) || (postcode || "").trim();
  const trimmedDescription = (description || "").trim();
  const compact = (value: string) => value.replace(/\s+/g, "").toUpperCase();
  const descriptionHasPostcode = !!trimmedPostcode && compact(trimmedDescription).includes(compact(trimmedPostcode));
  const trimmedFallback = formattedUkPostcode(fallback) || fallback;
  return [descriptionHasPostcode ? "" : trimmedPostcode, trimmedDescription].filter(value => !!value).join(", ") || trimmedFallback;
}

export function osMapsUrl(latitude: number, longitude: number, zoom = 16): string {
  return `${OS_MAPS_EXPLORE_URL}?lat=${latitude.toFixed(5)}&lon=${longitude.toFixed(5)}&zoom=${zoom}&style=Leisure`;
}

export function directionsLinks(latitude: number, longitude: number, platform: AppInstallPlatform = AppInstallPlatform.OTHER): DirectionsLink[] {
  const destination = `${latitude.toFixed(6)},${longitude.toFixed(6)}`;
  const onPhone = platform !== AppInstallPlatform.OTHER;
  return [
    {app: DirectionsApp.GOOGLE_MAPS, url: googleDrivingDirectionsUrl(latitude, longitude)},
    ...(platform === AppInstallPlatform.IOS ? [{app: DirectionsApp.APPLE_MAPS, url: `https://maps.apple.com/?daddr=${destination}`}] : []),
    {app: DirectionsApp.WAZE, url: onPhone ? `https://waze.com/ul?ll=${destination}&navigate=yes` : `https://www.waze.com/live-map/directions?navigate=yes&to=ll.${latitude.toFixed(6)}%2C${longitude.toFixed(6)}`}
  ];
}

export function googleDrivingDirectionsUrl(latitude: number, longitude: number): string | null {
  const destination = googleMapsDestination(latitude, longitude);
  return destination
    ? `https://www.google.com/maps/dir/?api=1&destination=${destination}&travelmode=driving&dir_action=navigate`
    : null;
}

export function googleMapsPlaceUrl(latitude: number, longitude: number): string | null {
  const destination = googleMapsDestination(latitude, longitude);
  return destination ? `https://www.google.com/maps/search/?api=1&query=${destination}` : null;
}

export function googleMapsSearchUrl(query: string): string {
  return query ? `https://maps.google.co.uk/maps?q=${encodeURIComponent(query)}` : "";
}
