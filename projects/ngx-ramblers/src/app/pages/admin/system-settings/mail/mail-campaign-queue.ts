import { Component, inject, Input, OnInit } from "@angular/core";
import { FontAwesomeModule } from "@fortawesome/angular-fontawesome";
import { TooltipDirective } from "ngx-bootstrap/tooltip";
import { faBan, faCircleCheck, faCircleExclamation, faPlay, faRefresh, faSpinner } from "@fortawesome/free-solid-svg-icons";
import {
  BrevoCampaignProgress,
  BrevoCampaignQueueSummary,
  BrevoCompletedCampaignRow
} from "../../../../models/brevo-campaign-queue.model";
import { CampaignCancelConfirmComponent } from "./campaign-cancel-confirm";
import { MailService } from "../../../../services/mail/mail.service";
import { SortableTableComponent } from "../../../../modules/common/sortable-table/sortable-table.component";
import { SortableTableCellDirective } from "../../../../modules/common/sortable-table/sortable-table-cell.directive";
import { SortableTableColumn } from "../../../../modules/common/sortable-table/sortable-table.model";
import { DESCENDING } from "../../../../models/table-filtering.model";

@Component({
  selector: "app-mail-campaign-queue",
  imports: [CampaignCancelConfirmComponent, FontAwesomeModule, SortableTableComponent, SortableTableCellDirective, TooltipDirective],
  template: `
    <div [class.thumbnail-heading-frame]="!embedded" [class.border-top]="embedded" [class.pt-3]="embedded">
      @if (!embedded) {
        <div class="thumbnail-heading">Campaign Daily-Cap Queue</div>
      } @else {
        <h5>Campaign Daily-Cap Queue</h5>
      }
      <p class="text-nowrap">Brevo holds campaign recipients that exceed the daily sending allowance.</p>
      <button type="button" class="btn btn-primary mb-3" [disabled]="busy" (click)="refresh()">
        <fa-icon [icon]="busy ? faSpinner : faRefresh" [animation]="busy ? 'spin' : null"/> Refresh
      </button>
      @if (error) {
        <div class="alert alert-danger d-flex align-items-start">
          <fa-icon [icon]="faCircleExclamation" class="me-2 mt-1"/>
          <div>
            <strong class="d-block">{{ errorTitle }}</strong>
            {{ error }}
          </div>
        </div>
      }
      @if (summary) {
        <div class="row mb-3">
          <div class="col-md-4"><strong>Emails sent today</strong><div>{{ usageValue(summary.emailsSentToday) }}</div></div>
          <div class="col-md-4"><strong>Remaining allowance today</strong><div>{{ usageValue(summary.remainingAllowanceToday) }}</div></div>
          <div class="col-md-4"><strong>Campaigns pending</strong><div>{{ summary.pendingCampaigns.length }}</div></div>
        </div>
        @if (summary.pendingCampaigns.length === 0) {
          <div class="alert alert-success d-flex align-items-start">
            <fa-icon [icon]="faCircleCheck" class="me-2 mt-1"/>
            <div>
              <strong class="d-block">Nothing is waiting</strong>
              No campaigns currently have recipients held by Brevo.
            </div>
          </div>
        } @else {
          <h5>Pending Remainders</h5>
          <app-campaign-cancel-confirm [campaign]="cancelling" [busy]="busy" (confirmed)="cancel($event)" (dismissed)="cancelling = null"/>
          <app-sortable-table [columns]="pendingColumns" [rows]="summary.pendingCampaigns" defaultSortKey="subject"
                              [trackBy]="trackCampaign">
            <ng-template appSortableTableCell="subject" let-campaign>
              <strong>{{ campaign.subject }}</strong><div class="small text-muted">{{ campaign.name }}</div>
            </ng-template>
            <ng-template appSortableTableCell="actions" let-campaign>
              <div class="d-flex gap-2">
                <button type="button" class="btn btn-primary btn-icon" [disabled]="busy" tooltip="Release now"
                        container="body" aria-label="Release now" (click)="release(campaign)"><fa-icon [icon]="faPlay"/></button>
                <button type="button" class="btn btn-danger btn-icon" [disabled]="busy" tooltip="Cancel remainder"
                        container="body" aria-label="Cancel remainder" (click)="cancelling = campaign"><fa-icon [icon]="faBan"/></button>
              </div>
            </ng-template>
          </app-sortable-table>
        }
        <h5 class="mt-4">Completed In The Last 7 Days</h5>
        <app-sortable-table [columns]="completedColumns" [rows]="completedRows" defaultSortKey="completedAt"
                            [defaultSortDirection]="DESCENDING" [trackBy]="trackCampaign"
                            emptyMessage="No completed NGX campaigns were found in the last 7 days.">
          <ng-template appSortableTableCell="subject" let-campaign>
            <strong>{{ campaign.subject }}</strong><div class="small text-muted">{{ campaign.name }}</div>
          </ng-template>
        </app-sortable-table>
      }
    </div>
  `
})
export class MailCampaignQueueComponent implements OnInit {
  private mailService = inject(MailService);
  @Input() embedded = false;
  protected summary: BrevoCampaignQueueSummary | null = null;
  protected completedRows: BrevoCompletedCampaignRow[] = [];
  protected readonly DESCENDING = DESCENDING;
  protected readonly trackCampaign = (_index: number, campaign: BrevoCampaignProgress) => campaign.id;
  protected readonly pendingColumns: SortableTableColumn<BrevoCampaignProgress>[] = [
    {key: "subject", label: "Campaign", sortKey: "subject"},
    {key: "sent", label: "Sent so far", sortKey: "sent", cellGetter: campaign => campaign.sent},
    {key: "remaining", label: "Remaining", sortKey: "remaining", cellGetter: campaign => campaign.remaining},
    {key: "status", label: "Status", sortKey: "status", cellGetter: campaign => campaign.status},
    {key: "actions", label: "Actions"}
  ];
  protected readonly completedColumns: SortableTableColumn<BrevoCompletedCampaignRow>[] = [
    {key: "subject", label: "Campaign", sortKey: "subject"},
    {key: "sent", label: "Sent", sortKey: "sent", cellGetter: campaign => campaign.sent},
    {key: "delivered", label: "Delivered", sortKey: "delivered", cellGetter: campaign => campaign.delivered},
    {key: "status", label: "Status", sortKey: "status", cellGetter: campaign => campaign.status},
    {key: "completedAt", label: "Completed", sortKey: "completedAt", cellGetter: campaign => campaign.completedAt}
  ];
  protected busy = false;
  protected error: string | null = null;
  protected errorTitle = "";
  protected cancelling: BrevoCampaignProgress | null = null;
  protected readonly faRefresh = faRefresh;
  protected readonly faSpinner = faSpinner;
  protected readonly faPlay = faPlay;
  protected readonly faBan = faBan;
  protected readonly faCircleCheck = faCircleCheck;
  protected readonly faCircleExclamation = faCircleExclamation;

