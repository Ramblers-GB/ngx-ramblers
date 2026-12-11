import { SortableTableColumn } from "../sortable-table/sortable-table.model";

export interface ActivityLogEntry {
  id: string;
  status: string;
  time: number;
  message: string;
}

export const ACTIVITY_LOG_COLUMNS: SortableTableColumn<ActivityLogEntry>[] = [
  {key: "status", label: "Status", sortKey: "status", cellGetter: log => log.status},
  {key: "time", label: "Time", sortKey: "time", cellGetter: log => log.time},
  {key: "message", label: "Message", sortKey: "message", cellGetter: log => log.message}
];
