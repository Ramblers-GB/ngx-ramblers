import {AuthService} from "../../../../auth/auth.service";
import { Component, inject, OnDestroy, OnInit } from "@angular/core";
import { ActivatedRoute, Params, RouterLink } from "@angular/router";
import { FontAwesomeModule } from "@fortawesome/angular-fontawesome";
import { faArrowLeft, faCircleExclamation, faPaperPlane, faPenToSquare, faPlus, faSpinner, faTriangleExclamation, faUsers } from "@fortawesome/free-solid-svg-icons";
import { NgxLoggerLevel } from "ngx-logger";
import { Subject } from "rxjs";
import { takeUntil } from "rxjs/operators";
import { EventType, MessageType } from "../../../../models/websocket.model";
import { WebSocketClientService } from "../../../../services/websockets/websocket-client.service";
import { UIDateFormat } from "../../../../models/date-format.model";
import { AdminMembersPath, AdminPath } from "../../../../models/admin-route-paths.model";
import { BrevoCampaignProgress, CampaignAudienceListRow, CampaignDeliveryBreakdownRow } from "../../../../models/brevo-campaign-queue.model";
import { CampaignRecipient, CampaignRecipientRow, MailPerformanceCard, RecipientSortField } from "../../../../models/mail.model";
import { SortableTableComponent } from "../../../../modules/common/sortable-table/sortable-table.component";
import { SortableTableCellDirective } from "../../../../modules/common/sortable-table/sortable-table-cell.directive";
import { SortableTableAlignment, SortableTableColumn } from "../../../../modules/common/sortable-table/sortable-table.model";
import { EmailPreviewComponent } from "../../../../modules/common/email-preview/email-preview.component";
import { PageComponent } from "../../../../page/page.component";
import { DateUtilsService } from "../../../../services/date-utils.service";
import { Logger, LoggerFactory } from "../../../../services/logger-factory.service";
import { MailService } from "../../../../services/mail/mail.service";
import { StringUtilsService } from "../../../../services/string-utils.service";
import { UiActionsService } from "../../../../services/ui-actions.service";
import { StoredValue } from "../../../../models/ui-actions.model";
import { encodedQueryParams, QUERY_DATE, QUERY_NUMBER, QueryParamSpecs, queryEnum, queryValueFrom } from "../../../../functions/query-params";

const CAMPAIGN_EVENT_TYPES = ["delivered", "opened", "clicks", "unsubscribed", "hardBounces", "softBounces"];

export const CAMPAIGN_QUERY_SPECS: QueryParamSpecs = {
  [StoredValue.CAMPAIGN_ID]: QUERY_NUMBER,
  [StoredValue.CAMPAIGN_START_DATE]: QUERY_DATE,
  [StoredValue.CAMPAIGN_END_DATE]: QUERY_DATE,
  [StoredValue.CAMPAIGN_EVENT_TYPE]: queryEnum(CAMPAIGN_EVENT_TYPES)
};