  ngOnInit(): void {
    void this.refresh();
  }

  protected async refresh(): Promise<void> {
    this.busy = true;
    this.error = null;
    try {
      this.applySummary(await this.mailService.campaignQueueSummary());
    } catch (error: any) {
      this.showError("The campaign queue could not be loaded", error);
    }
    this.busy = false;
  }

  protected async release(campaign: BrevoCampaignProgress): Promise<void> {
    this.busy = true;
    try {
      this.applySummary(await this.mailService.releaseCampaign(campaign.id));
      this.error = null;
    } catch (error: any) {
      this.showError("The campaign was not released", error);
    }
    this.busy = false;
  }

  protected async cancel(campaign: BrevoCampaignProgress): Promise<void> {
    this.busy = true;
    try {
      this.applySummary(await this.mailService.cancelCampaign(campaign.id));
      this.error = null;
    } catch (error: any) {
      this.showError("The remainder was not cancelled", error);
    }
    this.cancelling = null;
    this.busy = false;
  }

  private applySummary(summary: BrevoCampaignQueueSummary): void {
    this.summary = summary;
    this.completedRows = (summary?.completedCampaigns || []).map(campaign => ({...campaign, completedAt: campaign.sentDate || campaign.modifiedAt}));
  }

  protected usageValue(value: number | null): string {
    return value !== null ? `${value}` : "No daily send limit on this Brevo plan";
  }

  private showError(title: string, error: any): void {
    this.errorTitle = title;
    this.error = this.errorMessage(error);
  }

  private errorMessage(error: any): string {
    return error?.error?.error?.message
      || error?.error?.error?.body?.message
      || error?.error?.message
      || error?.message
      || "Try again in a few minutes.";
  }
}
