import { Component, inject, OnDestroy, OnInit } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { ActivatedRoute, Router, RouterLink } from "@angular/router";
import { FontAwesomeModule } from "@fortawesome/angular-fontawesome";
import {
  faBan,
  faCircleCheck,
  faCircleExclamation,
  faEnvelopeOpenText,
  faInbox,
  faPlay,
  faRefresh,
  faSearch,
  faSpinner
} from "@fortawesome/free-solid-svg-icons";
import { isNumber } from "es-toolkit/compat";
import { DateTime } from "luxon";
import { Subject, Subscription } from "rxjs";
import { debounceTime, takeUntil } from "rxjs/operators";
import { DateRange, DateRangeSlider } from "../../../../components/date-range-slider/date-range-slider";
import { BrevoCampaignProgress, BrevoCampaignQueueSummary, MailReportCampaignRow } from "../../../../models/brevo-campaign-queue.model";
import { UIDateFormat } from "../../../../models/date-format.model";
import { AdminPath } from "../../../../models/admin-route-paths.model";
import {
  BrevoEmailPreviewContent,
  BrevoTransactionalAggregatedReport,
  BrevoTransactionalEmailSummary,
  MAIL_TRANSACTIONAL_DELIVERY_STATUS_LABELS,
  MailReportEventFilter,
  MailReportStatTile,
  MailTransactionalDeliveryStatus,
  TransactionalEmailOrigin,
  TransactionalSendActionGroup
} from "../../../../models/mail.model";
import { SortDirection } from "../../../../models/sort.model";
import { StoredValue } from "../../../../models/ui-actions.model";
import { PageComponent } from "../../../../page/page.component";
import { DateUtilsService } from "../../../../services/date-utils.service";
import { MailService } from "../../../../services/mail/mail.service";
import { BrevoContactService } from "../../../../services/mail/brevo-contact.service";
import { StringUtilsService } from "../../../../services/string-utils.service";
import { SystemConfigService } from "../../../../services/system/system-config.service";
import { Logger, LoggerFactory } from "../../../../services/logger-factory.service";
import { NgxLoggerLevel } from "ngx-logger";
import { TooltipDirective } from "ngx-bootstrap/tooltip";
import { SectionToggle } from "../../../../shared/components/section-toggle";
import { DraggableModalComponent } from "../../../../modules/common/draggable-modal/draggable-modal";
import { EmailPreviewComponent } from "../../../../modules/common/email-preview/email-preview.component";
import { groupTransactionalEmailsBySendAction } from "../../../../functions/transactional-send-grouping";
import { isInboxDigestSubject } from "../../../../functions/transactional-email-origin";
import { clampBrevoDayRange } from "../../../../functions/brevo-date-range";
import { brevoEventForMailReport, isBounceMailReportEvent, mailReportEventFromQuery } from "../../../../functions/mail-report-event";
import { mailReportEventForDeliveryStatus } from "../../../../functions/transactional-delivery-status";
import { SortableTableComponent } from "../../../../modules/common/sortable-table/sortable-table.component";
import { SortableTableCellDirective } from "../../../../modules/common/sortable-table/sortable-table-cell.directive";
import { SortableTableAlignment, SortableTableColumn, SortableTableSortState } from "../../../../modules/common/sortable-table/sortable-table.model";
import { ASCENDING, DESCENDING } from "../../../../models/table-filtering.model";
import { encodedQueryParams, QUERY_TEXT, QueryParamSpecs, queryEnum, queryValueFrom } from "../../../../functions/query-params";
import { CAMPAIGN_QUERY_SPECS } from "./campaign-detail";
import { CampaignCancelConfirmComponent } from "./campaign-cancel-confirm";

enum CampaignSortField {
  SUBJECT = "subject",
  SENT = "sent",
  DELIVERED = "delivered",
  VIEWED = "viewed",
  UNIQUE_VIEWS = "unique-views",
  CLICKS = "unique-clicks",
  HARD_BOUNCES = "hard-bounces",
  SOFT_BOUNCES = "soft-bounces",
  UNSUBSCRIPTIONS = "unsubscriptions",
  COMPLAINTS = "complaints",
  SENT_DATE = "sent-date"
}

enum MailReportType {
  CAMPAIGNS = "campaigns",
  TRANSACTIONAL = "transactional"
}

const QUERY_SPECS: QueryParamSpecs = {
  [StoredValue.MAIL_REPORT_TYPE]: queryEnum(MailReportType),
  [StoredValue.FILTER]: QUERY_TEXT,
  [StoredValue.SORT]: queryEnum(CampaignSortField),
  [StoredValue.SORT_ORDER]: queryEnum(SortDirection),
  [StoredValue.EVENT_TYPE]: queryEnum(MailReportEventFilter)
};