@Component({
  selector: "app-campaign-detail",
  imports: [EmailPreviewComponent, FontAwesomeModule, PageComponent, RouterLink, SortableTableComponent, SortableTableCellDirective],
  template: `
    <app-page [pageTitle]="pageTitle" [showTitle]="false">

      @if (loading) {
        <div class="text-center py-5"><fa-icon [icon]="faSpinner" [animation]="'spin'" size="3x"/></div>
      } @else if (error) {
        <div class="alert alert-danger">{{ error }}</div>
      } @else if (campaign) {
        <div class="d-flex align-items-start justify-content-between mb-3">
          <div>
            <h1 class="mb-1">{{ campaign.subject }}</h1>
            <div class="text-muted campaign-meta-line">
              <span>#{{ campaign.id }}</span>
              @if (campaign.sentDate) {
                <span>Sent {{ formatDateTime(campaign.sentDate) }}</span>
              } @else {
                <span class="text-capitalize">{{ campaign.status }}</span>
              }
            </div>
            @if (campaignDisplayName) {
              <div class="text-muted small mt-1">{{ campaignDisplayName }}</div>
            }
          </div>
          <a [routerLink]="['/' + AdminPath.MAIL_REPORTS]" [queryParams]="backToReportsQueryParams()" class="btn btn-quiet ms-3 text-nowrap campaign-back-button">
            <fa-icon [icon]="faArrowLeft"/> Back
          </a>
        </div>

        @if (campaign.sender?.email || campaign.replyTo) {
          <div class="campaign-detail-meta mb-4">
            @if (campaign.sender?.email) {
              <div>
                <div class="meta-label">From</div>
                <div class="meta-value">{{ senderDisplay }}</div>
              </div>
            }
            @if (campaign.replyTo) {
              <div>
                <div class="meta-label">Reply to</div>
                <div class="meta-value">{{ campaign.replyTo }}</div>
              </div>
            }
          </div>
        }

        <h5 class="section-heading">Campaign performance</h5>
        <div class="performance-grid mb-4">
          @for (card of performanceCards; track card.eventType) {
            <div class="perf-card" [class.selected]="selectedEventType === card.eventType" role="button" [attr.aria-pressed]="selectedEventType === card.eventType" (click)="toggleEventType(card.eventType)">
              <div class="perf-top">
                <span class="perf-value">{{ card.value }}</span>
                <span class="perf-view"><fa-icon [icon]="faUsers"/> View</span>
              </div>
              <div class="perf-label">{{ card.label }}</div>
              <div class="perf-rate-label">{{ card.rateLabel }}</div>
              <div class="perf-rate">{{ card.rate }}</div>
            </div>
          }
        </div>

        @if (selectedEventType) {
          <section class="mb-4">
            <div class="d-flex align-items-center justify-content-between mb-2">
              <h5 class="mb-0">{{ eventSectionTitle }} @if (!loadingRecipients) {<span class="text-muted fw-normal small">({{ recipients.length }})</span>}</h5>
              <button type="button" class="btn btn-sm btn-quiet" (click)="closeRecipients()">
                <fa-icon [icon]="faArrowLeft"/> Back to stats
              </button>
            </div>
            @if (loadingRecipients) {
              <div class="text-center py-4">
                <fa-icon [icon]="faSpinner" [animation]="'spin'" size="2x"/>
                <div class="text-muted small mt-2">{{ recipientsProgressMessage || ("Fetching " + activeEventLabel + " from Brevo…") }}</div>
              </div>
            } @else if (recipientsError) {
              <div class="alert d-flex align-items-start" [class.alert-warning]="recipientsErrorWarning" [class.alert-danger]="!recipientsErrorWarning">
                <fa-icon [icon]="recipientsErrorWarning ? faCircleExclamation : faTriangleExclamation" class="me-2 mt-1"/>
                <div>
                  <strong>{{ recipientsErrorWarning ? "Recipient list not available" : ("Could not load " + activeEventLabel) }}</strong>
                  <div>{{ recipientsError }}</div>
                </div>
              </div>
            } @else if (recipients.length > 0) {
              @if (truncated) {
                <div class="alert alert-warning"><fa-icon [icon]="faTriangleExclamation" class="me-2"/>Showing the first {{ recipients.length }} {{ activeEventLabel }}.</div>
              }
              <app-sortable-table
                [columns]="selectedEventType === 'clicks' ? clickRecipientColumns : recipientColumns"
                [rows]="recipientRows"
                [defaultSortKey]="'subscriberSort'"
                [trackBy]="trackRecipient"
                [emptyMessage]="'No ' + activeEventLabel + ' found for this campaign.'">
                <ng-template [appSortableTableCell]="RecipientSortField.SUBSCRIBER" let-recipient>
                  @if (recipient.membershipNumber) {
                    <a [routerLink]="['/' + adminMembersMemberAdminPath]"
                       [queryParams]="memberAdminQueryParams(recipient.membershipNumber)">
                      @if (recipient.name) {
                        <div class="fw-semibold">{{ recipient.name }}</div>
                      } @else {
                        <div class="fw-semibold">{{ recipient.email }}</div>
                      }
                    </a>
                    @if (recipient.name) {
                      <div class="text-muted small">{{ recipient.email }}</div>
                    }
                    <div class="text-muted small">{{ recipient.membershipNumber }}</div>
                  } @else if (recipient.name) {
                    <div class="fw-semibold">{{ recipient.name }}</div>
                    <div class="text-muted small">{{ recipient.email }}</div>
                  } @else {
                    {{ recipient.email }}
                  }
                </ng-template>
                <ng-template [appSortableTableCell]="RecipientSortField.DATE" let-recipient>
                  <span class="text-nowrap">{{ recipient.date }}</span>
                </ng-template>
                <ng-template [appSortableTableCell]="RecipientSortField.CLICKED" let-recipient>
                  @if (recipient.links?.length) {
                    @for (link of recipient.links; track link) {
                      <div><a [href]="link" target="_blank" rel="noopener noreferrer">{{ linkLabel(link) }}</a></div>
                    }
                  } @else {
                    <span class="text-muted">—</span>
                  }
                </ng-template>
              </app-sortable-table>
            } @else {
              <p class="text-muted">No {{ activeEventLabel }} found for this campaign.</p>
            }
          </section>
        }

        <div class="report-body">
          <div class="ngx-data-table-card report-message">
            <div class="panel-header d-flex align-items-center justify-content-between">
              <span>Message</span>
              @if (campaign.sentDate) {
                <span class="text-muted fw-normal">Sent {{ formatDateTime(campaign.sentDate) }}</span>
              }
            </div>
            <app-email-preview [html]="campaignHtml"/>
          </div>

          <div class="report-stats">
            <div class="ngx-data-table-card">
              <div class="panel-header">Delivery breakdown</div>
              <app-sortable-table
                [flat]="true"
                [columns]="deliveryBreakdownColumns"
                [rows]="deliveryBreakdownRows"
                [trackBy]="trackDeliveryBreakdown">
                <ng-template appSortableTableCell="label" let-row>
                  @if (row.eventType) {
                    <span class="clickable" (click)="toggleEventType(row.eventType)">{{ row.label }}</span>
                  } @else {
                    {{ row.label }}
                  }
                </ng-template>
                <ng-template appSortableTableCell="value" let-row>
                  <span class="fw-semibold">{{ row.value }}</span>
                </ng-template>
              </app-sortable-table>
            </div>

            <div class="ngx-data-table-card">
              <div class="panel-header">Campaign audience</div>
              <app-sortable-table
                [flat]="true"
                [columns]="audienceListColumns"
                [rows]="audienceListRows"
                [trackBy]="trackAudienceList"
                emptyMessage="No lists recorded for this campaign.">
                <ng-template appSortableTableCell="label" let-row>{{ row.label }}</ng-template>
                <ng-template appSortableTableCell="uniqueSubscribers" let-row>
                  <span class="fw-semibold text-nowrap">{{ row.uniqueSubscribers }} contacts</span>
                </ng-template>
              </app-sortable-table>
            </div>

            <div class="ngx-data-table-card">
              <div class="panel-header">Timeline</div>
              <ul class="campaign-timeline">
                @if (campaign.sentDate) {
                  <li>
                    <span class="tl-icon"><fa-icon [icon]="faPaperPlane"/></span>
                    <div><div class="tl-title">Sent</div><div class="tl-date">{{ formatDateTime(campaign.sentDate) }}</div></div>
                  </li>
                }
                <li>
                  <span class="tl-icon"><fa-icon [icon]="faPenToSquare"/></span>
                  <div><div class="tl-title">Last modified</div><div class="tl-date">{{ formatDateTime(campaign.modifiedAt) }}</div></div>
                </li>
                <li>
                  <span class="tl-icon"><fa-icon [icon]="faPlus"/></span>
                  <div><div class="tl-title">Created</div><div class="tl-date">{{ formatDateTime(campaign.createdAt) }}</div></div>
                </li>
              </ul>
            </div>
          </div>
        </div>
      }
    </app-page>
  `,
  styles: [`
    .campaign-meta-line
      display: flex
      flex-wrap: wrap
      gap: 0.5rem
      font-size: 0.95rem

    .campaign-meta-line span:not(:first-child)::before
      content: "•"
      margin-right: 0.5rem
      color: #adb5bd

    .campaign-back-button
      display: inline-flex
      align-items: center
      justify-content: center
      gap: 0.35rem

    .campaign-detail-meta
      display: flex
      flex-wrap: wrap
      gap: 2.5rem

    .meta-label
      font-size: 0.7rem
      text-transform: uppercase
      letter-spacing: 0.04em
      font-weight: 600
      color: #6c757d

    .meta-value
      font-weight: 500
      color: #2d3e33

    .section-heading
      font-weight: 600
      margin-bottom: 0.75rem

    .performance-grid
      display: grid
      gap: 16px
      grid-template-columns: repeat(auto-fit, minmax(180px, 1fr))

    .perf-card
      background: var(--rsm-table-header-bg)
      border: 1px solid rgba(155, 200, 171, 0.4)
      border-radius: 8px
      padding: 1rem 1.1rem
      cursor: pointer
      transition: transform 0.1s, box-shadow 0.1s, border-color 0.1s

    .perf-card:hover
      transform: translateY(-1px)
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1)
      border-color: rgba(29, 111, 66, 0.55)

    .perf-card.selected
      border-color: #2d3e33
      background: linear-gradient(to bottom, rgba(155, 200, 171, 0.5), rgba(155, 200, 171, 0.3))

    .perf-top
      display: flex
      align-items: baseline
      justify-content: space-between
      gap: 0.5rem

    .perf-value
      font-size: 1.9rem
      font-weight: 700
      color: #2d3e33
      line-height: 1

    .perf-view
      display: inline-flex
      align-items: center
      gap: 0.3rem
      font-size: 0.8rem
      font-weight: 600
      color: #1d6f42

    .perf-label
      margin-top: 0.4rem
      font-weight: 600
      color: #2d3e33

    .perf-rate-label
      margin-top: 0.5rem
      font-size: 0.7rem
      text-transform: uppercase
      letter-spacing: 0.04em
      font-weight: 600
      color: #6c757d

    .perf-rate
      font-size: 1.05rem
      font-weight: 600
      color: #495057

    .report-body
      display: grid
      gap: 16px
      grid-template-columns: minmax(0, 1.5fr) minmax(300px, 1fr)
      align-items: start
      margin-top: 0.5rem

    .report-stats
      display: flex
      flex-direction: column
      gap: 16px

    .report-message app-email-preview
      display: block

    @media (max-width: 991px)
      .report-body
        grid-template-columns: 1fr

    .panel-header
      background: var(--rsm-table-header-bg)
      color: #495057
      font-weight: 600
      font-size: 0.85rem
      padding: 12px 16px
      border-bottom: 2px solid rgba(155, 200, 171, 0.4)

    .clickable
      cursor: pointer
      color: #1d6f42

    .clickable:hover
      text-decoration: underline

    .campaign-timeline
      list-style: none
      margin: 0
      padding: 16px

    .campaign-timeline li
      display: flex
      align-items: flex-start
      gap: 0.75rem
      padding-bottom: 1rem
      position: relative

    .campaign-timeline li:not(:last-child)::before
      content: ""
      position: absolute
      left: 13px
      top: 28px
      bottom: 0
      width: 1px
      background: rgba(155, 200, 171, 0.6)

    .tl-icon
      display: inline-flex
      align-items: center
      justify-content: center
      width: 28px
      height: 28px
      border-radius: 50%
      background: rgba(155, 200, 171, 0.3)
      color: #1d6f42
      font-size: 0.75rem
      flex-shrink: 0

    .tl-title
      font-weight: 600
      color: #2d3e33

    .tl-date
      font-size: 0.85rem
      color: #6c757d
  `]
})
export class CampaignDetailComponent implements OnInit, OnDestroy {
  private logger: Logger = inject(LoggerFactory).createLogger("CampaignDetailComponent", NgxLoggerLevel.ERROR);
  private mailService = inject(MailService);
  private dateUtils = inject(DateUtilsService);
  private activatedRoute = inject(ActivatedRoute);
  private uiActions = inject(UiActionsService);
  private stringUtils = inject(StringUtilsService);
  private webSocketClientService = inject(WebSocketClientService);
  private authService = inject(AuthService);
  private destroy$ = new Subject<void>();

