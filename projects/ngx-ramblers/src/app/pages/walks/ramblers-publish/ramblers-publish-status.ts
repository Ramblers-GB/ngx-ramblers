import { Component, inject, Input, OnDestroy, OnInit } from "@angular/core";
import { FontAwesomeModule } from "@fortawesome/angular-fontawesome";
import { faCircleCheck, faClock, faCloudArrowUp, faExclamationTriangle } from "@fortawesome/free-solid-svg-icons";
import { NgxLoggerLevel } from "ngx-logger";
import { Subscription } from "rxjs";
import { publishNeedsAttention, publishStatusTitle } from "../../../functions/walks/ramblers-publish-status";
import { NamedEvent, NamedEventType } from "../../../models/broadcast.model";
import { ExtendedGroupEvent } from "../../../models/group-event.model";
import { RamblersPublishQueueStatus, RamblersPublishWalkStatus } from "../../../models/ramblers-publish-queue.model";
import { BroadcastService } from "../../../services/broadcast-service";
import { Logger, LoggerFactory } from "../../../services/logger-factory.service";
import { RamblersPublishQueueService } from "../../../services/walks/ramblers-publish-queue.service";
import { WalkDisplayService } from "../walk-display.service";

@Component({
  selector: "app-ramblers-publish-status",
  imports: [FontAwesomeModule],
  template: `
    @if (status?.automatic && status.entry) {
      @if (needsAttention()) {
        <div class="alert alert-warning mb-3">
          <fa-icon [icon]="faExclamationTriangle"/>
          <strong class="ms-2">{{ title() }}</strong>
          @if (status.entry.problems.length > 0) {
            <ul class="mb-0 mt-1">
              @for (problem of status.entry.problems; track problem) {
                <li>{{ problem }}</li>
              }
            </ul>
          }
        </div>
      } @else {
        <p class="mb-3">
          <fa-icon [icon]="icon()"/>
          <span class="ms-2">{{ title() }}</span>
        </p>
      }
    }`
})
export class RamblersPublishStatusComponent implements OnInit, OnDestroy {
  private logger: Logger = inject(LoggerFactory).createLogger("RamblersPublishStatusComponent", NgxLoggerLevel.ERROR);
  private publishQueueService = inject(RamblersPublishQueueService);
  private display = inject(WalkDisplayService);
  private broadcastService = inject<BroadcastService<ExtendedGroupEvent>>(BroadcastService);
  private subscriptions: Subscription[] = [];
  private currentWalk: ExtendedGroupEvent = null;
  protected status: RamblersPublishWalkStatus = null;
  protected readonly faExclamationTriangle = faExclamationTriangle;

  @Input() set walk(walk: ExtendedGroupEvent) {
    this.currentWalk = walk;
    void this.refresh();
  }

  ngOnInit(): void {
    this.subscriptions.push(this.broadcastService.on(NamedEventType.WALK_SAVED, (event: NamedEvent<ExtendedGroupEvent>) => {
      if (event.data?.id === this.currentWalk?.id) {
        void this.refresh();
      }
    }));
  }

  ngOnDestroy(): void {
    this.subscriptions.forEach(subscription => subscription.unsubscribe());
  }

  needsAttention(): boolean {
    return publishNeedsAttention(this.status.entry);
  }

  title(): string {
    return publishStatusTitle(this.status.entry, this.status.paused);
  }

  icon() {
    switch (this.status.entry.status) {
      case RamblersPublishQueueStatus.PUBLISHED:
        return faCircleCheck;
      case RamblersPublishQueueStatus.UPLOADING:
        return faCloudArrowUp;
      default:
        return faClock;
    }
  }

  private async refresh(): Promise<void> {
    const walk = this.currentWalk;
    const status = walk?.id && this.display.walkPopulationLocal() && this.display.allowEdits(walk)
      ? await this.publishQueueService.walkStatus(walk.id).catch(error => {
        this.logger.warn("publish status could not be read:", error);
        return null;
      })
      : null;
    if (walk === this.currentWalk) {
      this.status = status;
    }
  }
}
