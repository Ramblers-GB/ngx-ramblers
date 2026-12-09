import { Injectable, isDevMode } from "@angular/core";
import { DefaultUrlSerializer, UrlTree } from "@angular/router";
import { isArray, toPairs } from "es-toolkit/compat";
import { isKebabQueryValue, isAsTypedQueryKey } from "../functions/query-params";

export function nonKebabQueryParams(tree: UrlTree): string[] {
  return toPairs(tree.queryParams)
    .flatMap(([key, value]) => (isArray(value) ? value : [value]).map(item => [key, String(item)]))
    .filter(([key, value]) => !isKebabQueryValue(key) || (!isAsTypedQueryKey(key) && !isKebabQueryValue(value)))
    .map(([key, value]) => `${key}=${value}`);
}

@Injectable()
export class KebabQueryUrlSerialiser extends DefaultUrlSerializer {
  override serialize(tree: UrlTree): string {
    if (isDevMode()) {
      const offenders = nonKebabQueryParams(tree);
      if (offenders.length > 0) {
        console.warn("Query parameters that are not kebab-case:", offenders.join(", "));
      }
    }
    return super.serialize(tree);
  }
}
