export enum WalksAdminSegment {
  ADD_WALK_SLOTS = "add-walk-slots",
  PROGRAMME = "programme",
  CALENDAR = "calendar",
  MAP = "map",
  EXPORT = "export",
  IMPORT = "import",
  ROUTES = "routes",
  CONFIG = "config",
  EVENT_DATA_MANAGEMENT = "event-data-management",
}

export const WALKS_ADMIN_SEGMENT = "admin";
export const WALKS_LEADER_SEGMENT = "my-walks";
export const WALKS_ADD_WALK_SEGMENT = "add-walk";
export const WALKS_ADD_SEGMENT = "add";
export const WALKS_AREA_FEATURE_SEGMENTS: string[] = [
  WALKS_ADMIN_SEGMENT,
  WALKS_LEADER_SEGMENT,
  WALKS_ADD_WALK_SEGMENT,
  WALKS_ADD_SEGMENT,
  WalksAdminSegment.CALENDAR,
];
export const WALKS_HOW_TO_DOCUMENTATION_URL = "https://www.ngx-ramblers.org.uk/how-to/committee/walks";
export const ROUTES_HOW_TO_IMPORT_URL = "https://www.ngx-ramblers.org.uk/how-to/committee/routes/import-from-os-maps";
export const EXPENSES_HOW_TO_DOCUMENTATION_URL = "https://www.ngx-ramblers.org.uk/how-to/committee/expenses";

export function walksAdminPath(area: string, segment?: WalksAdminSegment): string {
  return [area, WALKS_ADMIN_SEGMENT, segment].filter(item => item).join("/");
}

export function walksLeaderPath(area: string): string {
  return [area, WALKS_LEADER_SEGMENT].filter(item => item).join("/");
}

export function walksFeaturePath(area: string, segment: string): string {
  return [area, segment].filter(item => item).join("/");
}