  private campaignProgress: BrevoCampaignProgress | null = null;
  protected deliveryBreakdownRows: CampaignDeliveryBreakdownRow[] = [];
  protected audienceListRows: CampaignAudienceListRow[] = [];
  protected campaignHtml: string | null = null;
  protected pageTitle = "Campaign Details";
  protected loading = true;
  protected error: string | null = null;

  protected selectedEventType: string | null = null;
  private recipientList: CampaignRecipient[] = [];
  protected recipientRows: CampaignRecipientRow[] = [];
  protected loadingRecipients = false;
  protected recipientsProgressMessage: string = null;
  protected recipientsError: string = null;
  protected recipientsErrorWarning = false;
  protected truncated = false;
  protected readonly RecipientSortField = RecipientSortField;
  protected readonly recipientColumns: SortableTableColumn<CampaignRecipientRow>[] = [
    {key: RecipientSortField.SUBSCRIBER, label: "Subscriber", sortKey: "subscriberSort"},
    {key: RecipientSortField.DATE, label: "Date", sortKey: "dateSort"}
  ];
  protected readonly clickRecipientColumns: SortableTableColumn<CampaignRecipientRow>[] = [
    ...this.recipientColumns,
    {key: RecipientSortField.CLICKED, label: "Clicked", sortKey: "clickedSort"}
  ];
  protected readonly deliveryBreakdownColumns: SortableTableColumn<CampaignDeliveryBreakdownRow>[] = [
    {key: "label", label: "Status", sortKey: "label"},
    {key: "value", label: "Count", sortKey: "value", align: SortableTableAlignment.RIGHT}
  ];
  protected readonly audienceListColumns: SortableTableColumn<CampaignAudienceListRow>[] = [
    {key: "label", label: "List", sortKey: "labelSort"},
    {key: "uniqueSubscribers", label: "Contacts", sortKey: "uniqueSubscribers", align: SortableTableAlignment.RIGHT}
  ];
  protected readonly trackRecipient = (_index: number, row: CampaignRecipientRow) => row.rowKey;
  protected readonly trackDeliveryBreakdown = (_index: number, row: CampaignDeliveryBreakdownRow) => row.label;
  protected readonly trackAudienceList = (_index: number, row: CampaignAudienceListRow) => row.id;

