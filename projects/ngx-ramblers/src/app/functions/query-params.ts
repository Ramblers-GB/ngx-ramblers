import { ParamMap, Params } from "@angular/router";
import { isArray, isFunction, isNil, toPairs } from "es-toolkit/compat";
import { QueryValue, QueryValueKind, QueryValueSpec } from "../models/query-value.model";
import { StoredValue } from "../models/ui-actions.model";
import { enumValues } from "./enums";
import { decodeQueryValue, encodeQueryValue } from "./query-value-codec";

export type QueryParamSpecs = Partial<Record<StoredValue | string, QueryValueSpec>>;
export type QueryParamValues = Partial<Record<StoredValue | string, QueryValue | number | boolean | null | undefined>>;

const KEBAB_QUERY_VALUE = /^[a-z0-9.-]+$/;
const AS_TYPED_QUERY_KEYS = new Set<string>();

export const QUERY_KEBAB: QueryValueSpec = {kind: QueryValueKind.KEBAB};
export const QUERY_TEXT: QueryValueSpec = {kind: QueryValueKind.TEXT};
export const QUERY_CODE: QueryValueSpec = {kind: QueryValueKind.CODE};
export const QUERY_POSTCODE: QueryValueSpec = {kind: QueryValueKind.POSTCODE};
export const QUERY_NUMBER: QueryValueSpec = {kind: QueryValueKind.NUMBER};
export const QUERY_BOOLEAN: QueryValueSpec = {kind: QueryValueKind.BOOLEAN};
export const QUERY_DATE: QueryValueSpec = {kind: QueryValueKind.DATE};
export const QUERY_DATE_TIME: QueryValueSpec = {kind: QueryValueKind.DATE_TIME};
export const QUERY_ID: QueryValueSpec = {kind: QueryValueKind.VERBATIM};

export function queryEnum(enumObject: object | string[]): QueryValueSpec {
  return {kind: QueryValueKind.KEBAB, values: isArray(enumObject) ? enumObject : enumValues(enumObject).map(String)};
}

export function queryList(spec: QueryValueSpec): QueryValueSpec {
  return {...spec, list: true};
}

function rawValuesFrom(source: ParamMap | Params, key: string): string[] {
  if (isFunction((source as ParamMap)?.getAll)) {
    return (source as ParamMap).getAll(key);
  } else {
    const value = (source as Params)?.[key];
    return isNil(value) ? [] : isArray(value) ? value.map(String) : [String(value)];
  }
}

export function queryValueFrom(source: ParamMap | Params, key: StoredValue | string, spec: QueryValueSpec): string | null {
  const raw = rawValuesFrom(source, key)[0];
  if (isNil(raw) || raw === "") {
    return null;
  } else {
    const decoded = decodeQueryValue(raw, {...spec, list: false});
    return isArray(decoded) ? decoded.join(" ") : decoded;
  }
}

export function queryValuesFrom(source: ParamMap | Params, key: StoredValue | string, spec: QueryValueSpec): string[] {
  return rawValuesFrom(source, key)
    .filter(raw => !isNil(raw) && raw !== "")
    .flatMap(raw => {
      const decoded = decodeQueryValue(raw, {...spec, list: true});
      return isArray(decoded) ? decoded : [decoded];
    });
}

export function encodedQueryParams(values: QueryParamValues, specs: QueryParamSpecs): Params {
  return toPairs(values).reduce((params, [key, value]) => {
    const spec = specs[key] ?? QUERY_KEBAB;
    if (spec.kind === QueryValueKind.VERBATIM || spec.kind === QueryValueKind.TEXT) {
      AS_TYPED_QUERY_KEYS.add(key);
    }
    return {...params, [key]: spec.list && spec.kind === QueryValueKind.TEXT ? typedTextItems(value) : encodeQueryValue(value, spec)};
  }, {} as Params);
}

function typedTextItems(value: unknown): string[] | null {
  const items = (isArray(value) ? value.map(String) : isNil(value) ? [] : [String(value)]).filter(item => item !== "");
  return items.length > 0 ? items : null;
}

export function isAsTypedQueryKey(key: string): boolean {
  return AS_TYPED_QUERY_KEYS.has(key);
}

export function isKebabQueryValue(value: string): boolean {
  return KEBAB_QUERY_VALUE.test(value);
}
