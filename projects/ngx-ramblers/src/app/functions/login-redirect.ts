import { Params } from "@angular/router";
import { StoredValue } from "../models/ui-actions.model";
import { encodedQueryParams, QUERY_ID } from "./query-params";

export function loginQueryParams(redirect: string): Params {
  return encodedQueryParams({[StoredValue.REDIRECT]: redirect}, {[StoredValue.REDIRECT]: QUERY_ID});
}