  private campaignId: number | null = null;
  protected startDate: string | null = null;
  protected endDate: string | null = null;
  protected readonly adminMembersMemberAdminPath = AdminMembersPath.MEMBER_ADMIN;

  protected backToReportsQueryParams(): Params {
    return encodedQueryParams({[StoredValue.CAMPAIGN_START_DATE]: this.startDate, [StoredValue.CAMPAIGN_END_DATE]: this.endDate}, CAMPAIGN_QUERY_SPECS);
  }

  private readonly eventTypes = CAMPAIGN_EVENT_TYPES;

  private readonly eventTypeLabels: Record<string, string> = {
    delivered: "Delivered",
    opened: "Opens",
    clicks: "Clicks",
    unsubscribed: "Unsubscribes",
    hardBounces: "Hard bounces",
    softBounces: "Soft bounces"
  };

  private readonly recipientNouns: Record<string, string> = {
    delivered: "delivered recipients",
    opened: "openers",
    clicks: "clickers",
    unsubscribed: "unsubscribers",
    hardBounces: "hard bounces",
    softBounces: "soft bounces"
  };

  protected readonly faArrowLeft = faArrowLeft;
  protected readonly faSpinner = faSpinner;
  protected readonly faTriangleExclamation = faTriangleExclamation;
  protected readonly faCircleExclamation = faCircleExclamation;
  protected readonly faUsers = faUsers;
  protected readonly faPaperPlane = faPaperPlane;
  protected readonly faPenToSquare = faPenToSquare;
  protected readonly faPlus = faPlus;
  protected readonly AdminPath = AdminPath;

