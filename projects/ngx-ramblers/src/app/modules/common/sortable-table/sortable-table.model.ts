export enum SortableTableAlignment {
  LEFT = "left",
  CENTER = "center",
  RIGHT = "right"
}

export interface SortableTableColumn<T = any> {
  key: string;
  label: string;
  sortKey?: string;
  align?: SortableTableAlignment;
  cellGetter?: (row: T) => any;
  filterText?: (row: T) => string;
  filterValues?: (row: T) => string[];
  filterSuggestions?: boolean;
  headerClass?: string;
  cellClass?: string;
  width?: string;
  minWidth?: string;
  pinnedEnd?: boolean;
}

export interface SortableTableSortState {
  key: string | null;
  direction: string;
}

export interface SortableTableGroup<T = any> {
  key: string;
  rows: T[];
}

export const MINIMUM_TABLE_HEIGHT_PX = 240;
