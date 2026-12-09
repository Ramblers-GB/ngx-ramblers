import { Params } from "@angular/router";
import { isNil, pickBy } from "es-toolkit/compat";
import { AppPath, followRouteCommands, RouteFollowSession, RouteFollowSummary } from "../models/route-follow.model";
import { StoredValue } from "../models/ui-actions.model";
import { encodedQueryParams, QUERY_BOOLEAN, QUERY_ID, QUERY_NUMBER, QUERY_TEXT, QueryParamSpecs } from "./query-params";
import { VIA_QUERY_SPEC } from "./route-branches";

export function followRouteLink(route: RouteFollowSummary | RouteFollowSession): string[] {
  if (route.routeNumber) {
    const title = "title" in route ? route.title : route.payload?.title;
    return followRouteCommands(route.routeNumber, title);
  } else {
    return ["/", AppPath.ROOT, AppPath.ROUTE];
  }
}

export const ROUTE_FOLLOW_QUERY_SPECS: QueryParamSpecs = {
  [StoredValue.EDIT_ROUTE]: QUERY_BOOLEAN,
  [StoredValue.FOLLOW_PATH]: QUERY_ID,
  [StoredValue.LAT]: QUERY_NUMBER,
  [StoredValue.LON]: QUERY_NUMBER,
  [StoredValue.NEARBY_PLACE]: QUERY_TEXT,
  [StoredValue.OS_MAPS_ROUTE_ID]: QUERY_ID,
  [StoredValue.PLOT_ROUTE]: QUERY_BOOLEAN,
  [StoredValue.RAMBLERS_SLUG]: QUERY_ID,
  [StoredValue.RECORD_ROUTE]: QUERY_ID,
  [StoredValue.ROUTE_ID]: QUERY_ID,
  [StoredValue.STEP]: QUERY_NUMBER,
  [StoredValue.TRACK]: QUERY_NUMBER,
  [StoredValue.VIA]: VIA_QUERY_SPEC,
  [StoredValue.WALK_ID]: QUERY_ID
};

export function followRouteQuery(route: RouteFollowSummary | RouteFollowSession): Params {
  const trackAndVia = {
    [StoredValue.TRACK]: "trackIndex" in route && route.trackIndex ? route.trackIndex : null,
    [StoredValue.VIA]: "via" in route && route.via?.length ? route.via.map(String) : null
  };
  const values = route.routeNumber ? trackAndVia : {
    [StoredValue.RECORD_ROUTE]: route.recordingId || null,
    [StoredValue.FOLLOW_PATH]: route.path || null,
    [StoredValue.ROUTE_ID]: route.routeId || null,
    [StoredValue.RAMBLERS_SLUG]: route.ramblersSlug || null,
    [StoredValue.OS_MAPS_ROUTE_ID]: route.osMapsRouteId || null,
    [StoredValue.WALK_ID]: route.walkId || null,
    ...trackAndVia
  };
  const encoded = encodedQueryParams(values, ROUTE_FOLLOW_QUERY_SPECS);
  return pickBy(encoded, value => !isNil(value));
}