  protected get campaign(): BrevoCampaignProgress | null {
    return this.campaignProgress;
  }

  protected set campaign(campaign: BrevoCampaignProgress | null) {
    this.campaignProgress = campaign;
    this.deliveryBreakdownRows = campaign ? [
      {label: "Sent", value: campaign.sent, eventType: null},
      {label: "Delivered", value: campaign.delivered, eventType: "delivered"},
      {label: "Total opens", value: campaign.viewed, eventType: null},
      {label: "Hard bounces", value: campaign.hardBounces, eventType: "hardBounces"},
      {label: "Soft bounces", value: campaign.softBounces, eventType: "softBounces"},
      {label: "Complaints", value: campaign.complaints, eventType: null},
      {label: "Remaining", value: campaign.remaining, eventType: null}
    ] : [];
    this.audienceListRows = (campaign?.audienceLists ?? []).map(list => {
      const label = `#${list.id} ${list.name}`;
      return {...list, label, labelSort: label.toLowerCase()};
    });
  }

  protected get recipients(): CampaignRecipient[] {
    return this.recipientList;
  }

  protected set recipients(recipients: CampaignRecipient[]) {
    this.recipientList = recipients;
    this.recipientRows = recipients.map((recipient, index) => ({
      ...recipient,
      rowKey: `${recipient.email}-${index}`,
      subscriberSort: (recipient.name || recipient.email || "").toLowerCase(),
      dateSort: this.sortableDate(recipient.date),
      clickedSort: (recipient.links ?? []).join(" ").toLowerCase()
    }));
  }

