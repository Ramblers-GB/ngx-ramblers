import { Component, inject, OnDestroy, OnInit } from "@angular/core";
import { DateTime } from "luxon";
import { FormsModule } from "@angular/forms";
import { FontAwesomeModule } from "@fortawesome/angular-fontawesome";
import { DateRange, DateRangeSlider } from "../../../components/date-range-slider/date-range-slider";
import { ButtonDropdownComponent } from "../../../modules/common/button-dropdown/button-dropdown";
import { ButtonDropdownItem, ButtonDropdownItemType } from "../../../models/button-dropdown.model";
import { faChevronDown, faCircleExclamation, faChevronLeft, faChevronRight, faEye, faPaperPlane, faTriangleExclamation, faXmark } from "@fortawesome/free-solid-svg-icons";
import { DomSanitizer, SafeHtml } from "@angular/platform-browser";
import { TooltipDirective } from "ngx-bootstrap/tooltip";
import { NgxLoggerLevel } from "ngx-logger";
import { Subscription } from "rxjs";
import { AlertTarget } from "../../../models/alert-target.model";
import { Member } from "../../../models/member.model";
import {
  MemberSyncNotification,
  MemberSyncNotificationEmailPreview,
  MemberSyncNotificationGroup,
  MemberSyncNotificationResolution,
  MemberSyncNotificationSendAction,
  MemberSyncNotificationStatus
} from "../../../models/member-sync-notification.model";
import { AUDIT_FIELDS } from "../../../models/ramblers-insight-hub.model";
import { DateUtilsService } from "../../../services/date-utils.service";
import { Logger, LoggerFactory } from "../../../services/logger-factory.service";
import { MemberService } from "../../../services/member/member.service";
import { MemberSyncNotificationService } from "../../../services/member/member-sync-notification.service";
import { AlertInstance, NotifierService } from "../../../services/notifier.service";
import { PageComponent } from "../../../page/page.component";
import { FullNamePipe } from "../../../pipes/full-name.pipe";
import { StringUtilsService } from "../../../services/string-utils.service";
import { StoredValue } from "../../../models/ui-actions.model";
import { QUERY_DATE, QUERY_ID, QUERY_KEBAB, QUERY_TEXT, QueryParamSpecs, queryEnum, queryList } from "../../../functions/query-params";
import { enumValues } from "../../../functions/enums";
import { sortBy } from "../../../functions/arrays";
import { SortDirection } from "../../../models/sort.model";
import { ASCENDING, DESCENDING } from "../../../models/table-filtering.model";
import { AlertTargetMessageComponent } from "../../../modules/common/alert-panel/alert-target-message";
import { SortableTableComponent } from "../../../modules/common/sortable-table/sortable-table.component";
import { SortableTableCellDirective, SortableTableExpandedRowDirective, SortableTableHeaderCellDirective } from "../../../modules/common/sortable-table/sortable-table-cell.directive";
import { SortableTableColumn, SortableTableSortState } from "../../../modules/common/sortable-table/sortable-table.model";
import { UiActionsService } from "../../../services/ui-actions.service";

const FILTER_ALL = "all";

enum MemberSyncSortField {
  MEMBER = "member",
  EMAIL = "email",
  PENDING = "pending",
  TOTAL = "total"
}

const QUERY_SPECS: QueryParamSpecs = {
  [StoredValue.SORT]: queryEnum(MemberSyncSortField),
  [StoredValue.SORT_ORDER]: queryEnum(SortDirection),
  [StoredValue.STATUS]: queryEnum([...enumValues(MemberSyncNotificationStatus).map(String), FILTER_ALL]),
  [StoredValue.FIELD]: queryEnum(AUDIT_FIELDS.map(field => field.fieldName)),
  [StoredValue.SEARCH]: QUERY_TEXT,
  [StoredValue.DATE_RANGE_PRESET]: QUERY_KEBAB,
  [StoredValue.DATE_FROM]: QUERY_DATE,
  [StoredValue.DATE_TO]: QUERY_DATE,
  [StoredValue.EXPANDED]: queryList(QUERY_ID),
  [StoredValue.EMAIL_PREVIEW]: QUERY_ID
};

