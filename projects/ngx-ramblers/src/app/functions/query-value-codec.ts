import { isArray, isNil, isString, kebabCase } from "es-toolkit/compat";
import { DateTime } from "luxon";
import {
  QUERY_LIST_SEPARATOR,
  QUERY_VALUE_TIME_ZONE,
  QueryValue,
  QueryValueKind,
  QueryValueSpec
} from "../models/query-value.model";

const DATE_FORMAT = "yyyy-MM-dd";
const DATE_TIME_FORMAT = "yyyy-MM-dd-HH-mm";
const EPOCH_MILLIS = /^\d{10,}$/;
const LEGACY_LIST_SEPARATOR = ",";
const KEBAB_SAFE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export function kebabValue(value: string): string {
  return KEBAB_SAFE.test(value) ? value : kebabCase(value.normalize("NFKD").replace(/[\u0300-\u036f]/g, ""));
}

export function valueForKebab(value: string, allowedValues: string[]): string | null {
  return allowedValues.find(allowed => allowed === value || kebabValue(allowed) === value || kebabWords(allowed) === value) ?? null;
}

export function kebabWords(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1-$2")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function encodedDate(value: string, format: string): string {
  return EPOCH_MILLIS.test(value)
    ? DateTime.fromMillis(Number(value), {zone: QUERY_VALUE_TIME_ZONE}).toFormat(format)
    : value;
}

function decodedDate(value: string, format: string): string {
  const parsed = DateTime.fromFormat(value, format, {zone: QUERY_VALUE_TIME_ZONE});
  return parsed.isValid ? String(parsed.toMillis()) : value;
}

function encodeItem(value: string, spec: QueryValueSpec): string {
  switch (spec.kind) {
    case QueryValueKind.CODE:
      return value.toLowerCase();
    case QueryValueKind.POSTCODE:
      return value.trim().replace(/\s+/g, "-").toLowerCase();
    case QueryValueKind.BOOLEAN:
      return value === "1" ? "true" : value === "0" ? "false" : value.toLowerCase();
    case QueryValueKind.DATE:
      return encodedDate(value, DATE_FORMAT);
    case QueryValueKind.DATE_TIME:
      return encodedDate(value, DATE_TIME_FORMAT);
    case QueryValueKind.NUMBER:
    case QueryValueKind.TEXT:
    case QueryValueKind.VERBATIM:
      return value;
    default:
      return kebabValue(value);
  }
}

function decodeItem(value: string, spec: QueryValueSpec): string {
  switch (spec.kind) {
    case QueryValueKind.CODE:
      return value.toUpperCase();
    case QueryValueKind.POSTCODE:
      return value.replace(/-/g, " ").toUpperCase();
    case QueryValueKind.BOOLEAN:
      return value === "1" ? "true" : value === "0" ? "false" : value;
    case QueryValueKind.DATE:
      return decodedDate(value, DATE_FORMAT);
    case QueryValueKind.DATE_TIME:
      return decodedDate(value, DATE_TIME_FORMAT);
    case QueryValueKind.NUMBER:
    case QueryValueKind.TEXT:
    case QueryValueKind.VERBATIM:
      return value;
    default:
      return spec.values ? valueForKebab(value, spec.values) ?? value : value;
  }
}

function itemsOf(value: QueryValue, separator: string): string[] {
  return (isArray(value) ? value : value.split(separator)).filter(item => !isNil(item) && item !== "");
}

export function encodeQueryValue(value: QueryValue | number | boolean | null | undefined, spec: QueryValueSpec): string | null {
  if (isNil(value) || value === "") {
    return null;
  } else if (spec.list) {
    const raw = isArray(value) ? value.map(String) : String(value);
    const items = itemsOf(raw, isString(raw) && raw.includes(QUERY_LIST_SEPARATOR) ? QUERY_LIST_SEPARATOR : LEGACY_LIST_SEPARATOR);
    const encoded = items.map(item => encodeItem(item, spec)).filter(item => item !== "");
    return encoded.length > 0 ? encoded.join(QUERY_LIST_SEPARATOR) : null;
  } else {
    const encoded = encodeItem(isArray(value) ? value.join(" ") : String(value), spec);
    return encoded === "" ? null : encoded;
  }
}

export function decodeQueryValue(value: string, spec: QueryValueSpec): QueryValue {
  if (spec.list && spec.kind === QueryValueKind.TEXT) {
    return [value];
  } else if (spec.list) {
    const separator = value.includes(QUERY_LIST_SEPARATOR) ? QUERY_LIST_SEPARATOR : LEGACY_LIST_SEPARATOR;
    return itemsOf(value, separator).map(item => decodeItem(item, spec));
  } else {
    return decodeItem(value, spec);
  }
}