  get performanceCards(): MailPerformanceCard[] {
    const c = this.campaign;
    if (!c) {
      return [];
    } else {
      return [
        {label: "Delivered", value: c.delivered, rate: this.deliveryRate(), rateLabel: "Delivery rate", eventType: "delivered"},
        {label: "Opens", value: c.uniqueViews, rate: this.openRate(), rateLabel: "Open rate", eventType: "opened"},
        {label: "Clicks", value: c.uniqueClicks, rate: this.clickRate(), rateLabel: "Click-through rate", eventType: "clicks"},
        {label: "Unsubscribes", value: c.unsubscriptions, rate: this.unsubscribeRate(), rateLabel: "Unsubscribe rate", eventType: "unsubscribed"}
      ];
    }
  }

  get senderDisplay(): string {
    const name = this.campaign?.sender?.name?.trim() ?? "";
    const email = this.campaign?.sender?.email?.trim() ?? "";
    if (name && email) {
      return `${name} <${email}>`;
    } else {
      return name || email;
    }
  }

  get eventSectionTitle(): string {
    const label = this.eventTypeLabels[this.selectedEventType ?? ""];
    return label ?? "Recipients";
  }

  get activeEventLabel(): string {
    return this.recipientNouns[this.selectedEventType ?? ""] ?? "recipients";
  }

  get campaignDisplayName(): string {
    const subject = this.campaign?.subject?.trim() ?? "";
    const name = this.campaign?.name?.trim() ?? "";
    if (!name || name.toLowerCase().includes(subject.toLowerCase())) {
      return "";
    } else {
      return name;
    }
  }

