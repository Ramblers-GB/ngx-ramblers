import { Component, inject, OnDestroy, OnInit } from "@angular/core";
import { ActivatedRoute, Router, RouterLink } from "@angular/router";
import { FontAwesomeModule } from "@fortawesome/angular-fontawesome";
import { faCheck, faExclamationTriangle, faGear, faPause, faPlay, faRotate, faRotateRight, faTrash, faXmark } from "@fortawesome/free-solid-svg-icons";
import { TooltipDirective } from "ngx-bootstrap/tooltip";
import { Subscription } from "rxjs";
import { displayDate, displayDateAndTime } from "../../../functions/dates";
import { encodedQueryParams, QUERY_KEBAB, queryEnum, QueryParamSpecs, queryValueFrom } from "../../../functions/query-params";
import { sortDirectionFromParam, sortDirectionParam } from "../../../functions/sort-direction";
import { RAMBLERS_PUBLISH_STATUS_LABELS } from "../../../functions/walks/ramblers-publish-status";
import { AlertTarget } from "../../../models/alert-target.model";
import {
  RamblersPublishQueueEntry,
  RamblersPublishQueueSortField,
  RamblersPublishQueueStatus,
  RamblersPublishQueueSummary
} from "../../../models/ramblers-publish-queue.model";
import { ASCENDING } from "../../../models/table-filtering.model";
import { StoredValue } from "../../../models/ui-actions.model";
import { SortableTableCellDirective } from "../../../modules/common/sortable-table/sortable-table-cell.directive";
import { SortableTableComponent } from "../../../modules/common/sortable-table/sortable-table.component";
import { SortableTableColumn, SortableTableSortState } from "../../../modules/common/sortable-table/sortable-table.model";
import { AlertInstance, NotifierService } from "../../../services/notifier.service";
import { RamblersPublishQueueService } from "../../../services/walks/ramblers-publish-queue.service";
import { WalkDisplayService } from "../walk-display.service";

const QUERY_SPECS: QueryParamSpecs = {
  [StoredValue.PUBLISH_QUEUE_SORT]: queryEnum(RamblersPublishQueueSortField),
  [StoredValue.PUBLISH_QUEUE_SORT_ORDER]: QUERY_KEBAB
};

const REFRESH_MILLIS = 30000;