@Component({
  selector: "app-mail-reports",
  imports: [CampaignCancelConfirmComponent, DateRangeSlider, DraggableModalComponent, EmailPreviewComponent, FontAwesomeModule, FormsModule, PageComponent, RouterLink, SectionToggle, SortableTableComponent, SortableTableCellDirective, TooltipDirective],
  template: `
    <app-page autoTitle>
      <p>Brevo campaign and transactional email statistics.</p>
      <div class="d-flex flex-wrap align-items-end gap-3 mb-3">
        <div class="form-group">
          <label class="d-block">Type</label>
          <app-section-toggle
            [tabs]="reportTypeLabels"
            [selectedTab]="selectedReportTypeLabel"
            (selectedTabChange)="selectReportTypeByLabel($event)"/>
        </div>
        <div class="form-group">
          <label class="d-block">Range</label>
          <app-section-toggle
            [tabs]="presetLabels"
            [selectedTab]="selectedPresetLabel"
            (selectedTabChange)="selectPresetByLabel($event)"/>
        </div>
        <div class="form-group flex-grow-1">
          <app-date-range-slider
            [minDate]="sliderMinDate"
            [maxDate]="sliderMaxDate"
            [range]="sliderRange"
            (rangeChange)="onRangeChange($event)"/>
        </div>
        <div class="form-group">
          <button type="button" class="btn btn-primary" [disabled]="busy" (click)="refresh()">
            <fa-icon [icon]="busy ? faSpinner : faRefresh" [animation]="busy ? 'spin' : null"/> Refresh
          </button>
        </div>
      </div>
      @if (error) {
        <div class="alert alert-danger d-flex align-items-start">
          <fa-icon [icon]="faCircleExclamation" class="me-2 mt-1"/>
          <div>
            <strong>{{ errorTitle }}</strong>
            <div>{{ error }}</div>
          </div>
        </div>
      }

      @if (reportType === MailReportType.CAMPAIGNS) {
        @if (summary) {
          @if (campaignStatTiles.length > 0) {
            <h5 class="mt-3">Campaign Activity</h5>
            <div class="row mb-3 g-2">
              @for (tile of campaignStatTiles; track tile.key) {
                <div class="col">
                  <div class="stat-tile">
                    <div class="stat-value">{{ tile.value }}</div>
                    <div class="stat-label">{{ tile.label }}</div>
                  </div>
                </div>
              }
            </div>
          }

          @if (summary.pendingCampaigns.length > 0) {
            <h5 class="mt-4">Pending Remainders</h5>
            <app-campaign-cancel-confirm [campaign]="cancelling" [busy]="busy" (confirmed)="cancel($event)" (dismissed)="cancelling = null"/>
            <app-sortable-table
              [columns]="pendingCampaignColumns"
              [rows]="pendingCampaignRows"
              [trackBy]="trackCampaign"
              emptyMessage="No pending remainders">
              <ng-template appSortableTableCell="subject" let-campaign>
                <strong>{{ campaign.subject }}</strong><div class="small text-muted">{{ campaign.name }}</div>
              </ng-template>
              <ng-template appSortableTableCell="sent" let-campaign>{{ campaign.sent }}</ng-template>
              <ng-template appSortableTableCell="remaining" let-campaign>{{ campaign.remaining }}</ng-template>
              <ng-template appSortableTableCell="status" let-campaign>{{ campaign.status }}</ng-template>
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

          <h5 class="mt-4">Completed Campaigns</h5>
          <p class="text-muted">Showing {{ dateRangeLabel }}.</p>
          <div class="row mb-3">
            <div class="col-sm-12">
              <div class="input-group">
                <span class="input-group-text"><fa-icon [icon]="faSearch"/></span>
                <input type="text" class="form-control" [(ngModel)]="searchTerm"
                       (ngModelChange)="updateQueryParams()"
                       placeholder="Filter by campaign name or subject...">
              </div>
            </div>
          </div>
          @if (summary.completedCampaigns.length === 0) {
            <p class="text-muted">No completed {{ groupLongName }} campaigns were found in this period.</p>
          } @else {
            <app-sortable-table
              [columns]="completedCampaignColumns"
              [rows]="completedCampaignRows"
              [defaultSortKey]="completedCampaignSortKey"
              [defaultSortDirection]="completedCampaignSortDirection"
              [trackBy]="trackCampaign"
              (sortChange)="onCompletedCampaignSort($event)"
              (rowSelect)="openCampaignDrillDown($event)"
              emptyMessage="No campaigns match the filter.">
              <ng-template [appSortableTableCell]="CampaignSortField.SUBJECT" let-campaign>
                <strong>{{ campaign.subject }}</strong><div class="small text-muted">{{ campaign.name }}</div>
              </ng-template>
              <ng-template [appSortableTableCell]="CampaignSortField.SENT" let-campaign>{{ campaign.sent }}</ng-template>
              <ng-template [appSortableTableCell]="CampaignSortField.DELIVERED" let-campaign>{{ campaign.delivered }}</ng-template>
              <ng-template [appSortableTableCell]="CampaignSortField.VIEWED" let-campaign>{{ campaign.viewed }}</ng-template>
              <ng-template [appSortableTableCell]="CampaignSortField.UNIQUE_VIEWS" let-campaign>{{ campaign.uniqueViews }}</ng-template>
              <ng-template [appSortableTableCell]="CampaignSortField.CLICKS" let-campaign>{{ campaign.uniqueClicks }}</ng-template>
              <ng-template [appSortableTableCell]="CampaignSortField.HARD_BOUNCES" let-campaign>{{ campaign.hardBounces }}</ng-template>
              <ng-template [appSortableTableCell]="CampaignSortField.SOFT_BOUNCES" let-campaign>{{ campaign.softBounces }}</ng-template>
              <ng-template [appSortableTableCell]="CampaignSortField.UNSUBSCRIPTIONS" let-campaign>{{ campaign.unsubscriptions }}</ng-template>
              <ng-template [appSortableTableCell]="CampaignSortField.COMPLAINTS" let-campaign>{{ campaign.complaints }}</ng-template>
              <ng-template [appSortableTableCell]="CampaignSortField.SENT_DATE" let-campaign>{{ campaign.completedLabel }}</ng-template>
            </app-sortable-table>
          }
        }
      }

      @if (reportType === MailReportType.TRANSACTIONAL) {
        @if (transactionalStatTiles.length > 0) {
          <h5 class="mt-3">Transactional Email Activity</h5>
          <p class="text-muted small mb-2">Includes list-subset sends, login mail, and inbox replies. Click a count to see who it applies to.</p>
          <div class="row mb-3 g-2">
            @for (tile of transactionalStatTiles; track tile.key) {
              <div class="col clickable" (click)="selectTransactionalEvent(tile.eventType || MailReportEventFilter.SENT)" role="button"
                   [title]="'Show ' + tile.label">
                <div class="stat-tile" [class.selected]="selectedTransactionalEvent === (tile.eventType || MailReportEventFilter.SENT)">
                  <div class="stat-value">{{ tile.value }}</div>
                  <div class="stat-label">{{ tile.label }}</div>
                </div>
              </div>
            }
          </div>
          @if (selectedTransactionalEvent === MailReportEventFilter.SENT) {
            <section class="mb-4">
              <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2">
                <h5 class="mb-0">Who was sent mail
                  <span class="text-muted fw-normal small">({{ sendActionSummaryLabel }})</span>
                </h5>
                <div class="d-flex align-items-center gap-3">
                  @if (hiddenInboxDigestCount > 0 || showInboxDigests) {
                    <div class="form-check mb-0">
                      <input class="form-check-input" type="checkbox" id="show-inbox-digests"
                             [ngModel]="showInboxDigests" (ngModelChange)="onShowInboxDigestsChange($event)">
                      <label class="form-check-label small" for="show-inbox-digests">
                        Show inbox digests
                        @if (hiddenInboxDigestCount > 0 && !showInboxDigests) {
                          <span class="text-muted">({{ hiddenInboxDigestCount }} hidden)</span>
                        }
                      </label>
                    </div>
                  }
                  @if (loadingTransactionalEmails) {
                    <span class="text-muted small"><fa-icon [icon]="faSpinner" [animation]="'spin'"/> Loading</span>
                  }
                </div>
              </div>
              @if (deliveryResultsIncomplete && !loadingTransactionalEmails) {
                <div class="alert alert-warning d-flex align-items-start">
                  <fa-icon [icon]="faCircleExclamation" class="me-2 mt-1"/>
                  <div>
                    <strong>Some delivery results are missing</strong>
                    <div>There is too much mail in this period to check it all. Choose a shorter date range to see every result.</div>
                  </div>
                </div>
              }
              @if (visibleTransactionalSendGroups.length > 0) {
                @for (group of visibleTransactionalSendGroups; track group.id) {
                  <div class="send-action-card mb-3">
                    <div class="send-action-header" (click)="toggleSendActionGroup(group.id)" role="button">
                      <div class="send-action-title">
                        <strong>{{ group.subjectStem }}</strong>
                        <div class="small text-muted">
                          <span [class]="'origin-badge origin-' + group.origin">{{ group.originLabel }}</span>
                          · {{ stringUtils.pluraliseWithCount(group.recipients.length, "recipient") }}
                          · {{ formatDateTime(group.sentAt) }}
                          @if (group.from) {
                            · from {{ group.from }}
                          }
                        </div>
                      </div>
                      <span class="small text-muted">{{ expandedSendActionIds.has(group.id) ? "Hide" : "Show" }}</span>
                    </div>
                    @if (expandedSendActionIds.has(group.id)) {
                      <div class="send-action-recipients">
                        <app-sortable-table
                          [flat]="true"
                          [fixedLayout]="true"
                          [columns]="sendRecipientColumns"
                          [rows]="group.recipients"
                          [defaultSortKey]="'when'"
                          [defaultSortDirection]="DESCENDING"
                          [trackBy]="trackSendRecipient"
                          emptyMessage="No recipients in this send.">
                          <ng-template appSortableTableCell="recipient" let-row>
                            <span [title]="row.email">{{ row.email }}</span>
                          </ng-template>
                          <ng-template appSortableTableCell="subject" let-row>
                            <span [title]="row.subject">{{ row.subject }}</span>
                          </ng-template>
                          <ng-template appSortableTableCell="when" let-row>
                            <span class="text-nowrap">{{ formatDateTime(row.date) }}</span>
                          </ng-template>
                          <ng-template appSortableTableCell="status" let-row>
                            <div class="d-flex align-items-center justify-content-end gap-2">
                              <button type="button" class="btn btn-icon btn-quiet"
                                      (click)="openEmailPreview(row); $event.stopPropagation()"
                                      [disabled]="previewLoadingKey === previewKey(row)"
                                      tooltip="View email"
                                      aria-label="View email">
                                <fa-icon [icon]="previewLoadingKey === previewKey(row) ? faSpinner : faEnvelopeOpenText"
                                         [animation]="previewLoadingKey === previewKey(row) ? 'spin' : null"/>
                              </button>
                              @if (row.threadId) {
                                <a class="btn btn-icon btn-quiet"
                                   [routerLink]="['/' + AdminPath.INBOX]"
                                   [queryParams]="inboxThreadQueryParams(row.threadId)"
                                   (click)="$event.stopPropagation()"
                                   tooltip="Open in inbox"
                                   aria-label="Open in inbox">
                                  <fa-icon [icon]="faInbox"/>
                                </a>
                              }
                              <button type="button" class="btn btn-icon btn-quiet"
                                      (click)="openTransactionalStatus(row); $event.stopPropagation()"
                                      [tooltip]="deliveryStatusTooltip(row)"
                                      [attr.aria-label]="deliveryStatusTooltip(row)">
                                <fa-icon [icon]="deliveryStatusIcon(row)"
                                         [class]="'delivery-status-' + deliveryStatusFor(row)"/>
                              </button>
                            </div>
                          </ng-template>
                        </app-sortable-table>
                      </div>
                    }
                  </div>
                }
              } @else if (!loadingTransactionalEmails) {
                <p class="text-muted">
                  @if (hiddenInboxDigestCount > 0 && !showInboxDigests) {
                    Only inbox digests were found in this period. Turn on <strong>Show inbox digests</strong> to list them.
                  } @else {
                    No transactional recipient records were found in this period.
                  }
                </p>
              }
            </section>
          }
          @if (selectedTransactionalEvent && selectedTransactionalEvent !== MailReportEventFilter.SENT) {
            <section class="mb-4">
              <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2">
                <h5 class="mb-0">{{ transactionalEventHeading }}
                  <span class="text-muted fw-normal small">({{ transactionalEventSummaryLabel }})</span>
                </h5>
                @if (loadingTransactionalEmails) {
                  <span class="text-muted small"><fa-icon [icon]="faSpinner" [animation]="'spin'"/> Loading</span>
                }
              </div>
              @if (!loadingTransactionalEmails) {
                <app-sortable-table
                  [columns]="transactionalEventColumns"
                  [rows]="transactionalEventRows"
                  [defaultSortKey]="transactionalEventSortKey"
                  [defaultSortDirection]="transactionalEventSortDirection"
                  [trackBy]="trackTransactionalEvent"
                  (sortChange)="onTransactionalEventSort($event)"
                  [emptyMessage]="transactionalEventEmptyMessage">
                  <ng-template appSortableTableCell="recipient" let-row>
                    <span [title]="row.email">{{ row.email }}</span>
                  </ng-template>
                  <ng-template appSortableTableCell="subject" let-row>
                    <span [title]="row.subject">{{ row.subject }}</span>
                  </ng-template>
                  <ng-template appSortableTableCell="diagnostic" let-row>
                    @if (row.bounceExplanation || row.reason) {
                      <div>
                        @if (row.bounceExplanation) {
                          <div>{{ row.bounceExplanation }}</div>
                        }
                        @if (row.reason) {
                          <div class="text-muted small" [title]="row.reason">{{ row.reason }}</div>
                        }
                      </div>
                    } @else {
                      <span class="text-muted">No diagnostic in NGX</span>
                    }
                  </ng-template>
                  <ng-template appSortableTableCell="when" let-row>
                    <span class="text-nowrap">{{ formatDateTime(row.date) }}</span>
                  </ng-template>
                </app-sortable-table>
              }
            </section>
          }
        } @else if (!busy) {
          <p class="text-muted mt-3">No transactional email activity was found in this period.</p>
        }
      }

      <app-draggable-modal [open]="!!emailPreview" contentWidth="min(920px, 95vw)" (closed)="closeEmailPreview()">
        <div modalTitle>
          <div class="text-truncate"
               [title]="emailPreview?.content?.subject || emailPreview?.summary?.subject || ''">
            <fa-icon [icon]="faEnvelopeOpenText" class="me-2"/>
            {{ emailPreview?.content?.subject || emailPreview?.summary?.subject }}
          </div>
          @if (emailPreview) {
            <div class="small text-white-50 text-truncate">
              To {{ emailPreview.summary.email }}
              · {{ formatDateTime(emailPreview.content?.date || emailPreview.summary.date) }}
            </div>
          }
        </div>
        <div modalBody>
          @if (emailPreview?.loading) {
            <div class="text-muted"><fa-icon [icon]="faSpinner" [animation]="'spin'"/> Loading email content…</div>
          } @else if (emailPreview?.error) {
            <div class="alert alert-warning d-flex align-items-start mb-0">
              <fa-icon [icon]="faCircleExclamation" class="me-2 mt-1"/>
              <div>
                <strong class="d-block">This email could not be shown</strong>
                {{ emailPreview.error }}
              </div>
            </div>
          } @else if (emailPreview?.content?.body) {
            <app-email-preview [html]="emailPreview.content.body"/>
          } @else {
            <div class="text-muted">No HTML body is available for this email.</div>
          }
        </div>
        @if (emailPreview?.summary?.threadId) {
          <a modalFooter class="btn btn-primary"
             [routerLink]="['/' + AdminPath.INBOX]"
             [queryParams]="inboxThreadQueryParams(emailPreview.summary.threadId)"
             (click)="closeEmailPreview()">
            <fa-icon [icon]="faInbox" class="me-2"/>Open in inbox
          </a>
        }
      </app-draggable-modal>
    </app-page>
  `,
  styles: [`
    .stat-tile
      background: var(--rsm-table-header-bg)
      border: 1px solid rgba(155, 200, 171, 0.4)
      border-radius: 8px
      padding: 0.75rem 0.5rem
      text-align: center
      min-width: 80px
      height: 100%
      display: flex
      flex-direction: column
      align-items: center
      justify-content: center
      gap: 0.15rem

    .col.clickable .stat-tile
      cursor: pointer
      border-color: rgba(29, 111, 66, 0.55)

    .col.clickable .stat-tile:hover
      transform: translateY(-1px)
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1)

    .stat-tile.selected
      border-color: #2d3e33
      background: linear-gradient(to bottom, rgba(155, 200, 171, 0.5), rgba(155, 200, 171, 0.3))

    .stat-label
      font-size: 0.7rem
      color: #495057
      text-transform: uppercase
      letter-spacing: 0.04em
      font-weight: 600
      line-height: 1.2

    .stat-value
      font-size: 1.35rem
      font-weight: 700
      color: #2d3e33
      line-height: 1.1

    .send-action-card
      border: 1px solid rgba(155, 200, 171, 0.45)
      border-radius: 8px
      overflow: hidden
      background: var(--rsm-table-header-bg, #f4f8f5)

    .send-action-header
      display: flex
      align-items: center
      justify-content: space-between
      gap: 1rem
      padding: 0.75rem 1rem
      cursor: pointer

    .send-action-header:hover
      background: rgba(155, 200, 171, 0.25)

    .send-action-title
      min-width: 0

    .origin-badge
      display: inline-block
      font-weight: 600
      border-radius: 999px
      padding: 0.12rem 0.6rem
      margin-right: 0.15rem
      border: 1px solid transparent
      line-height: 1.3

    .origin-badge.origin-inbox-reply
      color: #2d3e33
      background: rgba(155, 200, 171, 0.55)
      border-color: rgba(99, 134, 110, 0.45)

    .origin-badge.origin-composer
      color: #5c4200
      background: rgba(249, 177, 4, 0.3)
      border-color: rgba(211, 150, 3, 0.45)

    .origin-badge.origin-system
      color: #7a3418
      background: rgba(240, 128, 80, 0.28)
      border-color: rgba(240, 128, 80, 0.5)

    .origin-badge.origin-outbound
      color: #404141
      background: rgba(64, 65, 65, 0.1)
      border-color: rgba(64, 65, 65, 0.22)

    .origin-badge.origin-inbox-digest
      color: #495057
      background: rgba(222, 226, 230, 0.85)
      border-color: rgba(108, 117, 125, 0.4)

    .send-action-recipients
      border-radius: 0
      border-left: none
      border-right: none
      border-bottom: none

    .send-action-recipients table.sortable-table
      table-layout: fixed
      width: 100%

    .send-action-recipients table.sortable-table th,
    .send-action-recipients table.sortable-table td
      overflow: hidden
      text-overflow: ellipsis
      white-space: nowrap

    .send-action-recipients table.sortable-table td.send-row-actions
      overflow: visible
      white-space: nowrap

    .delivery-status
      font-weight: 600
      white-space: nowrap

    .delivery-status-delivered
      color: #2d6a4f

    .delivery-status-sent
      color: #495057

    .delivery-status-soft-bounce
      color: #9a6700

    .delivery-status-hard-bounce,
    .delivery-status-blocked
      color: #9b2226

    .sent-cell
      display: flex
      align-items: center
      justify-content: space-between
      gap: 0.5rem

    .sent-when
      min-width: 0
      overflow: hidden
      text-overflow: ellipsis

    .action-buttons
      display: inline-flex
      align-items: center
      flex: 0 0 auto
      gap: 0.25rem

    .action-icon-btn
      width: 2rem
      height: 2rem
      min-width: 2rem
      min-height: 2rem
      padding: 0
      display: inline-flex
      align-items: center
      justify-content: center
      line-height: 1
      flex: 0 0 auto

  `]
})
export class MailReportsComponent implements OnInit, OnDestroy {
  private logger: Logger = inject(LoggerFactory).createLogger("MailReportsComponent", NgxLoggerLevel.ERROR);
  private mailService = inject(MailService);
  private brevoContactService = inject(BrevoContactService);
  private dateUtils = inject(DateUtilsService);
  protected stringUtils = inject(StringUtilsService);
  private activatedRoute = inject(ActivatedRoute);
  private router = inject(Router);
  private systemConfigService = inject(SystemConfigService);
  private subscriptions: Subscription[] = [];
  private destroy$ = new Subject<void>();
  private rangeChangeSubject = new Subject<{startDate: string; endDate: string}>();
  private transactionalEmailLoad = {id: 0};
  private campaignQueueSummary: BrevoCampaignQueueSummary | null = null;
  protected cancelling: BrevoCampaignProgress | null = null;
  private campaignSearchTerm = "";
  protected pendingCampaignRows: MailReportCampaignRow[] = [];
  protected completedCampaignRows: MailReportCampaignRow[] = [];
  protected transactionalStats: BrevoTransactionalAggregatedReport | null = null;
  protected transactionalEmails: BrevoTransactionalEmailSummary[] = [];
  protected transactionalSendGroups: TransactionalSendActionGroup[] = [];
  protected transactionalEventRows: BrevoTransactionalEmailSummary[] = [];
  protected expandedSendActionIds = new Set<string>();
  protected selectedTransactionalEvent: MailReportEventFilter | null = MailReportEventFilter.SENT;
  protected readonly MailReportEventFilter = MailReportEventFilter;
  protected readonly MailTransactionalDeliveryStatus = MailTransactionalDeliveryStatus;
  protected transactionalEventSortKey = "when";
  protected transactionalEventSortDirection = DESCENDING;
  protected showInboxDigests = false;
  protected loadingTransactionalEmails = false;
  protected deliveryResultsIncomplete = false;
  protected previewLoadingKey: string | null = null;
  protected emailPreview: {
    summary: BrevoTransactionalEmailSummary;
    loading: boolean;
    error: string | null;
    content: BrevoEmailPreviewContent | null;
  } | null = null;
  protected busy = false;
  protected error: string | null = null;
  protected errorTitle = "";
  protected readonly AdminPath = AdminPath;
  protected readonly StoredValue = StoredValue;
  protected dateRangeLabel = "";
  protected sortField: CampaignSortField | undefined;
  protected sortDirection: SortDirection = SortDirection.DESC;
  protected completedCampaignSortKey = "completedSort";
  protected completedCampaignSortDirection = DESCENDING;
  protected groupLongName = "";