@Component({
  selector: "app-member-sync-notifications",
  imports: [PageComponent, FormsModule, FontAwesomeModule, DateRangeSlider, ButtonDropdownComponent, TooltipDirective, AlertTargetMessageComponent, SortableTableComponent, SortableTableCellDirective, SortableTableExpandedRowDirective, SortableTableHeaderCellDirective],
  providers: [FullNamePipe],
  styles: [`
    .email-preview-frame
      width: 100%
      min-height: 640px
      border: 1px solid #dddddd
      background: white
  `],
  templateUrl: "./member-sync-notifications.component.html"
})
export class MemberSyncNotificationsComponent implements OnInit, OnDestroy {

  private logger: Logger = inject(LoggerFactory).createLogger("MemberSyncNotificationsComponent", NgxLoggerLevel.ERROR);
  private notifierService = inject(NotifierService);
  private memberSyncNotificationService = inject(MemberSyncNotificationService);
  private memberService = inject(MemberService);
  private fullNamePipe = inject(FullNamePipe);
  protected dateUtils = inject(DateUtilsService);
  protected stringUtils = inject(StringUtilsService);
  private uiActions = inject(UiActionsService);
  private sanitizer = inject(DomSanitizer);

  protected readonly faPaperPlane = faPaperPlane;
  protected readonly faChevronRight = faChevronRight;
  protected readonly faChevronDown = faChevronDown;
  protected readonly faTriangleExclamation = faTriangleExclamation;
  protected readonly faCircleExclamation = faCircleExclamation;
  protected readonly faEye = faEye;
  protected readonly faChevronLeft = faChevronLeft;
  protected readonly faXmark = faXmark;
  protected readonly MemberSyncNotificationStatus = MemberSyncNotificationStatus;
  protected readonly MemberSyncNotificationResolution = MemberSyncNotificationResolution;
  protected readonly fieldNames: string[] = AUDIT_FIELDS.map(field => field.fieldName);

  protected readonly columns: SortableTableColumn<MemberSyncNotificationGroup>[] = [
    {key: "select", label: "", width: "1%"},
    {key: MemberSyncSortField.MEMBER, label: "Member", sortKey: "nameSort", cellGetter: group => group.fullName},
    {key: MemberSyncSortField.EMAIL, label: "Email", sortKey: "email"},
    {key: MemberSyncSortField.PENDING, label: "Pending fields", sortKey: "pendingCount", cellGetter: group => group.pendingCount},
    {key: MemberSyncSortField.TOTAL, label: "Total in view", sortKey: "notifications.length", cellGetter: group => group.notifications.length},
    {key: "actions", label: "Actions"}
  ];
  protected readonly notificationColumns: SortableTableColumn<MemberSyncNotification>[] = [
    {key: "fieldName", label: "Field", sortKey: "fieldName"},
    {key: "localValue", label: "What we held", sortKey: "localValue", cellGetter: notification => notification.localValue ?? "(not held)"},
    {key: "headOfficeValue", label: "What Head Office says", sortKey: "headOfficeValue", cellGetter: notification => notification.headOfficeValue ?? "(not provided)"},
    {key: "resolution", label: "Resolution", sortKey: "resolution", cellGetter: notification => this.resolutionLabel(notification.resolution)},
    {key: "status", label: "Status", sortKey: "status", cellGetter: notification => notification.status},
    {key: "firstSeenAt", label: "First seen", sortKey: "firstSeenAt", cellGetter: notification => this.dateUtils.displayDateAndTime(notification.firstSeenAt)},
    {key: "sentAt", label: "Sent", sortKey: "sentAt", cellGetter: notification => notification.sentAt ? this.dateUtils.displayDateAndTime(notification.sentAt) : ""}
  ];
  protected readonly trackMember = (_index: number, group: MemberSyncNotificationGroup) => group.memberId;
  protected readonly trackNotification = (_index: number, notification: MemberSyncNotification) => notification.id;
  protected readonly expandedWhen = (group: MemberSyncNotificationGroup) => this.isExpanded(group.memberId);
  private sortField = MemberSyncSortField.MEMBER;
  private sortDirection = SortDirection.ASC;