@Component({
  selector: "app-ramblers-publish-queue",
  imports: [FontAwesomeModule, RouterLink, TooltipDirective, SortableTableComponent, SortableTableCellDirective],
  template: `
    @if (notifyTarget.showAlert) {
      <div class="alert {{notifyTarget.alertClass}}">
        <fa-icon [icon]="notifyTarget.alert.icon"/>
        <strong class="ms-2">{{ notifyTarget.alertTitle }}: </strong>{{ notifyTarget.alertMessage }}
      </div>
    }
    @if (summary && !summary.automatic) {
      <div class="alert alert-warning">
        <fa-icon [icon]="faExclamationTriangle"/>
        <strong class="ms-2">Walks are published manually: </strong>nothing is uploaded from this queue.
        To change this, set Publish to Ramblers in Walk Configuration.
      </div>
    }
    @if (summary?.automatic && summary.taskTurnedOff) {
      <div class="alert alert-warning">
        <fa-icon [icon]="faExclamationTriangle"/>
        <strong class="ms-2">Publishing is turned off: </strong>"Publish walks to Ramblers" has been turned off in Scheduled Tasks, so nothing is uploaded from this queue.
      </div>
    }
    @if (summary?.paused) {
      <div class="alert alert-warning">
        <fa-icon [icon]="faPause"/>
        <strong class="ms-2">Queue paused: </strong>{{ summary.pausedBy ? "by " + summary.pausedBy + ", " : "" }}{{ dateAndTime(summary.pausedAt) }}
      </div>
    }
    <div class="d-flex flex-wrap gap-2 mb-3">
      @if (summary?.automatic || summary?.paused) {
        <button type="button" class="btn btn-primary" [disabled]="busy" (click)="togglePaused()">
          <fa-icon [icon]="summary.paused ? faPlay : faPause"/>
          <span class="ms-2">{{ summary.paused ? "Resume queue" : "Pause queue" }}</span>
        </button>
      }
      <button type="button" class="btn btn-quiet" [disabled]="busy" (click)="refresh()">
        <fa-icon [icon]="faRotate"/>
        <span class="ms-2">Refresh</span>
      </button>
      <a class="btn btn-quiet" [routerLink]="'/' + display.walksArea() + '/admin/config'">
        <fa-icon [icon]="faGear"/>
        <span class="ms-2">Walk Configuration</span>
      </a>
    </div>
    <app-sortable-table [columns]="columns" [rows]="summary?.entries || []"
                        [defaultSortKey]="sortKey" [defaultSortDirection]="sortDirection"
                        [emptyMessage]="summary ? 'No walks in the queue' : 'Loading the queue'"
                        [trackBy]="trackEntry"
                        (sortChange)="sortChanged($event)">
      <ng-template appSortableTableCell="title" let-entry>
        <a [routerLink]="'/' + display.walksArea() + '/' + entry.walkId">{{ entry.title }}</a>
      </ng-template>
      <ng-template appSortableTableCell="status" let-entry>
        <strong>{{ statusLabels[entry.status] }}</strong>
        @for (problem of entry.problems; track problem) {
          <div>{{ problem }}</div>
        }
      </ng-template>
      <ng-template appSortableTableCell="actions" let-entry>
        @if (entry.status !== RamblersPublishQueueStatus.UPLOADING) {
          <div class="d-inline-flex gap-1">
            @if (confirmingRemovalId === entry.id) {
              <button type="button" class="btn btn-danger btn-icon" [disabled]="busy" tooltip="Confirm remove"
                      [attr.aria-label]="'Confirm removing ' + entry.title" (click)="remove(entry)">
                <fa-icon [icon]="faCheck"/>
              </button>
              <button type="button" class="btn btn-quiet btn-icon" [disabled]="busy" tooltip="Keep in queue"
                      [attr.aria-label]="'Keep ' + entry.title + ' in the queue'" (click)="confirmingRemovalId = null">
                <fa-icon [icon]="faXmark"/>
              </button>
            } @else {
              <button type="button" class="btn btn-quiet btn-icon" [disabled]="busy || !summary.automatic" tooltip="Retry now"
                      [attr.aria-label]="'Retry ' + entry.title" (click)="retry(entry)">
                <fa-icon [icon]="faRotateRight"/>
              </button>
              <button type="button" class="btn btn-quiet btn-icon" [disabled]="busy" tooltip="Remove from queue"
                      [attr.aria-label]="'Remove ' + entry.title + ' from the queue'" (click)="confirmingRemovalId = entry.id">
                <fa-icon [icon]="faTrash"/>
              </button>
            }
          </div>
        }
      </ng-template>
    </app-sortable-table>`
})
export class RamblersPublishQueueComponent implements OnInit, OnDestroy {
  private publishQueueService = inject(RamblersPublishQueueService);
  private notifierService = inject(NotifierService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  protected display = inject(WalkDisplayService);
  private notify: AlertInstance;
  private subscriptions: Subscription[] = [];
  private refreshTimer: ReturnType<typeof setInterval> | null = null;
  protected notifyTarget: AlertTarget = {};
  protected summary: RamblersPublishQueueSummary = null;
  protected busy = false;
  protected confirmingRemovalId: string = null;
  protected sortKey: string = RamblersPublishQueueSortField.WALK_DATE;
  protected sortDirection: string = ASCENDING;
  protected readonly statusLabels = RAMBLERS_PUBLISH_STATUS_LABELS;
  protected readonly RamblersPublishQueueStatus = RamblersPublishQueueStatus;
  protected readonly dateAndTime = displayDateAndTime;
  protected readonly faCheck = faCheck;
  protected readonly faExclamationTriangle = faExclamationTriangle;
  protected readonly faGear = faGear;
  protected readonly faPause = faPause;
  protected readonly faPlay = faPlay;
  protected readonly faRotate = faRotate;
  protected readonly faRotateRight = faRotateRight;
  protected readonly faTrash = faTrash;
  protected readonly faXmark = faXmark;
  protected readonly columns: SortableTableColumn<RamblersPublishQueueEntry>[] = [
    {key: "walkDate", label: "Walk date", sortKey: RamblersPublishQueueSortField.WALK_DATE, cellGetter: entry => displayDate(entry.walkDate)},
    {key: "title", label: "Walk", sortKey: RamblersPublishQueueSortField.TITLE},
    {key: "status", label: "Status", sortKey: RamblersPublishQueueSortField.STATUS},
    {key: "dueAt", label: "Next upload", sortKey: RamblersPublishQueueSortField.DUE_AT, cellGetter: entry => entry.status === RamblersPublishQueueStatus.WAITING ? displayDateAndTime(entry.dueAt) : ""},
    {key: "completedAt", label: "Finished", sortKey: RamblersPublishQueueSortField.COMPLETED_AT, cellGetter: entry => entry.completedAt ? displayDateAndTime(entry.completedAt) : ""},
    {key: "savedByName", label: "Saved by", sortKey: RamblersPublishQueueSortField.SAVED_BY, cellGetter: entry => entry.savedByName},
    {key: "actions", label: "Actions"}
  ];
  protected readonly trackEntry = (_index: number, entry: RamblersPublishQueueEntry) => entry.id;

  ngOnInit(): void {
    this.notify = this.notifierService.createAlertInstance(this.notifyTarget);
    this.subscriptions.push(this.route.queryParams.subscribe(params => {
      this.sortKey = queryValueFrom(params, StoredValue.PUBLISH_QUEUE_SORT, QUERY_SPECS[StoredValue.PUBLISH_QUEUE_SORT]) || RamblersPublishQueueSortField.WALK_DATE;
      this.sortDirection = sortDirectionFromParam(queryValueFrom(params, StoredValue.PUBLISH_QUEUE_SORT_ORDER, QUERY_KEBAB), ASCENDING);
    }));
    void this.refresh();
    this.refreshTimer = setInterval(() => {
      if (!this.busy) {
        void this.refresh();
      }
    }, REFRESH_MILLIS);
  }

  ngOnDestroy(): void {
    clearInterval(this.refreshTimer);
    this.subscriptions.forEach(subscription => subscription.unsubscribe());
  }

  refresh(): Promise<void> {
    return this.updateFrom(() => this.publishQueueService.queue());
  }

  togglePaused(): Promise<void> {
    return this.updateFrom(() => this.publishQueueService.pause(!this.summary.paused));
  }

  retry(entry: RamblersPublishQueueEntry): Promise<void> {
    return this.updateFrom(() => this.publishQueueService.retry(entry.id));
  }

  remove(entry: RamblersPublishQueueEntry): Promise<void> {
    return this.updateFrom(() => this.publishQueueService.remove(entry.id));
  }

  sortChanged(sort: SortableTableSortState): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: encodedQueryParams({
        [StoredValue.PUBLISH_QUEUE_SORT]: sort.key,
        [StoredValue.PUBLISH_QUEUE_SORT_ORDER]: sortDirectionParam(sort.direction)
      }, QUERY_SPECS),
      queryParamsHandling: "merge"
    });
  }

  private async updateFrom(request: () => Promise<RamblersPublishQueueSummary>): Promise<void> {
    this.busy = true;
    try {
      this.summary = await request();
      this.confirmingRemovalId = null;
      this.notify.hide();
    } catch (error: any) {
      this.notify.error({title: "Publish queue", message: error?.error?.message || "The queue could not be updated"});
    } finally {
      this.busy = false;
    }
  }
}
