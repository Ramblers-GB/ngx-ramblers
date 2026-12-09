import { ParamMap, Params } from "@angular/router";
import { SiteSearchQuery } from "../models/site-search.model";
import { StoredValue } from "../models/ui-actions.model";
import { encodedQueryParams, QUERY_BOOLEAN, QUERY_ID, QUERY_TEXT, QueryParamSpecs, queryValueFrom } from "./query-params";

export const SITE_SEARCH_QUERY_SPECS: QueryParamSpecs = {
  [StoredValue.EXACT]: QUERY_BOOLEAN,
  [StoredValue.Q]: QUERY_TEXT,
  [StoredValue.SCOPE]: QUERY_BOOLEAN,
  [StoredValue.SECTION]: QUERY_ID
};

export function siteSearchQueryParams(search: SiteSearchQuery): Params {
  return encodedQueryParams({
    [StoredValue.Q]: search.query.trim(),
    [StoredValue.SECTION]: search.scopePath || null,
    [StoredValue.SCOPE]: search.scopePath && search.scopeActive ? true : null,
    [StoredValue.EXACT]: search.phraseMode ? true : null
  }, SITE_SEARCH_QUERY_SPECS);
}

export function siteSearchQueryFrom(params: ParamMap | Params): SiteSearchQuery {
  return {
    query: queryValueFrom(params, StoredValue.Q, SITE_SEARCH_QUERY_SPECS[StoredValue.Q]) || "",
    scopePath: queryValueFrom(params, StoredValue.SECTION, SITE_SEARCH_QUERY_SPECS[StoredValue.SECTION]) || "",
    scopeActive: queryValueFrom(params, StoredValue.SCOPE, SITE_SEARCH_QUERY_SPECS[StoredValue.SCOPE]) === "true",
    phraseMode: queryValueFrom(params, StoredValue.EXACT, SITE_SEARCH_QUERY_SPECS[StoredValue.EXACT]) === "true"
  };
}