  private notify: AlertInstance;
  public notifyTarget: AlertTarget = {};
  private subscriptions: Subscription[] = [];

  private allNotifications: MemberSyncNotification[] = [];
  private membersById: Map<string, Member> = new Map();
  public groups: MemberSyncNotificationGroup[] = [];
  private expandedMemberIds = new Set<string>();

  public statusFilter: MemberSyncNotificationStatus | "" = MemberSyncNotificationStatus.PENDING;
  public fieldNameFilter = "";
  public nameSearch = "";
  public dateFilterMinDate: DateTime;
  public dateFilterMaxDate: DateTime;
  public dateFilterRange: DateRange | null = null;
  public datePreset = FILTER_ALL;
  public sending = false;
  private restored = false;
  public previewMemberId: string | null = null;
  public emailPreview: MemberSyncNotificationEmailPreview | null = null;
  public safePreviewHtml: SafeHtml | null = null;
  public previewLoading = false;

  async ngOnInit() {
    this.notify = this.notifierService.createAlertInstance(this.notifyTarget);
    await this.refresh();
  }

  async refresh() {
    this.notify.setBusy();
    try {
      const [notifications, members] = await Promise.all([
        this.memberSyncNotificationService.all(),
        this.memberService.all()
      ]);
      this.allNotifications = notifications;
      this.membersById = new Map(members.map(member => [member.id, member]));
      this.initialiseDateFilter();
      if (!this.restored) {
        this.restoreFromQueryParams();
        this.restored = true;
      }
      this.applyFilters();
      this.notify.clearBusy();
      if (this.previewMemberId) {
        await this.showPreview(this.previewMemberId);
      }
    } catch (error) {
      this.logger.error("refresh:error", error);
      this.notify.error({title: "Could not load member sync notifications", message: error});
    }
  }

  private initialiseDateFilter() {
    const now = this.dateUtils.dateTimeNow();
    const earliest = this.allNotifications.length
      ? Math.min(...this.allNotifications.map(notification => notification.firstSeenAt))
      : now.minus({years: 1}).toMillis();
    const earliestDay = this.dateUtils.asDateTime(earliest).startOf("day");
    const presetFloor = now.minus({days: 365}).startOf("day");
    this.dateFilterMinDate = earliestDay < presetFloor ? earliestDay : presetFloor;
    this.dateFilterMaxDate = now;
    this.dateFilterRange = {from: this.dateFilterMinDate.toMillis(), to: this.dateFilterMaxDate.toMillis()};
  }

  onDateRangeChange(range: DateRange) {
    this.dateFilterRange = range;
    this.datePreset = "custom";
    this.applyFilters();
  }

  applyDatePreset(preset: string) {
    this.datePreset = preset;
    if (preset === FILTER_ALL) {
      this.dateFilterRange = {from: this.dateFilterMinDate.toMillis(), to: this.dateFilterMaxDate.toMillis()};
    } else if (preset !== "custom") {
      const from = this.dateUtils.dateTimeNow().minus({days: Number(preset)}).startOf("day");
      this.dateFilterRange = {from: Math.max(from.toMillis(), this.dateFilterMinDate.toMillis()), to: this.dateFilterMaxDate.toMillis()};
    }
    this.applyFilters();
  }

  applyFilters() {
    const from = this.dateFilterRange?.from ?? null;
    const to = this.dateFilterRange?.to ?? null;
    const search = this.nameSearch.trim().toLowerCase();
    const filtered = this.allNotifications.filter(notification => {
      const statusMatch = !this.statusFilter || notification.status === this.statusFilter;
      const fieldMatch = !this.fieldNameFilter || notification.fieldName === this.fieldNameFilter;
      const fromMatch = from === null || notification.firstSeenAt >= from;
      const toMatch = to === null || notification.firstSeenAt <= to + this.dateUtils.MILLISECONDS_IN_ONE_DAY;
      return statusMatch && fieldMatch && fromMatch && toMatch;
    });
    this.groups = this.groupByMember(filtered, search);
    this.syncQueryParams();
  }