  protected sliderMinDate: DateTime;
  protected sliderMaxDate: DateTime;
  protected sliderRange: DateRange;
  protected fromDate: DateTime;
  protected toDate: DateTime;

  protected readonly presets = [
    {label: "7d", days: 7},
    {label: "30d", days: 30},
    {label: "90d", days: 90}
  ];
  protected selectedPresetLabel: string;
  protected readonly presetLabels: string[];
  protected readonly CUSTOM_LABEL = "Custom";

  protected reportType: MailReportType = MailReportType.TRANSACTIONAL;
  protected readonly MailReportType = MailReportType;
  protected readonly reportTypeOptions = [
    {label: "Campaigns", value: MailReportType.CAMPAIGNS},
    {label: "Transactional", value: MailReportType.TRANSACTIONAL}
  ];
  protected readonly reportTypeLabels = this.reportTypeOptions.map(option => option.label);
  protected selectedReportTypeLabel = this.reportTypeOptions[1].label;

  protected readonly CampaignSortField = CampaignSortField;
  protected readonly SortDirection = SortDirection;
  protected readonly faRefresh = faRefresh;
  protected readonly faSpinner = faSpinner;
  protected readonly faPlay = faPlay;
  protected readonly faBan = faBan;
  protected readonly faSearch = faSearch;
  protected readonly faEnvelopeOpenText = faEnvelopeOpenText;
  protected readonly faInbox = faInbox;
  protected readonly faCircleExclamation = faCircleExclamation;
  protected readonly faCircleCheck = faCircleCheck;
  protected readonly DESCENDING = DESCENDING;
  protected readonly trackCampaign = (_index: number, campaign: MailReportCampaignRow) => campaign.id;
  protected readonly pendingCampaignColumns: SortableTableColumn<MailReportCampaignRow>[] = [
    {key: "subject", label: "Campaign", sortKey: "subjectSort"},
    {key: "sent", label: "Sent so far", sortKey: "sent"},
    {key: "remaining", label: "Remaining", sortKey: "remaining"},
    {key: "status", label: "Status", sortKey: "status"},
    {key: "actions", label: "Actions"}
  ];
  protected readonly completedCampaignColumns: SortableTableColumn<MailReportCampaignRow>[] = [
    {key: CampaignSortField.SUBJECT, label: "Campaign", sortKey: "subjectSort"},
    {key: CampaignSortField.SENT, label: "Sent", sortKey: "sent"},
    {key: CampaignSortField.DELIVERED, label: "Delivered", sortKey: "delivered"},
    {key: CampaignSortField.VIEWED, label: "Opens", sortKey: "viewed"},
    {key: CampaignSortField.UNIQUE_VIEWS, label: "Unique Opens", sortKey: "uniqueViews"},
    {key: CampaignSortField.CLICKS, label: "Clicks", sortKey: "uniqueClicks"},
    {key: CampaignSortField.HARD_BOUNCES, label: "Hard Bounces", sortKey: "hardBounces"},
    {key: CampaignSortField.SOFT_BOUNCES, label: "Soft Bounces", sortKey: "softBounces"},
    {key: CampaignSortField.UNSUBSCRIPTIONS, label: "Unsubs", sortKey: "unsubscriptions"},
    {key: CampaignSortField.COMPLAINTS, label: "Complaints", sortKey: "complaints"},
    {key: CampaignSortField.SENT_DATE, label: "Completed", sortKey: "completedSort"}
  ];
  protected readonly sendRecipientColumns: SortableTableColumn<BrevoTransactionalEmailSummary>[] = [
    {key: "recipient", label: "Recipient", sortKey: "recipient", cellGetter: row => row.email, width: "26%"},
    {key: "subject", label: "Personalised subject", sortKey: "subject", cellGetter: row => row.subject || "", width: "40%"},
    {key: "when", label: "Sent", sortKey: "when", cellGetter: row => row.date || "", width: "18%"},
    {
      key: "status",
      label: "Status",
      sortKey: "status",
      cellGetter: row => this.deliveryStatusLabel(row),
      width: "12rem",
      align: SortableTableAlignment.RIGHT,
      cellClass: "send-row-actions"
    }
  ];

