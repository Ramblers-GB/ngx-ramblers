import { Component, Input } from "@angular/core";
import { DecimalPipe } from "@angular/common";
import { CloudflareWebAnalyticsBreakdownEntry } from "../../../../models/cloudflare-web-analytics.model";
import { DESCENDING } from "../../../../models/table-filtering.model";
import { SortableTableComponent } from "../../../../modules/common/sortable-table/sortable-table.component";
import { SortableTableCellDirective } from "../../../../modules/common/sortable-table/sortable-table-cell.directive";
import { SortableTableAlignment, SortableTableColumn } from "../../../../modules/common/sortable-table/sortable-table.model";

@Component({
  selector: "app-analytics-breakdown-table",
  imports: [DecimalPipe, SortableTableComponent, SortableTableCellDirective],
  template: `
    <app-sortable-table [columns]="columns" [rows]="rows || []"
                        defaultSortKey="pageViews"
                        [defaultSortDirection]="DESCENDING"
                        [trackBy]="trackRow"
                        emptyMessage="No data.">
      <ng-template appSortableTableCell="key" let-row>
        <span class="text-break">{{ row.key }}</span>
      </ng-template>
      <ng-template appSortableTableCell="pageViews" let-row>{{ row.pageViews | number }}</ng-template>
      <ng-template appSortableTableCell="visits" let-row>{{ row.visits | number }}</ng-template>
    </app-sortable-table>
  `
})
export class AnalyticsBreakdownTable {
  @Input() rows: CloudflareWebAnalyticsBreakdownEntry[] = [];
  @Input() set label(value: string) {
    this.columns = [
      {key: "key", label: value, sortKey: "key"},
      {key: "pageViews", label: "Page views", sortKey: "pageViews", align: SortableTableAlignment.RIGHT},
      {key: "visits", label: "Visits", sortKey: "visits", align: SortableTableAlignment.RIGHT}
    ];
  }

  protected readonly DESCENDING = DESCENDING;
  protected columns: SortableTableColumn<CloudflareWebAnalyticsBreakdownEntry>[] = [];
  protected readonly trackRow = (_index: number, row: CloudflareWebAnalyticsBreakdownEntry) => row.key;
}