  protected get sortKey(): string {
    return this.columns.find(column => column.key === this.sortField).sortKey;
  }

  protected get tableSortDirection(): string {
    return this.sortDirection === SortDirection.DESC ? DESCENDING : ASCENDING;
  }

  onSortChange(sort: SortableTableSortState) {
    this.sortField = (this.columns.find(column => column.sortKey === sort.key)?.key ?? MemberSyncSortField.MEMBER) as MemberSyncSortField;
    this.sortDirection = sort.direction === DESCENDING ? SortDirection.DESC : SortDirection.ASC;
    this.applyFilters();
  }

  private restoreFromQueryParams() {
    const sortField = this.uiActions.queryValue(StoredValue.SORT, QUERY_SPECS[StoredValue.SORT]);
    if (sortField !== null) {
      this.sortField = sortField as MemberSyncSortField;
    }
    const sortDirection = this.uiActions.queryValue(StoredValue.SORT_ORDER, QUERY_SPECS[StoredValue.SORT_ORDER]);
    if (sortDirection !== null) {
      this.sortDirection = sortDirection as SortDirection;
    }
    const status = this.uiActions.queryValue(StoredValue.STATUS, QUERY_SPECS[StoredValue.STATUS]);
    if (status !== null) {
      this.statusFilter = status === FILTER_ALL ? "" : status as MemberSyncNotificationStatus;
    }
    const field = this.uiActions.queryValue(StoredValue.FIELD, QUERY_SPECS[StoredValue.FIELD]);
    if (field !== null) {
      this.fieldNameFilter = field;
    }
    const search = this.uiActions.queryValue(StoredValue.SEARCH, QUERY_SPECS[StoredValue.SEARCH]);
    if (search !== null) {
      this.nameSearch = search;
    }
    const preset = this.uiActions.queryValue(StoredValue.DATE_RANGE_PRESET, QUERY_SPECS[StoredValue.DATE_RANGE_PRESET]);
    if (preset !== null) {
      this.datePreset = preset;
    }
    const from = this.uiActions.queryValue(StoredValue.DATE_FROM, QUERY_SPECS[StoredValue.DATE_FROM]);
    const to = this.uiActions.queryValue(StoredValue.DATE_TO, QUERY_SPECS[StoredValue.DATE_TO]);
    if (from !== null && to !== null) {
      this.dateFilterRange = {from: Number(from), to: Number(to)};
    }
    const expanded = this.uiActions.queryValues(StoredValue.EXPANDED, QUERY_SPECS[StoredValue.EXPANDED]);
    if (expanded.length > 0) {
      this.expandedMemberIds = new Set(expanded);
    }
    this.previewMemberId = this.uiActions.queryValue(StoredValue.EMAIL_PREVIEW, QUERY_SPECS[StoredValue.EMAIL_PREVIEW]);
  }

  private syncQueryParams() {
    const customRange = this.datePreset !== FILTER_ALL;
    this.uiActions.updateQueryValues({
      [StoredValue.SORT]: this.sortField,
      [StoredValue.SORT_ORDER]: this.sortDirection,
      [StoredValue.STATUS]: this.statusFilter || FILTER_ALL,
      [StoredValue.FIELD]: this.fieldNameFilter || null,
      [StoredValue.SEARCH]: this.nameSearch.trim() || null,
      [StoredValue.DATE_RANGE_PRESET]: customRange ? this.datePreset : null,
      [StoredValue.DATE_FROM]: customRange ? this.millisParam(this.dateFilterRange?.from) : null,
      [StoredValue.DATE_TO]: customRange ? this.millisParam(this.dateFilterRange?.to) : null,
      [StoredValue.EXPANDED]: Array.from(this.expandedMemberIds),
      [StoredValue.EMAIL_PREVIEW]: this.previewMemberId
    }, QUERY_SPECS);
  }