  constructor() {
    const todayUtc = this.dateUtils.dateTimeNow().toUTC().toISODate()
      || this.dateUtils.dateTimeNow().toFormat(UIDateFormat.YEAR_MONTH_DAY_WITH_DASHES);
    this.sliderMaxDate = this.dateUtils.asDateTime(todayUtc).startOf("day");
    this.sliderMinDate = this.sliderMaxDate.minus({days: 89});
    this.selectedPresetLabel = this.presets[1].label;
    this.presetLabels = [...this.presets.map(p => p.label), this.CUSTOM_LABEL];
    this.applyPreset(this.presets[1]);
  }

  protected get summary(): BrevoCampaignQueueSummary | null {
    return this.campaignQueueSummary;
  }

  protected set summary(summary: BrevoCampaignQueueSummary | null) {
    this.campaignQueueSummary = summary;
    this.pendingCampaignRows = (summary?.pendingCampaigns ?? []).map(campaign => this.campaignRow(campaign));
    this.refreshCompletedCampaignRows();
  }

  protected get searchTerm(): string {
    return this.campaignSearchTerm;
  }

  protected set searchTerm(searchTerm: string) {
    this.campaignSearchTerm = searchTerm;
    this.refreshCompletedCampaignRows();
  }

  private refreshCompletedCampaignRows(): void {
    const term = this.campaignSearchTerm.toLowerCase();
    this.completedCampaignRows = (this.campaignQueueSummary?.completedCampaigns ?? [])
      .filter(campaign => !term || campaign.subject.toLowerCase().includes(term) || campaign.name.toLowerCase().includes(term))
      .map(campaign => this.campaignRow(campaign));
  }

