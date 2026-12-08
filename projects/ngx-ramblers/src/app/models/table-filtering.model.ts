import { Member, MemberAuthAudit, MemberBulkLoadUploadedRow, MemberUpdateAuditRow } from "./member.model";

export const DESCENDING = "▼";
export const ASCENDING = "▲";
export const SELECT_ALL = () => true;
export const ALL_MEMBERS_FILTER_TITLE = "All Members";
export const WALK_LEADER_FILTER_TITLE = "Walk Leader";
export const IGNORED_MEMBERS_FILTER_TITLE = "Ignored members";
export const MEMBER_SORT = ["firstName", "lastName"];
export const MEMBER_ADMIN_PAGE_SIZE = 100;
export const NOT_RECEIVED_IN_LAST_RAMBLERS_BULK_LOAD = "Not received in last Ramblers Bulk Load";
export const NO_HEAD_OFFICE_EMAIL_FILTER_TITLE = "No email address from Head office";

export interface TableFilterItem {
  title: string;
  group?: string;
  filter: any;
}

export interface MemberTableFilter<T = Member> {
  sortField?: string;
  query?: any;
  sortFunction?: any;
  reverseSort?: boolean;
  sortDirection?: string;
  availableFilters?: TableFilterItem[];
  selectedFilter?: TableFilterItem;
  results: T[];
}

export interface MemberUpdateAuditTableFilter {
  sortField?: string;
  query?: any;
  sortFunction?: any;
  reverseSort?: boolean;
  sortDirection?: string;
  availableFilters?: TableFilterItem[];
  selectedFilter?: TableFilterItem;
  results: MemberUpdateAuditRow[];
}

export type MemberBulkLoadUploadedTableFilter = MemberTableFilter<MemberBulkLoadUploadedRow>;

export interface MemberAuthAuditTableFilter {
  sortField?: string;
  query?: any;
  sortFunction?: any;
  reverseSort?: boolean;
  sortDirection?: string;
  availableFilters?: TableFilterItem[];
  selectedFilter?: TableFilterItem;
  results: MemberAuthAudit[];
}