  private millisParam(millis?: number): string | null {
    return millis == null ? null : String(millis);
  }

  private groupByMember(notifications: MemberSyncNotification[], search: string): MemberSyncNotificationGroup[] {
    const byMember = new Map<string, MemberSyncNotification[]>();
    notifications.forEach(notification => {
      const existing = byMember.get(notification.memberId) ?? [];
      existing.push(notification);
      byMember.set(notification.memberId, existing);
    });
    return Array.from(byMember.entries())
      .map(([memberId, rows]) => {
        const member = this.membersById.get(memberId);
        const fullName = member ? this.fullNamePipe.transform(member, "Unknown member") : "Unknown member";
        const email = member?.email ?? null;
        return {
          memberId,
          fullName,
          nameSort: fullName.toLowerCase(),
          email,
          hasEmail: !!email,
          pendingCount: rows.filter(row => row.status === MemberSyncNotificationStatus.PENDING).length,
          notifications: rows
        };
      })
      .filter(group => !search || group.fullName.toLowerCase().includes(search) || (group.email ?? "").toLowerCase().includes(search))
      .sort(sortBy(`${this.sortDirection === SortDirection.DESC ? "-" : ""}${this.sortKey}`));
  }

  toggleExpand(memberId: string) {
    if (this.expandedMemberIds.has(memberId)) {
      this.expandedMemberIds.delete(memberId);
    } else {
      this.expandedMemberIds.add(memberId);
    }
    this.syncQueryParams();
  }

  isExpanded(memberId: string): boolean {
    return this.expandedMemberIds.has(memberId);
  }

  resolutionLabel(resolution: MemberSyncNotificationResolution): string {
    return resolution === MemberSyncNotificationResolution.APPLIED_FROM_HEAD_OFFICE
      ? "Applied locally (from Head Office)"
      : "Kept (you may want to review)";
  }

  public selectedMemberIds = new Set<string>();

  isSelected(memberId: string): boolean {
    return this.selectedMemberIds.has(memberId);
  }

  toggleSelection(memberId: string) {
    if (this.selectedMemberIds.has(memberId)) {
      this.selectedMemberIds.delete(memberId);
    } else {
      this.selectedMemberIds.add(memberId);
    }
  }

  get allVisibleSelected(): boolean {
    return this.groups.length > 0 && this.groups.every(group => this.selectedMemberIds.has(group.memberId));
  }

  toggleSelectAll() {
    const selectAll = !this.allVisibleSelected;
    this.groups.forEach(group => selectAll ? this.selectedMemberIds.add(group.memberId) : this.selectedMemberIds.delete(group.memberId));
  }

  private sendableSelectedGroups(): MemberSyncNotificationGroup[] {
    return this.groups.filter(group => this.selectedMemberIds.has(group.memberId) && group.pendingCount > 0 && group.hasEmail);
  }

  get selectedSendableCount(): number {
    return this.sendableSelectedGroups().length;
  }

  private resendableSelectedGroups(): MemberSyncNotificationGroup[] {
    return this.groups.filter(group => this.selectedMemberIds.has(group.memberId) && group.hasEmail && group.notifications.length > 0);
  }

  get selectedResendableCount(): number {
    return this.resendableSelectedGroups().length;
  }

  get sendItems(): ButtonDropdownItem[] {
    return [
      {id: MemberSyncNotificationSendAction.SEND_SELECTED, label: `Send to selected (${this.selectedSendableCount})`, icon: faPaperPlane, disabled: this.sending || this.selectedSendableCount === 0},
      {id: MemberSyncNotificationSendAction.SEND_ALL_PENDING, label: "Send all pending", icon: faPaperPlane, disabled: this.sending},
      {id: "send-divider", type: ButtonDropdownItemType.DIVIDER},
      {id: MemberSyncNotificationSendAction.RESEND_SELECTED, label: `Resend to selected (${this.selectedResendableCount})`, icon: faPaperPlane, disabled: this.sending || this.selectedResendableCount === 0}
    ];
  }