  private campaignRow(campaign: BrevoCampaignProgress): MailReportCampaignRow {
    const completed = campaign.sentDate || campaign.modifiedAt || "";
    return {
      ...campaign,
      subjectSort: (campaign.subject || "").toLowerCase(),
      completedSort: completed,
      completedLabel: this.formatDateTime(completed)
    };
  }

  private applyCompletedCampaignSort(): void {
    this.completedCampaignSortKey = this.completedCampaignColumns.find(column => column.key === this.sortField)?.sortKey || "completedSort";
    this.completedCampaignSortDirection = this.sortDirection === SortDirection.ASC ? ASCENDING : DESCENDING;
  }

  ngOnInit(): void {
    this.subscriptions.push(this.systemConfigService.events().subscribe(config => {
      this.groupLongName = config?.group?.longName || "";
    }));
    this.activatedRoute.queryParams.pipe(takeUntil(this.destroy$)).subscribe(params => {
      this.searchTerm = queryValueFrom(params, StoredValue.FILTER, QUERY_SPECS[StoredValue.FILTER]) || "";
      const reportTypeParam = queryValueFrom(params, StoredValue.MAIL_REPORT_TYPE, QUERY_SPECS[StoredValue.MAIL_REPORT_TYPE]);
      const matchedType = this.reportTypeOptions.find(option => option.value === reportTypeParam);
      if (matchedType) {
        this.reportType = matchedType.value;
        this.selectedReportTypeLabel = matchedType.label;
      } else {
        this.reportType = MailReportType.TRANSACTIONAL;
        this.selectedReportTypeLabel = this.reportTypeOptions[1].label;
      }
      const sortParam = queryValueFrom(params, StoredValue.SORT, QUERY_SPECS[StoredValue.SORT]);
      if (sortParam) {
        this.sortField = sortParam as CampaignSortField;
        this.sortDirection = queryValueFrom(params, StoredValue.SORT_ORDER, QUERY_SPECS[StoredValue.SORT_ORDER]) === SortDirection.ASC ? SortDirection.ASC : SortDirection.DESC;
      } else {
        this.sortField = CampaignSortField.SENT_DATE;
        this.sortDirection = SortDirection.DESC;
        this.applyDefaultSortToUrl();
      }
      this.applyCompletedCampaignSort();
      const eventFilter = mailReportEventFromQuery(queryValueFrom(params, StoredValue.EVENT_TYPE, QUERY_SPECS[StoredValue.EVENT_TYPE]));
      if (eventFilter) {
        this.selectedTransactionalEvent = eventFilter;
      } else if (this.reportType === MailReportType.TRANSACTIONAL) {
        this.selectedTransactionalEvent = MailReportEventFilter.SENT;
      }
    });
    this.rangeChangeSubject.pipe(
      debounceTime(300),
      takeUntil(this.destroy$)
    ).subscribe(range => {
      void this.loadActiveReport(range.startDate, range.endDate);
    });
    this.setDateRangeLabel(this.fromDate, this.toDate);
    void this.loadActiveReport(this.formattedRangeStart(), this.formattedRangeEnd());
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    this.subscriptions.forEach(s => s.unsubscribe());
  }