  ngOnInit(): void {
    this.webSocketClientService.receiveMessages<any>(MessageType.PROGRESS).pipe(takeUntil(this.destroy$)).subscribe(data => {
      if (data?.campaignId === this.campaignId && data?.type === this.selectedEventType) {
        this.recipientsProgressMessage = data.message || this.recipientsProgressMessage;
      }
    });
    this.webSocketClientService.receiveMessages<any>(MessageType.COMPLETE).pipe(takeUntil(this.destroy$)).subscribe(data => {
      if (data?.campaignId === this.campaignId && data?.type === this.selectedEventType) {
        this.recipients = data.recipients || [];
        this.truncated = !!data.truncated;
        this.recipientsError = null;
        this.recipientsErrorWarning = false;
        this.loadingRecipients = false;
      }
    });
    this.webSocketClientService.receiveMessages<any>(MessageType.ERROR).pipe(takeUntil(this.destroy$)).subscribe(data => {
      if (data?.campaignId === this.campaignId && data?.type === this.selectedEventType) {
        this.recipients = [];
        this.recipientsError = data.message || "Could not load recipients";
        this.recipientsErrorWarning = !!data.warning;
        this.loadingRecipients = false;
      }
    });
    this.activatedRoute.queryParams.pipe(takeUntil(this.destroy$)).subscribe(params => {
      this.startDate = queryValueFrom(params, StoredValue.CAMPAIGN_START_DATE, CAMPAIGN_QUERY_SPECS[StoredValue.CAMPAIGN_START_DATE]);
      this.endDate = queryValueFrom(params, StoredValue.CAMPAIGN_END_DATE, CAMPAIGN_QUERY_SPECS[StoredValue.CAMPAIGN_END_DATE]);
      const campaignId = Number(queryValueFrom(params, StoredValue.CAMPAIGN_ID, CAMPAIGN_QUERY_SPECS[StoredValue.CAMPAIGN_ID]));
      if (!Number.isFinite(campaignId)) {
        this.error = "Invalid campaign ID";
        this.loading = false;
        return;
      }
      const eventType = this.eventTypes.find(candidate => candidate === queryValueFrom(params, StoredValue.CAMPAIGN_EVENT_TYPE, CAMPAIGN_QUERY_SPECS[StoredValue.CAMPAIGN_EVENT_TYPE])) || null;
      const campaignChanged = this.campaignId !== campaignId;
      this.campaignId = campaignId;
      if (campaignChanged) {
        void this.loadCampaign(campaignId);
      }
      this.applyEventTypeFromUrl(eventType);
    });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  protected closeRecipients(): void {
    void this.uiActions.updateQueryValues({[StoredValue.CAMPAIGN_EVENT_TYPE]: null}, CAMPAIGN_QUERY_SPECS);
  }

  protected memberAdminQueryParams(membershipNumber: string): { [key: string]: string } {
    return {[this.stringUtils.kebabCase(StoredValue.MEMBER_ID)]: membershipNumber};
  }

  private applyEventTypeFromUrl(eventType: string | null): void {
    if (eventType !== this.selectedEventType) {
      if (eventType) {
        this.selectedEventType = eventType;
        void this.loadRecipients(eventType);
      } else {
        this.selectedEventType = null;
        this.recipients = [];
        this.truncated = false;
        this.recipientsError = null;
        this.recipientsErrorWarning = false;
        this.loadingRecipients = false;
      }
    }
  }

  private sortableDate(date: string): string {
    const match = /(\d{2})-(\d{2})-(\d{4})\s+(\d{2}):(\d{2}):(\d{2})/.exec(date ?? "");
    if (match) {
      return `${match[3]}${match[2]}${match[1]}${match[4]}${match[5]}${match[6]}`;
    } else {
      return date ?? "";
    }
  }

  protected toggleEventType(eventType: string): void {
    if (this.selectedEventType === eventType) {
      this.closeRecipients();
    } else {
      void this.uiActions.updateQueryValues({[StoredValue.CAMPAIGN_EVENT_TYPE]: eventType}, CAMPAIGN_QUERY_SPECS);
    }
  }

  private async loadRecipients(eventType: string): Promise<void> {
    if (!this.campaignId) return;
    this.loadingRecipients = true;
    this.recipients = [];
    this.truncated = false;
    this.recipientsError = null;
    this.recipientsErrorWarning = false;
    this.recipientsProgressMessage = "Asking Brevo for the recipient export…";
    const campaignId = this.campaignId;
    try {
      await this.webSocketClientService.connect();
      if (this.campaignId === campaignId && this.selectedEventType === eventType) {
        this.webSocketClientService.sendMessage(EventType.CAMPAIGN_RECIPIENT_EXPORT, {campaignId, type: eventType}, this.authService.authToken());
      }
    } catch (error) {
      this.logger.warn("Could not connect for campaign recipients", error);
      if (this.campaignId === campaignId && this.selectedEventType === eventType) {
        this.recipientsError = "Could not connect to load recipients. Try View again.";
        this.recipientsErrorWarning = false;
        this.loadingRecipients = false;
      }
    }
  }

  private async loadCampaign(campaignId: number): Promise<void> {
    this.loading = true;
    this.error = null;
    try {
      this.campaign = await this.mailService.campaignStats(campaignId);
      void this.loadContent(campaignId);
    } catch (error: any) {
      this.logger.warn("Failed to load campaign stats", error);
      this.error = error?.error?.message || error?.message || "Failed to load campaign stats";
    }
    this.loading = false;
  }

  private async loadContent(campaignId: number): Promise<void> {
    try {
      const content = await this.mailService.campaignContent(campaignId);
      this.campaignHtml = content.htmlContent || null;
    } catch (error: any) {
      this.logger.warn("Failed to load campaign content", error);
      this.campaignHtml = null;
    }
  }

  protected linkLabel(url: string): string {
    return url.replace(/^https?:\/\//i, "");
  }

  protected formatDateTime(date: string): string {
    if (date) {
      return this.dateUtils.asString(date, undefined, UIDateFormat.DAY_MONTH_YEAR_ABBREVIATED_TIME);
    } else {
      return "";
    }
  }

  protected deliveryRate(): string {
    return this.percentage(this.campaign?.delivered ?? 0, this.campaign?.sent ?? 0);
  }

  protected openRate(): string {
    return this.percentage(this.campaign?.uniqueViews ?? 0, this.campaign?.delivered ?? 0);
  }

  protected clickRate(): string {
    return this.percentage(this.campaign?.uniqueClicks ?? 0, this.campaign?.delivered ?? 0);
  }

  protected unsubscribeRate(): string {
    return this.percentage(this.campaign?.unsubscriptions ?? 0, this.campaign?.delivered ?? 0);
  }

  private percentage(value: number, total: number): string {
    if (total > 0) {
      return `${parseFloat(((value / total) * 100).toFixed(2))}%`;
    } else {
      return "0%";
    }
  }
}