  async onSendAction(action: string) {
    if (action === MemberSyncNotificationSendAction.SEND_SELECTED) {
      await this.sendSelected();
    } else if (action === MemberSyncNotificationSendAction.SEND_ALL_PENDING) {
      await this.sendAllPending();
    } else if (action === MemberSyncNotificationSendAction.RESEND_SELECTED) {
      await this.resendSelected();
    }
  }

  async resendSelected() {
    const memberIds = this.resendableSelectedGroups().map(group => group.memberId);
    if (memberIds.length === 0) {
      this.notify.warning({title: "Nothing to resend", message: "No selected member with notifications and an email address on file."});
      return;
    }
    await this.send(memberIds, true);
  }

  async sendSelected() {
    const memberIds = this.sendableSelectedGroups().map(group => group.memberId);
    if (memberIds.length === 0) {
      this.notify.warning({title: "Nothing to send", message: "No selected member with a pending notification and an email address on file."});
      return;
    }
    await this.send(memberIds);
  }

  async sendAllPending() {
    const memberIds = this.groups.filter(group => group.pendingCount > 0 && group.hasEmail).map(group => group.memberId);
    if (memberIds.length === 0) {
      this.notify.warning({title: "Nothing to send", message: "No members with a pending notification and an email address on file."});
      return;
    }
    await this.send(memberIds);
  }

  private async send(memberIds: string[], resend = false) {
    this.sending = true;
    this.notify.setBusy();
    try {
      const result = await this.memberSyncNotificationService.send({memberIds, resend});
      this.notify.success({
        title: "Member sync notifications sent",
        message: `${result.sent} sent, ${result.skippedNoEmail} skipped (no email), ${result.failed} failed.`
      });
      await this.refresh();
    } catch (error) {
      this.logger.error("send:error", error);
      this.notify.error({title: "Could not send member sync notifications", message: error});
    } finally {
      this.sending = false;
    }
  }

  get previewableGroups(): MemberSyncNotificationGroup[] {
    return this.groups.filter(group => group.pendingCount > 0);
  }

  get previewPosition(): number {
    return this.previewableGroups.findIndex(group => group.memberId === this.previewMemberId);
  }

  get hasPreviousPreview(): boolean {
    return this.previewPosition > 0;
  }

  get hasNextPreview(): boolean {
    return this.previewPosition >= 0 && this.previewPosition < this.previewableGroups.length - 1;
  }

  async openPreview(memberId?: string) {
    const target = memberId ?? this.previewableGroups[0]?.memberId ?? null;
    if (target) {
      await this.showPreview(target);
    } else {
      this.notify.warning({title: "Nothing to preview", message: "No members with a pending notification match the current filters."});
    }
  }

  async stepPreview(offset: number) {
    const target = this.previewableGroups[this.previewPosition + offset];
    if (target) {
      await this.showPreview(target.memberId);
    }
  }

  closePreview() {
    this.previewMemberId = null;
    this.emailPreview = null;
    this.safePreviewHtml = null;
    this.syncQueryParams();
  }

  private async showPreview(memberId: string) {
    this.previewMemberId = memberId;
    this.previewLoading = true;
    this.emailPreview = null;
    this.safePreviewHtml = null;
    this.syncQueryParams();
    try {
      const preview = await this.memberSyncNotificationService.preview(memberId);
      if (this.previewMemberId === memberId) {
        this.emailPreview = preview;
        this.safePreviewHtml = preview.htmlContent ? this.sanitizer.bypassSecurityTrustHtml(preview.htmlContent) : null;
      }
    } catch (error) {
      this.logger.error("showPreview:error", error);
      this.notify.error({title: "Could not preview the email", message: error});
    } finally {
      this.previewLoading = false;
    }
  }

  ngOnDestroy(): void {
    this.subscriptions.forEach(subscription => subscription.unsubscribe());
  }
}