  protected selectPresetByLabel(label: string): void {
    const preset = this.presets.find(candidate => candidate.label === label);
    if (preset) {
      this.selectedPresetLabel = preset.label;
      this.applyPreset(preset);
      this.emitRange();
    } else {
      this.selectedPresetLabel = this.presetLabelForRange(this.sliderRange);
    }
  }

  protected selectReportTypeByLabel(label: string): void {
    const matched = this.reportTypeOptions.find(option => option.label === label);
    if (matched && matched.value !== this.reportType) {
      this.reportType = matched.value;
      this.selectedReportTypeLabel = matched.label;
      this.closeEmailPreview();
      this.updateQueryParams();
      void this.loadActiveReport(this.formattedRangeStart(), this.formattedRangeEnd());
    } else if (matched) {
      this.selectedReportTypeLabel = matched.label;
    } else {
      this.selectedReportTypeLabel = this.reportTypeOptions.find(option => option.value === this.reportType)?.label
        || this.reportTypeOptions[1].label;
    }
  }

  protected onRangeChange(range: DateRange): void {
    this.selectedPresetLabel = this.presetLabelForRange(range);
    this.fromDate = this.dateUtils.asDateTime(range.from);
    this.toDate = this.dateUtils.asDateTime(range.to);
    this.sliderRange = range;
    this.setDateRangeLabel(this.fromDate, this.toDate);
    this.emitRange();
  }

  protected async refresh(): Promise<void> {
    this.setDateRangeLabel(this.fromDate, this.toDate);
    await this.loadActiveReport(this.formattedRangeStart(), this.formattedRangeEnd());
  }

  protected onCompletedCampaignSort(state: SortableTableSortState): void {
    const field = this.completedCampaignColumns.find(column => column.sortKey === state.key)?.key as CampaignSortField | undefined;
    if (field) {
      this.sortField = field;
      this.sortDirection = state.direction === ASCENDING ? SortDirection.ASC : SortDirection.DESC;
      this.applyCompletedCampaignSort();
      this.updateQueryParams();
    }
  }

  protected updateQueryParams(): void {
    this.router.navigate([], {
      relativeTo: this.activatedRoute,
      queryParams: encodedQueryParams({
        [StoredValue.MAIL_REPORT_TYPE]: this.reportType,
        [StoredValue.FILTER]: this.searchTerm || null,
        [StoredValue.SORT]: this.sortField || null,
        [StoredValue.SORT_ORDER]: this.sortDirection === SortDirection.DESC ? SortDirection.DESC : SortDirection.ASC,
        [StoredValue.EVENT_TYPE]: this.selectedTransactionalEvent
      }, QUERY_SPECS),
      queryParamsHandling: "merge"
    });
  }

  private applyDefaultSortToUrl(): void {
    void this.router.navigate([], {
      relativeTo: this.activatedRoute,
      queryParams: encodedQueryParams({
        [StoredValue.MAIL_REPORT_TYPE]: this.reportType,
        [StoredValue.SORT]: CampaignSortField.SENT_DATE,
        [StoredValue.SORT_ORDER]: SortDirection.DESC,
        [StoredValue.EVENT_TYPE]: this.selectedTransactionalEvent
      }, QUERY_SPECS),
      queryParamsHandling: "merge",
      replaceUrl: true
    });
  }

  private async loadActiveReport(startDate: string, endDate: string): Promise<void> {
    if (this.reportType === MailReportType.CAMPAIGNS) {
      await this.loadSummary(startDate, endDate);
    } else {
      await this.loadTransactional(startDate, endDate);
    }
  }

  protected openCampaignDrillDown(campaign: BrevoCampaignProgress): void {
    void this.router.navigate(["/" + AdminPath.MAIL_REPORTS_CAMPAIGN], {
      queryParams: encodedQueryParams({
        [StoredValue.CAMPAIGN_ID]: campaign.id,
        [StoredValue.CAMPAIGN_START_DATE]: this.rangeDateMillis(this.formattedRangeStart()),
        [StoredValue.CAMPAIGN_END_DATE]: this.rangeDateMillis(this.formattedRangeEnd())
      }, CAMPAIGN_QUERY_SPECS)
    });
  }

  protected selectTransactionalEvent(eventType: MailReportEventFilter): void {
    this.selectedTransactionalEvent = eventType;
    this.updateQueryParams();
    void this.loadTransactionalEmails(this.formattedRangeStart(), this.formattedRangeEnd());
  }

  protected toggleSendActionGroup(groupId: string): void {
    const next = new Set(this.expandedSendActionIds);
    if (next.has(groupId)) {
      next.delete(groupId);
    } else {
      next.add(groupId);
    }
    this.expandedSendActionIds = next;
  }

  protected previewKey(email: BrevoTransactionalEmailSummary): string {
    return `${email.messageId || ""}|${email.email || ""}|${email.date || ""}`;
  }

  protected trackSendRecipient = (_index: number, email: BrevoTransactionalEmailSummary): string => this.previewKey(email);

  protected trackTransactionalEvent = (index: number, row: BrevoTransactionalEmailSummary): string =>
    `${row.messageId || ""}|${row.email || ""}|${row.date || ""}|${index}`;

  protected inboxThreadQueryParams(threadId: string): Record<string, string> {
    return {[StoredValue.THREAD]: threadId};
  }

  protected async openEmailPreview(email: BrevoTransactionalEmailSummary): Promise<void> {
    const key = this.previewKey(email);
    this.previewLoadingKey = key;
    this.emailPreview = {
      summary: email,
      loading: true,
      error: null,
      content: null
    };
    try {
      const uuid = email.uuid || await this.resolveTransactionalUuid(email);
      if (!uuid) {
        this.emailPreview = {
          summary: email,
          loading: false,
          error: "No stored preview is available for this message in Brevo.",
          content: null
        };
      } else {
        const content = await this.brevoContactService.getTransactionalEmailContent(uuid);
        this.emailPreview = {
          summary: {...email, uuid},
          loading: false,
          error: null,
          content: {
            subject: content?.subject || email.subject || "",
            date: content?.date || email.date,
            body: content?.body || ""
          }
        };
      }
    } catch (error: any) {
      this.logger.warn("Failed to load transactional email preview", error);
      this.emailPreview = {
        summary: email,
        loading: false,
        error: this.errorMessage(error, "Unable to load email content"),
        content: null
      };
    }
    this.previewLoadingKey = null;
  }

  protected closeEmailPreview(): void {
    this.emailPreview = null;
    this.previewLoadingKey = null;
  }

  private async resolveTransactionalUuid(email: BrevoTransactionalEmailSummary): Promise<string | null> {
    if (!email.email || !email.messageId) {
      return null;
    } else {
      const list = await this.brevoContactService.getTransactionalEmails(email.email, {
        messageId: email.messageId,
        limit: 1
      });
      return list?.transactionalEmails?.[0]?.uuid || null;
    }
  }

  get visibleTransactionalSendGroups(): TransactionalSendActionGroup[] {
    if (this.showInboxDigests) {
      return this.transactionalSendGroups;
    } else {
      return this.transactionalSendGroups.filter(group => !this.isInboxDigestGroup(group));
    }
  }

