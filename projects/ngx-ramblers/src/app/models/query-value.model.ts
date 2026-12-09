export enum QueryValueKind {
  KEBAB = "kebab",
  TEXT = "text",
  CODE = "code",
  POSTCODE = "postcode",
  NUMBER = "number",
  BOOLEAN = "boolean",
  DATE = "date",
  DATE_TIME = "date-time",
  VERBATIM = "verbatim"
}

export interface QueryValueSpec {
  kind: QueryValueKind;
  list?: boolean;
  values?: string[];
}

export type QueryValue = string | string[];

export const QUERY_LIST_SEPARATOR = "--";
export const QUERY_VALUE_TIME_ZONE = "Europe/London";
export const DEFAULT_QUERY_VALUE_SPEC: QueryValueSpec = {kind: QueryValueKind.KEBAB};
