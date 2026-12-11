import { Component, Input } from "@angular/core";
import { SortableTableComponent } from "../sortable-table/sortable-table.component";
import { SortableTableCellDirective } from "../sortable-table/sortable-table-cell.directive";
import { StatusIconComponent } from "../../../pages/admin/status-icon";
import { DisplayTimeWithSecondsPipe } from "../../../pipes/display-time.pipe-with-seconds";
import { DESCENDING } from "../../../models/table-filtering.model";
import { ACTIVITY_LOG_COLUMNS, ActivityLogEntry } from "./activity-log-table.model";

@Component({
  selector: "app-activity-log-table",
  template: `
    <app-sortable-table [rows]="logs" [columns]="columns" defaultSortKey="time" [defaultSortDirection]="DESCENDING"
                        [maxHeight]="maxHeight" [emptyMessage]="emptyMessage" [trackBy]="trackLog">
      <ng-template appSortableTableCell="status" let-log>
        <app-status-icon noLabel [status]="log.status"/>
      </ng-template>
      <ng-template appSortableTableCell="time" let-log>
        <span class="nowrap">{{ log.time | displayTimeWithSeconds }}</span>
      </ng-template>
      <ng-template appSortableTableCell="message" let-log>
        <span class="text-break">{{ log.message }}</span>
      </ng-template>
    </app-sortable-table>
  `,
  imports: [SortableTableComponent, SortableTableCellDirective, StatusIconComponent, DisplayTimeWithSecondsPipe]
})
export class ActivityLogTableComponent {
  @Input() logs: ActivityLogEntry[] = [];
  @Input() maxHeight = "60vh";
  @Input() emptyMessage = "No activity yet";
  protected readonly columns = ACTIVITY_LOG_COLUMNS;
  protected readonly DESCENDING = DESCENDING;
  readonly trackLog = (_index: number, log: ActivityLogEntry) => log.id;
}