  get hiddenInboxDigestCount(): number {
    return this.transactionalSendGroups.filter(group => this.isInboxDigestGroup(group)).length;
  }

  private isInboxDigestGroup(group: TransactionalSendActionGroup): boolean {
    return group.origin === TransactionalEmailOrigin.INBOX_DIGEST
      || isInboxDigestSubject(group.subjectStem)
      || group.recipients.some(recipient => isInboxDigestSubject(recipient.subject));
  }

  get sendActionSummaryLabel(): string {
    const groups = this.visibleTransactionalSendGroups;
    const recipients = groups.reduce((total, group) => total + group.recipients.length, 0);
    if (groups.length === 0) {
      return "0";
    } else {
      return `${this.stringUtils.pluraliseWithCount(groups.length, "send")}, ${this.stringUtils.pluraliseWithCount(recipients, "recipient")}`;
    }
  }

  get transactionalEventHeading(): string {
    const tile = this.transactionalStatTiles.find(item => item.eventType === this.selectedTransactionalEvent);
    return tile?.label || "Activity";
  }

  get transactionalEventSummaryLabel(): string {
    return this.stringUtils.pluraliseWithCount(this.transactionalEventRows.length, "recipient");
  }

  get transactionalEventEmptyMessage(): string {
    return `No ${this.transactionalEventHeading.toLowerCase()} were found in this period.`;
  }

  get transactionalEventColumns(): SortableTableColumn<BrevoTransactionalEmailSummary>[] {
    const bounce = this.selectedTransactionalEvent
      ? isBounceMailReportEvent(this.selectedTransactionalEvent)
      : false;
    const columns: SortableTableColumn<BrevoTransactionalEmailSummary>[] = [
      {key: "recipient", label: "Recipient", sortKey: "recipient", cellGetter: row => row.email},
      {key: "subject", label: "Subject", sortKey: "subject", cellGetter: row => row.subject || ""}
    ];
    if (bounce) {
      columns.push({
        key: "diagnostic",
        label: "Diagnostic",
        sortKey: "diagnostic",
        cellGetter: row => row.bounceExplanation || row.reason || ""
      });
    }
    columns.push({key: "when", label: "When", sortKey: "when", cellGetter: row => row.date || ""});
    return columns;
  }

  protected onTransactionalEventSort(state: {key: string | null; direction: string}): void {
    this.transactionalEventSortKey = state.key || "when";
    this.transactionalEventSortDirection = state.direction || DESCENDING;
  }

  protected deliveryStatusFor(row: BrevoTransactionalEmailSummary): MailTransactionalDeliveryStatus {
    return row.deliveryStatus || MailTransactionalDeliveryStatus.SENT;
  }

  protected isSentDeliveryStatus(row: BrevoTransactionalEmailSummary): boolean {
    return this.deliveryStatusFor(row) === MailTransactionalDeliveryStatus.SENT;
  }

  protected deliveryStatusIcon(row: BrevoTransactionalEmailSummary) {
    const status = this.deliveryStatusFor(row);
    if (status === MailTransactionalDeliveryStatus.DELIVERED) {
      return this.faCircleCheck;
    } else if (status === MailTransactionalDeliveryStatus.SOFT_BOUNCE) {
      return this.faCircleExclamation;
    } else if (status === MailTransactionalDeliveryStatus.SENT) {
      return this.faEnvelopeOpenText;
    } else {
      return this.faBan;
    }
  }

  protected deliveryStatusLabel(row: BrevoTransactionalEmailSummary): string {
    return MAIL_TRANSACTIONAL_DELIVERY_STATUS_LABELS[this.deliveryStatusFor(row)];
  }

  protected deliveryStatusTooltip(row: BrevoTransactionalEmailSummary): string {
    const label = this.deliveryStatusLabel(row);
    const detail = row.bounceExplanation || row.reason;
    if (detail) {
      return `${label}: ${detail}`;
    } else {
      return label;
    }
  }

  protected openTransactionalStatus(row: BrevoTransactionalEmailSummary): void {
    this.selectTransactionalEvent(mailReportEventForDeliveryStatus(this.deliveryStatusFor(row)));
  }

  protected onShowInboxDigestsChange(show: boolean): void {
    this.showInboxDigests = show;
    if (show) {
      const digestIds = this.transactionalSendGroups
        .filter(group => this.isInboxDigestGroup(group))
        .map(group => group.id);
      this.expandedSendActionIds = new Set([...this.expandedSendActionIds, ...digestIds]);
    }
  }

  get campaignStatTiles(): MailReportStatTile[] {
    const stats = this.summary?.aggregateStats;
    if (!stats || stats.campaignCount <= 0) {
      return [];
    } else {
      return this.tilesWithValues([
        {key: "campaigns", label: "Campaigns", value: stats.campaignCount},
        {key: "sent", label: "Sent", value: stats.totalSent},
        {key: "delivered", label: "Delivered", value: stats.totalDelivered},
        {key: "opens", label: "Opens", value: stats.totalViewed},
        {key: "unique-opens", label: "Unique Opens", value: stats.totalUniqueViews},
        {key: "clicks", label: "Clicks", value: stats.totalUniqueClicks},
        {key: "hard-bounces", label: "Hard Bounces", value: stats.totalHardBounces},
        {key: "soft-bounces", label: "Soft Bounces", value: stats.totalSoftBounces},
        {key: "unsubs", label: "Unsubs", value: stats.totalUnsubscriptions},
        {key: "complaints", label: "Complaints", value: stats.totalComplaints}
      ]);
    }
  }

  get transactionalStatTiles(): MailReportStatTile[] {
    const stats = this.transactionalStats;
    if (!stats) {
      return [];
    } else {
      return this.tilesWithValues([
        {key: MailReportEventFilter.SENT, label: "Sent", value: stats.sentCount, eventType: MailReportEventFilter.SENT},
        {key: MailReportEventFilter.DELIVERED, label: "Delivered", value: stats.deliveredCount, eventType: MailReportEventFilter.DELIVERED},
        {key: MailReportEventFilter.OPENS, label: "Opens", value: stats.openedCount, eventType: MailReportEventFilter.OPENS},
        {key: MailReportEventFilter.CLICKS, label: "Clicks", value: stats.clickedCount, eventType: MailReportEventFilter.CLICKS},
        {key: MailReportEventFilter.HARD_BOUNCES, label: "Hard Bounces", value: stats.hardBouncesCount, eventType: MailReportEventFilter.HARD_BOUNCES},
        {key: MailReportEventFilter.SOFT_BOUNCES, label: "Soft Bounces", value: stats.softBouncesCount, eventType: MailReportEventFilter.SOFT_BOUNCES},
        {key: MailReportEventFilter.UNSUBS, label: "Unsubs", value: stats.unsubscribedCount, eventType: MailReportEventFilter.UNSUBS},
        {key: MailReportEventFilter.COMPLAINTS, label: "Complaints", value: stats.complaintsCount, eventType: MailReportEventFilter.COMPLAINTS},
        {key: MailReportEventFilter.BLOCKED, label: "Blocked", value: stats.blockedCount, eventType: MailReportEventFilter.BLOCKED}
      ]);
    }
  }

  private tilesWithValues(tiles: MailReportStatTile[]): MailReportStatTile[] {
    return tiles.filter(tile => {
      const numeric = isNumber(tile.value) ? tile.value : Number(tile.value);
      return Number.isFinite(numeric) && numeric > 0;
    });
  }

  private setDateRangeLabel(from: DateTime, to: DateTime): void {
    this.dateRangeLabel = `${this.dateUtils.asString(from, undefined, UIDateFormat.DAY_MONTH_YEAR_ABBREVIATED)} to ${this.dateUtils.asString(to, undefined, UIDateFormat.DAY_MONTH_YEAR_ABBREVIATED)}`;
  }

  private applyPreset(preset: {label: string; days: number}): void {
    this.toDate = this.sliderMaxDate;
    this.fromDate = this.sliderMaxDate.minus({days: preset.days - 1});
    this.sliderRange = {from: this.fromDate.toMillis(), to: this.toDate.toMillis()};
    this.setDateRangeLabel(this.fromDate, this.toDate);
  }

  private presetLabelForRange(range: DateRange): string {
    const toleranceMs = 12 * 60 * 60 * 1000;
    const matchedPreset = this.presets.find(preset => {
      const presetFrom = this.sliderMaxDate.minus({days: preset.days - 1}).toMillis();
      const presetTo = this.sliderMaxDate.toMillis();
      return range.from >= presetFrom - toleranceMs && range.to <= presetTo + toleranceMs;
    });
    return matchedPreset?.label ?? this.CUSTOM_LABEL;
  }

  private emitRange(): void {
    if (!this.selectedTransactionalEvent) {
      this.transactionalEmails = [];
      this.transactionalSendGroups = [];
      this.transactionalEventRows = [];
      this.expandedSendActionIds = new Set<string>();
    }
    this.rangeChangeSubject.next({
      startDate: this.formattedRangeStart(),
      endDate: this.formattedRangeEnd()
    });
  }

  private applyTransactionalEmailList(emails: BrevoTransactionalEmailSummary[]): void {
    this.transactionalEmails = emails;
    if (this.selectedTransactionalEvent === MailReportEventFilter.SENT) {
      this.transactionalSendGroups = groupTransactionalEmailsBySendAction(emails);
      this.transactionalEventRows = [];
      this.expandedSendActionIds = new Set(
        this.visibleTransactionalSendGroups.map(group => group.id)
      );
    } else {
      this.transactionalSendGroups = [];
      this.transactionalEventRows = emails;
      this.expandedSendActionIds = new Set<string>();
    }
  }

  private async loadSummary(startDate: string, endDate: string): Promise<void> {
    this.busy = true;
    this.error = null;
    try {
      this.summary = await this.mailService.campaignQueueSummary(startDate, endDate);
    } catch (error: any) {
      this.showError("Mail reports could not be loaded", error, "Unable to load campaign reports");
    }
    this.busy = false;
  }

  private async loadTransactional(startDate: string, endDate: string): Promise<void> {
    this.busy = true;
    this.error = null;
    try {
      this.transactionalStats = await this.mailService.transactionalAggregatedReport(startDate, endDate);
      if (this.transactionalStats?.sentCount > 0) {
        if (!this.selectedTransactionalEvent) {
          this.selectedTransactionalEvent = MailReportEventFilter.SENT;
        }
        await this.loadTransactionalEmails(startDate, endDate);
      } else {
        this.applyTransactionalEmailList([]);
      }
    } catch (error: any) {
      this.logger.warn("Failed to load transactional stats", error);
      this.transactionalStats = null;
      this.applyTransactionalEmailList([]);
      this.showError("Mail reports could not be loaded", error, "Unable to load transactional email statistics");
    }
    this.busy = false;
  }

  private async loadTransactionalEmails(startDate: string, endDate: string): Promise<void> {
    this.transactionalEmailLoad.id += 1;
    const loadId = this.transactionalEmailLoad.id;
    this.loadingTransactionalEmails = true;
    this.deliveryResultsIncomplete = false;
    try {
      const event = this.selectedTransactionalEvent
        ? brevoEventForMailReport(this.selectedTransactionalEvent)
        : undefined;
      const response = await this.mailService.transactionalEmails(startDate, endDate, event);
      if (loadId === this.transactionalEmailLoad.id) {
        this.applyTransactionalEmailList(response?.transactionalEmails ?? []);
        this.deliveryResultsIncomplete = !!response?.deliveryResultsIncomplete;
        this.error = null;
        this.loadingTransactionalEmails = false;
      }
    } catch (error: any) {
      this.logger.warn("Failed to load transactional emails", error);
      if (loadId === this.transactionalEmailLoad.id) {
        this.applyTransactionalEmailList([]);
        this.showError("Mail reports could not be loaded", error, "Unable to load transactional recipients");
        this.loadingTransactionalEmails = false;
      }
    }
  }

  private showError(title: string, error: any, fallback: string): void {
    this.errorTitle = title;
    this.error = this.errorMessage(error, fallback);
  }

  protected async release(campaign: BrevoCampaignProgress): Promise<void> {
    this.busy = true;
    try {
      this.summary = await this.mailService.releaseCampaign(campaign.id);
      this.error = null;
    } catch (error: any) {
      this.showError("The campaign was not released", error, "Unable to release campaign");
    }
    this.busy = false;
  }

  protected async cancel(campaign: BrevoCampaignProgress): Promise<void> {
    this.busy = true;
    try {
      this.summary = await this.mailService.cancelCampaign(campaign.id);
      this.error = null;
    } catch (error: any) {
      this.showError("The remainder was not cancelled", error, "Unable to cancel campaign remainder");
    }
    this.cancelling = null;
    this.busy = false;
  }

  protected formatDateTime(date: string): string {
    if (date) {
      const dt = this.dateUtils.asDateTime(date);
      return dt.isValid ? this.dateUtils.asString(dt, undefined, UIDateFormat.DAY_MONTH_YEAR_ABBREVIATED_TIME) : date;
    } else {
      return "";
    }
  }

  private formattedRangeStart(): string {
    return this.brevoSafeRange().startDate
      || this.fromDate.toFormat(UIDateFormat.YEAR_MONTH_DAY_WITH_DASHES);
  }

  private rangeDateMillis(date: string): string {
    return String(this.dateUtils.asValueNoTime(date, UIDateFormat.YEAR_MONTH_DAY_WITH_DASHES));
  }

  private formattedRangeEnd(): string {
    return this.brevoSafeRange().endDate
      || this.toDate.toFormat(UIDateFormat.YEAR_MONTH_DAY_WITH_DASHES);
  }

  private brevoSafeRange(): { startDate: string | undefined; endDate: string | undefined } {
    const todayUtc = this.dateUtils.dateTimeNow().toUTC().toISODate()
      || this.dateUtils.dateTimeNow().toFormat(UIDateFormat.YEAR_MONTH_DAY_WITH_DASHES);
    return clampBrevoDayRange(
      this.fromDate.toFormat(UIDateFormat.YEAR_MONTH_DAY_WITH_DASHES),
      this.toDate.toFormat(UIDateFormat.YEAR_MONTH_DAY_WITH_DASHES),
      todayUtc
    );
  }

  private errorMessage(error: any, fallback: string): string {
    return error?.error?.error?.message
      || error?.error?.error?.body?.message
      || error?.error?.message
      || error?.message
      || fallback;
  }
}
