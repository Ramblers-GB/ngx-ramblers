import { Component, inject, OnDestroy, OnInit } from "@angular/core";
import { cloneDeep } from "es-toolkit/compat";
import { sortBy } from "es-toolkit/compat";
import { isNull } from "es-toolkit/compat";
import { BsModalService } from "ngx-bootstrap/modal";
import { PageChangedEvent, PaginationComponent } from "ngx-bootstrap/pagination";
import { annualReviewsEnabled } from "../../../functions/annual-review-access";
import { NgxLoggerLevel } from "ngx-logger";
import { Subject, Subscription } from "rxjs";
import { debounceTime, distinctUntilChanged } from "rxjs/operators";
import { AlertTarget } from "../../../models/alert-target.model";
import { ApiAction } from "../../../models/api-response.model";
import {
  MEMBER_ADMIN_SITE_USE_FILTER_GROUP,
  Member,
  MemberAdminSiteUseFilter,
  MemberBulkLoadAudit
} from "../../../models/member.model";
import {
  ASCENDING,
  DESCENDING,
  ALL_MEMBERS_FILTER_TITLE,
  IGNORED_MEMBERS_FILTER_TITLE,
  WALK_LEADER_FILTER_TITLE,
  MEMBER_SORT,
  MEMBER_ADMIN_PAGE_SIZE,
  MemberTableFilter,
  NOT_RECEIVED_IN_LAST_RAMBLERS_BULK_LOAD,
  NO_HEAD_OFFICE_EMAIL_FILTER_TITLE,
  SELECT_ALL,
  TableFilterItem
} from "../../../models/table-filtering.model";
import { SortDirection } from "../../../models/sort.model";
import { Confirm, ConfirmType, EditMode, StoredValue } from "../../../models/ui-actions.model";
import { encodedQueryParams, QUERY_BOOLEAN, QUERY_ID, QUERY_KEBAB, QUERY_TEXT, queryEnum, QueryParamSpecs, QueryParamValues, queryValueFrom } from "../../../functions/query-params";
import { SearchFilterPipe } from "../../../pipes/search-filter.pipe";
import { ignoredMember } from "../../../functions/team-emails-membership";

const GROUPS_FILTER_GROUP = "Groups";
const MEMBERSHIP_FILTER_GROUP = "Membership";
import { ApiResponseProcessor } from "../../../services/api-response-processor.service";
import { DateUtilsService } from "../../../services/date-utils.service";
import { Logger, LoggerFactory } from "../../../services/logger-factory.service";
import { MemberLoginService } from "../../../services/member/member-login.service";
import { MemberService } from "../../../services/member/member.service";
import { AlertInstance, NotifierService } from "../../../services/notifier.service";
import { MemberAdminModalComponent } from "../member-admin-modal/member-admin-modal.component";
import { ProfileService } from "../profile/profile.service";
import { memberInWalksProgramme, memberLeadsWalks, walkLeaderSource } from "../../../functions/member-walk-leading";
import { membershipNumbersWithoutEmail } from "../../../functions/member-head-office-email";
import { WalksAndEventsService } from "../../../services/walks-and-events/walks-and-events.service";
import { SalesforceConfigService } from "../../../services/salesforce/salesforce-config.service";
import { SalesforceConfig } from "../../../models/salesforce.model";
import { SystemConfigService } from "../../../services/system/system-config.service";
import { MailProvider, SystemConfig, UNCATEGORISED_VOLUNTEER_ROLES_HEADING } from "../../../models/system.model";
import { ListInfo, MailMessagingConfig, MemberAdminModalTab, UnsubscribeHistoryEntry } from "../../../models/mail.model";
import { MailMessagingService } from "../../../services/mail/mail-messaging.service";
import { MailService } from "../../../services/mail/mail.service";
import { uniq } from "es-toolkit/compat";
import { MemberBulkLoadAuditService } from "../../../services/member/member-bulk-load-audit.service";
import { MemberAuthAuditService } from "../../../services/member/member-auth-audit.service";
import {
  emptyLastLoginIndex,
  lastLoginIndex,
  lastLoginTimeFor,
  LastLoginIndex,
  memberHasLoggedIn,
  memberProfileConfirmed
} from "../../../functions/member-latest-login";
import { MemberDefaultsService } from "../../../services/member/member-defaults.service";
import { MailchimpConfig } from "../../../models/mailchimp.model";
import { MailchimpConfigService } from "../../../services/mailchimp-config.service";
import { faUserPlus, faArrowsRotate, faTrashCan, faXmark, faCheckDouble, faSquareMinus, faAnglesLeft, faAngleLeft, faAngleRight, faAnglesRight, faCopy, faEnvelope, faPhone, faComment, faShareNodes, faUserCheck, faUserXmark } from "@fortawesome/free-solid-svg-icons";
import { faWhatsapp } from "@fortawesome/free-brands-svg-icons";
import { ContactAction, ContactActionDropdownComponent } from "../../../modules/common/contact-action-dropdown/contact-action-dropdown";
import { ClipboardService } from "../../../services/clipboard.service";
import { MailListUpdaterService } from "../../../services/mail/mail-list-updater.service";
import { PageComponent } from "../../../page/page.component";
import { FontAwesomeModule } from "@fortawesome/angular-fontawesome";
import { FormsModule } from "@angular/forms";
import { NgClass, TitleCasePipe } from "@angular/common";
import { SwitchIconComponent } from "../system-settings/committee/switch-icon";
import { DisplayDateNoDayPipe } from "../../../pipes/display-date-no-day.pipe";
import { NgOptgroupTemplateDirective, NgSelectComponent } from "@ng-select/ng-select";
import { meaningfulAlias, memberFullName, memberNameCounts, trimmedNamePart } from "../../../functions/member-names";
import { StringUtilsService } from "../../../services/string-utils.service";
import { ActivatedRoute, Router } from "@angular/router";
import { UrlService } from "../../../services/url.service";
import { PathSegment } from "../../../models/content-text.model";
import { UiActionsService } from "../../../services/ui-actions.service";
import { MemberTerm, WalkLeaderSource } from "../../../models/member.model";
import { siteMemberLabel } from "../../../functions/site-membership";
import { volunteerRoleGroups, volunteerRoleList, volunteerWithoutRole } from "../../../functions/volunteer-roles";
import { MessageType, ProgressResponse } from "../../../models/websocket.model";
import { WebSocketClientService } from "../../../services/websockets/websocket-client.service";
import { TooltipDirective } from "ngx-bootstrap/tooltip";
import { SearchInputComponent } from "../../../modules/common/search-input/search-input";

const QUERY_SPECS: QueryParamSpecs = {
  [StoredValue.SEARCH]: QUERY_TEXT,
  [StoredValue.SORT]: QUERY_KEBAB,
  [StoredValue.SORT_ORDER]: QUERY_KEBAB,
  [StoredValue.MEMBER]: QUERY_ID,
  [StoredValue.MEMBER_ID]: QUERY_ID,
  [StoredValue.MODAL_TAB]: queryEnum(MemberAdminModalTab),
  [StoredValue.SHOW_IGNORED_MEMBERS]: QUERY_BOOLEAN,
  [StoredValue.FILTER]: QUERY_KEBAB
};

@Component({
    selector: "app-member-admin",
    templateUrl: "./member-admin.component.html",
    styleUrls: ["./member-admin.component.sass"],
    imports: [PageComponent, FontAwesomeModule, FormsModule, NgClass, SwitchIconComponent, TitleCasePipe, DisplayDateNoDayPipe, ContactActionDropdownComponent, NgSelectComponent, NgOptgroupTemplateDirective, SearchInputComponent, PaginationComponent, TooltipDirective]
})
export class MemberAdminComponent implements OnInit, OnDestroy {

  private loggerFactory = inject(LoggerFactory);
  private logger: Logger = this.loggerFactory.createLogger("MemberAdminComponent", NgxLoggerLevel.ERROR);
  private apiResponseProcessorLogger: Logger = this.loggerFactory.createLogger("MemberAdminComponentResponseProcessor", NgxLoggerLevel.ERROR);
  protected stringUtilsService: StringUtilsService = inject(StringUtilsService);
  private mailchimpConfigService = inject(MailchimpConfigService);
  private memberService = inject(MemberService);
  private apiResponseProcessor = inject(ApiResponseProcessor);
  private mailListUpdaterService = inject(MailListUpdaterService);
  private searchFilterPipe = inject(SearchFilterPipe);
  private modalService = inject(BsModalService);
  private mailMessagingService = inject(MailMessagingService);
  private mailService = inject(MailService);
  private notifierService = inject(NotifierService);
  private systemConfigService = inject(SystemConfigService);
  private memberBulkLoadAuditService = inject(MemberBulkLoadAuditService);
  private memberAuthAuditService = inject(MemberAuthAuditService);
  private dateUtils = inject(DateUtilsService);
  private memberDefaultsService = inject(MemberDefaultsService);
  private walksAndEventsService = inject(WalksAndEventsService);
  private salesforceConfigService = inject(SalesforceConfigService);
  private walkLeaderSource = WalkLeaderSource.WALKS_PROGRAMME;
  private walkLeaders: Set<string> | null = null;
  private walkLeadersLoad: Promise<void> | null = null;
  private walkLeadersLoadFailed = false;
  private profileService = inject(ProfileService);
  private memberLoginService = inject(MemberLoginService);
  private webSocketClientService = inject(WebSocketClientService);
  private searchChangeObservable: Subject<string> = new Subject<string>();
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private urlService = inject(UrlService);
  private uiActionsService: UiActionsService = inject(UiActionsService);
  private clipboardService = inject(ClipboardService);
  public mailchimpConfig: MailchimpConfig;
  protected mailMessagingConfig: MailMessagingConfig;
  private latestMemberBulkLoadAudit: MemberBulkLoadAudit;
  private notify: AlertInstance;
  public notifyTarget: AlertTarget = {};
  private today: number;
  public members: Member[] = [];
  private resultsNameCountsCache: {results: Member[]; counts: Map<string, number>} | null = null;
  public bulkDeleteMarkedMemberIds: string[] = [];
  private unsubscribeHistoryByMemberId = new Map<string, Set<number>>();
  public quickSearch = "";
  public showIgnoredMembers = false;
  public ignoredMembersCount = 0;
  public currentPageMembers: Member[] = [];
  public pageNumber = 1;
  public readonly pageSize = MEMBER_ADMIN_PAGE_SIZE;
  public memberFilter: MemberTableFilter;
  filters: any;
  private subscriptions: Subscription[] = [];
  public confirm = new Confirm();
  public systemConfig: SystemConfig;
  protected readonly MailProvider = MailProvider;
  protected readonly faUserXmark = faUserXmark;
  protected readonly faUserCheck = faUserCheck;
  protected readonly faEnvelope = faEnvelope;
  protected readonly faUserPlus = faUserPlus;
  protected readonly faArrowsRotate = faArrowsRotate;
  protected readonly faTrashCan = faTrashCan;
  protected readonly faXmark = faXmark;
  protected readonly faCheckDouble = faCheckDouble;
  protected readonly faSquareMinus = faSquareMinus;
  protected readonly faAnglesLeft = faAnglesLeft;
  protected readonly faAngleLeft = faAngleLeft;
  protected readonly faAngleRight = faAngleRight;
  protected readonly faAnglesRight = faAnglesRight;
  protected readonly MemberTerm = MemberTerm;
  private storedSortField = "";
  private storedSortDescending = false;
  private storedSortParamField = "";
  private storedFilterTitleParam = "";
  private pendingMembershipNumberToOpen: string | null = null;
  private lastOpenedMembershipNumber: string | null = null;
  private lastLoginIndex: LastLoginIndex = emptyLastLoginIndex();
  private bulkLoadMembershipNumbers = new Set<string>();
  private noHeadOfficeEmailMembershipNumbers = new Set<string>();
  private phoneActionsByMember = new WeakMap<Member, ContactAction[]>();
  private emailActionsByMember = new WeakMap<Member, ContactAction[]>();
  private membersLoad: Promise<Member[]> | null = null;
  public membersLoaded = false;

  async ngOnInit() {
    this.subscriptions.push(this.route.queryParamMap.subscribe(params => {
      const searchParam = queryValueFrom(params, StoredValue.SEARCH, QUERY_SPECS[StoredValue.SEARCH]);
      const sortFieldParam = queryValueFrom(params, StoredValue.SORT, QUERY_SPECS[StoredValue.SORT]);
      const sortOrderParam = queryValueFrom(params, StoredValue.SORT_ORDER, QUERY_SPECS[StoredValue.SORT_ORDER]);
      const membershipNumberParam = queryValueFrom(params, StoredValue.MEMBER_ID, QUERY_SPECS[StoredValue.MEMBER_ID]);
      if (!membershipNumberParam) {
        this.lastOpenedMembershipNumber = null;
      } else if (membershipNumberParam !== this.lastOpenedMembershipNumber) {
        this.pendingMembershipNumberToOpen = membershipNumberParam;
        this.openPendingMemberIfReady();
      }
      if (!isNull(searchParam)) {
        this.quickSearch = searchParam;
        this.uiActionsService.saveValueFor(StoredValue.SEARCH, this.quickSearch);
      } else {
        this.quickSearch = this.uiActionsService.initialValueFor(StoredValue.SEARCH, "") as string;
      }
      const storedSortField = sortFieldParam
        ? this.resolveSortField(sortFieldParam)
        : this.uiActionsService.initialValueFor(StoredValue.SORT, "") as string;
      const storedSortOrder = sortOrderParam || this.uiActionsService.initialValueFor(StoredValue.SORT_ORDER, "") as string;
      this.storedSortParamField = sortFieldParam || "";
      this.parseStoredSort(storedSortField, storedSortOrder);
      const showIgnoredParam = queryValueFrom(params, StoredValue.SHOW_IGNORED_MEMBERS, QUERY_SPECS[StoredValue.SHOW_IGNORED_MEMBERS]);
      this.showIgnoredMembers = isNull(showIgnoredParam)
        ? this.uiActionsService.initialBooleanValueFor(StoredValue.SHOW_IGNORED_MEMBERS, false)
        : showIgnoredParam === "true";
      this.storedFilterTitleParam = queryValueFrom(params, StoredValue.FILTER, QUERY_SPECS[StoredValue.FILTER]) || "";
      this.applySelectedFilterFromParam();
    }));
    this.notify = this.notifierService.createAlertInstance(this.notifyTarget);
    this.logger.info("subscribing to systemConfigService events");
    this.subscriptions.push(this.systemConfigService.events().subscribe((systemConfig: SystemConfig) => {
      this.systemConfig = systemConfig;
      this.logger.debug("retrieved systemConfig", systemConfig);
      this.generateFilters();
    }));
    this.subscriptions.push(this.salesforceConfigService.events().subscribe((salesforceConfig: SalesforceConfig) => {
      this.walkLeaderSource = walkLeaderSource(salesforceConfig?.enabled);
      this.applyFilterToMembers();
    }));
    void this.salesforceConfigService.refresh();
    this.subscriptions.push(this.profileService.subscribeToLogout(this.logger));
    this.logger.off("ngOnInit");
    this.notify.setBusy();
    this.today = this.dateUtils.dateTimeNowNoTime().toMillis();
    this.subscriptions.push(this.searchChangeObservable.pipe(debounceTime(250))
      .pipe(distinctUntilChanged())
      .subscribe(searchTerm => this.applyFilterFromFirstPage(searchTerm)));
    this.memberLoginService.showLoginPromptWithRouteParameter("expenseId");
    this.logger.off("this.memberFilter:", this.memberFilter);
    this.generateFilters();
    this.subscriptions.push(this.memberService.changeNotifications().subscribe(apiResponse => {
      if (apiResponse.error) {
        this.logger.warn("received error:", apiResponse.error);
      } else if (apiResponse.action === ApiAction.QUERY) {
        this.logger.info("ignoring query notification so a partial read never replaces the table");
      } else {
        this.members = this.apiResponseProcessor.processResponse(this.apiResponseProcessorLogger, this.members, apiResponse);
        this.applyFilterToMembers();
        this.openPendingMemberIfReady();
      }
    }));
    const membersLoad = this.refreshMembers();
    const [mailchimpConfig, latestMemberBulkLoadAudit] = await Promise.all([
      this.mailchimpConfigService.getConfig(),
      this.memberBulkLoadAuditService.findLatestBulkLoadAuditMembershipNumbers()
    ]);
    this.mailchimpConfig = mailchimpConfig;
    this.latestMemberBulkLoadAudit = latestMemberBulkLoadAudit;
    this.bulkLoadMembershipNumbers = new Set((latestMemberBulkLoadAudit?.members || [])
      .map(memberInAudit => memberInAudit.membershipNumber)
      .filter(membershipNumber => !!membershipNumber));
    this.noHeadOfficeEmailMembershipNumbers = new Set(membershipNumbersWithoutEmail(latestMemberBulkLoadAudit?.members));
    await membersLoad;
    this.applyFilterToMembers();
    this.refreshUnsubscribeHistory();
    this.subscriptions.push(this.memberService.deletionNotifications().subscribe(apiResponse => {
      if (apiResponse.error) {
        this.logger.warn("received error:", apiResponse.error);
      } else {
        this.members = this.apiResponseProcessor.processResponse(this.apiResponseProcessorLogger, this.members, apiResponse);
        this.applyFilterToMembers();
      }
    }));
    this.subscriptions.push(this.mailMessagingService.events()
      .subscribe((mailMessagingConfig: MailMessagingConfig) => {
        this.mailMessagingConfig = mailMessagingConfig;
        this.logger.info("retrieved MailMessagingConfig event:", mailMessagingConfig?.mailConfig);
        this.generateFilters();
        if (this.members.length === 0) {
          this.refreshMembers();
        } else {
          this.applyFilterToMembers();
        }
      }));
  }

  private generateFilters() {
    const filter1: TableFilterItem[] = [
      {
        title: ALL_MEMBERS_FILTER_TITLE, filter: SELECT_ALL
      },
      {
        title: `Active ${this.siteMemberLabel()}`, group: MEMBERSHIP_FILTER_GROUP, filter: this.memberService.filterFor.GROUP_MEMBERS
      },
      {
        title: IGNORED_MEMBERS_FILTER_TITLE, group: MEMBERSHIP_FILTER_GROUP, filter: (member: Member) => ignoredMember(member)
      }];
    const filter2: TableFilterItem[] = this.subscribedToLists();
    const filter3: TableFilterItem[] = [
      {
        title: "Membership Date Active/Not set",
        group: "From Ramblers Supplied Data",
        filter: (member: Member) => !member.membershipExpiryDate || (member.membershipExpiryDate >= this.today)
      },
      {
        title: "Membership Date Expired",
        group: "From Ramblers Supplied Data",
        filter: (member: Member) => member.membershipExpiryDate < this.today
      },
      {
        title: NOT_RECEIVED_IN_LAST_RAMBLERS_BULK_LOAD,
        group: "From Ramblers Supplied Data",
        filter: (member: Member) => !this.receivedInLastBulkLoad(member)
      },
      {
        title: "Was received in last Ramblers Bulk Load",
        group: "From Ramblers Supplied Data",
        filter: (member: Member) => this.receivedInLastBulkLoad(member)
      },
      {
        title: "Email Marketing Consent Given",
        group: "From Ramblers Supplied Data",
        filter: (member: Member) => member.emailMarketingConsent
      },
      {
        title: "Email Marketing Consent Not Given",
        group: "From Ramblers Supplied Data",
        filter: (member: Member) => !member.emailMarketingConsent
      },
      {
        title: "Email Marketing Consent Not Given and Subscribed to Email Lists",
        group: "From Ramblers Supplied Data",
        filter: (member: Member) => !member.emailMarketingConsent && this.mailListUpdaterService.memberSubscribedToAnyList(member)
      },
      {
        title: WALK_LEADER_FILTER_TITLE,
        group: "From Ramblers Supplied Data",
        filter: (member: Member) => this.isWalkLeader(member)
      },
      {
        title: NO_HEAD_OFFICE_EMAIL_FILTER_TITLE,
        group: "From Ramblers Supplied Data",
        filter: (member: Member) => this.noEmailFromHeadOffice(member)
      },
      {
        title: "Blocked from receiving email",
        group: "From Ramblers Supplied Data",
        filter: (member: Member) => !!member.emailBlock
      },
      {
        title: "Unsubscribed from a list (was on, now off)",
        group: "From Ramblers Supplied Data",
        filter: (member: Member) => this.memberHasUnsubscribeHistoryAndIsOff(member)
      },
      {
        title: MemberAdminSiteUseFilter.NEVER_LOGGED_IN,
        group: MEMBER_ADMIN_SITE_USE_FILTER_GROUP,
        filter: (member: Member) => !memberHasLoggedIn(member, this.lastLoginIndex)
      },
      {
        title: MemberAdminSiteUseFilter.HAS_LOGGED_IN,
        group: MEMBER_ADMIN_SITE_USE_FILTER_GROUP,
        filter: (member: Member) => memberHasLoggedIn(member, this.lastLoginIndex)
      },
      {
        title: MemberAdminSiteUseFilter.PROFILE_NOT_CONFIRMED,
        group: MEMBER_ADMIN_SITE_USE_FILTER_GROUP,
        filter: (member: Member) => !memberProfileConfirmed(member)
      },
      {
        title: MemberAdminSiteUseFilter.PROFILE_CONFIRMED,
        group: MEMBER_ADMIN_SITE_USE_FILTER_GROUP,
        filter: (member: Member) => memberProfileConfirmed(member)
      },
      {
        title: "Password Expired", group: "Other Settings", filter: (member: Member) => member.expiredPassword
      },
      {
        title: "Opted out of photographs and video",
        group: "Other Settings",
        filter: (member: Member) => member.photoVideoOptOut
      },
      {
        title: "Walk Admin", group: "Administrators", filter: (member: Member) => member.walkAdmin
      },
      {
        title: "Volunteer Admin", group: "Administrators", filter: (member: Member) => member.volunteerAdmin
      },
      ...this.groupFilters(),
      ...this.volunteerRoleFilters(),
      {
        title: "Walk Change Notifications",
        group: "Administrators",
        filter: (member: Member) => member.walkChangeNotifications
      },
      {
        title: "Social Admin", group: "Administrators", filter: (member: Member) => member.socialAdmin
      },
      {
        title: "Member Admin", group: "Administrators", filter: (member: Member) => member.memberAdmin
      },
      {
        title: "Finance Admin", group: "Administrators", filter: (member: Member) => member.financeAdmin
      },
      {
        title: "File Admin", group: "Administrators", filter: (member: Member) => member.fileAdmin
      },
      {
        title: "Treasury Admin", group: "Administrators", filter: (member: Member) => member.treasuryAdmin
      },
      {
        title: "Content Admin", group: "Administrators", filter: (member: Member) => member.contentAdmin
      },
      ...(annualReviewsEnabled(this.systemConfig) ? [{
        title: "Annual Review Admin", group: "Administrators", filter: (member: Member) => member.annualReviewAdmin
      }] : []),
      {
        title: "Committee Member", group: "Administrators", filter: (member: Member) => member.committee
      },
      {
        title: "Not Committee Member", group: "Administrators", filter: (member: Member) => !member.committee
      }
    ];
    const previousResults = this.memberFilter?.results || [];
    this.memberFilter = {
      sortField: this.memberFilter?.sortField || "memberName",
      sortFunction: this.memberFilter?.sortFunction || MEMBER_SORT,
      reverseSort: this.memberFilter?.reverseSort || false,
      sortDirection: this.memberFilter?.sortDirection || ASCENDING,
      results: previousResults,
      availableFilters: (filter1.concat(filter2 || []).concat(filter3)).filter(item => item)
    };
    this.applyStoredSort();
    this.logger.info("filters:", filter1, filter2, filter3);
    this.memberFilter.selectedFilter = this.resolveSelectedFilter();
  }

  private resolveSelectedFilter() {
    const available = this.memberFilter.availableFilters;
    const wantedKebab = this.storedFilterTitleParam
      || (this.uiActionsService.initialValueFor(StoredValue.FILTER, "") as string);
    const matched = wantedKebab
      ? available.find(filter => this.stringUtilsService.kebabCase(filter.title) === wantedKebab)
      : null;
    return matched ?? available[0];
  }

  private applySelectedFilterFromParam() {
    if (!this.memberFilter) {
      return;
    }
    const target = this.resolveSelectedFilter();
    if (target && target !== this.memberFilter.selectedFilter) {
      this.memberFilter.selectedFilter = target;
      this.applyFilterToMembers();
    }
  }

  ngOnDestroy(): void {
    this.subscriptions.forEach(subscription => subscription.unsubscribe());
  }

  isWalkLeader(member: Member): boolean {
    return this.walkLeaderSource === WalkLeaderSource.HEAD_OFFICE ? memberLeadsWalks(member) : memberInWalksProgramme(member, this.walkLeaders);
  }

  private walkLeaderFilterSelected(): boolean {
    return this.memberFilter?.selectedFilter?.title === WALK_LEADER_FILTER_TITLE && this.walkLeaderSource === WalkLeaderSource.WALKS_PROGRAMME;
  }

  private loadWalkLeadersIfFiltering(): void {
    if (this.walkLeaderFilterSelected() && !this.walkLeaders && !this.walkLeadersLoad) {
      this.walkLeadersLoadFailed = false;
      this.walkLeadersLoad = this.walksAndEventsService.queryWalkLeaders()
        .then(walkLeaders => {
          this.walkLeaders = new Set(walkLeaders);
          this.applyFilterToMembers();
        })
        .catch(error => {
          this.walkLeadersLoadFailed = true;
          this.logger.error("loadWalkLeadersIfFiltering:failed", error);
        })
        .finally(() => this.walkLeadersLoad = null);
    }
  }

  walkLeadersLoading(): boolean {
    return this.walkLeaderFilterSelected() && !!this.walkLeadersLoad;
  }

  walkLeadersUnavailable(): boolean {
    return this.walkLeaderFilterSelected() && this.walkLeadersLoadFailed;
  }

  private async refreshUnsubscribeHistory(): Promise<void> {
    try {
      const entries: UnsubscribeHistoryEntry[] = await this.mailService.queryUnsubscribeHistory();
      this.unsubscribeHistoryByMemberId.clear();
      entries.forEach(entry => {
        this.unsubscribeHistoryByMemberId.set(entry.memberId, new Set(entry.listIds));
      });
      if (this.memberFilter?.selectedFilter?.title === "Unsubscribed from a list (was on, now off)") {
        this.applyFilterToMembers();
      }
    } catch (error) {
      this.logger.error("refreshUnsubscribeHistory:failed", error);
    }
  }

  memberHasUnsubscribeHistoryAndIsOff(member: Member): boolean {
    const listIds = this.unsubscribeHistoryByMemberId.get(member.id);
    if (!listIds || listIds.size === 0) return false;
    const subscriptions = member.mail?.subscriptions || [];
    const currentlySubscribedIds = new Set(subscriptions.filter(sub => sub.subscribed).map(sub => sub.id));
    for (const listId of listIds) {
      if (listId === 0) {
        if (currentlySubscribedIds.size === 0) return true;
        continue;
      }
      if (!currentlySubscribedIds.has(listId)) return true;
    }
    return false;
  }

  onSearchChange(searchEntry: string) {
    this.logger.off("received searchEntry:" + searchEntry);
    this.searchChangeObservable.next(searchEntry);
  }

  applyFilterToMembers(searchTerm?: string) {
    if (this.memberFilter) {
      this.loadWalkLeadersIfFiltering();
      this.notify.setBusy();
      const filter = this.memberFilter?.selectedFilter?.filter;
      const sort = this.memberFilter.sortFunction;
      this.logger.off("applyFilterToMembers:filter:", filter, "sort:", sort, "reverseSort:", this.memberFilter.reverseSort);
      const members = sortBy(this.searchFilterPipe.transform(this.visibleMembers().filter(filter), this.quickSearch), sort);
      this.memberFilter.results = this.memberFilter.reverseSort ? members.reverse() : members;
      this.ignoredMembersCount = this.members.filter(member => ignoredMember(member)).length;
      this.showCurrentPage();
      this.logger.off("applyFilterToMembers:searchTerm:", searchTerm, "filterParameters.quickSearch:", this.quickSearch, "filtered", this.members.length, "members ->", this.memberFilter.results.length, "sort", sort, "this.memberFilter.reverseSort", this.memberFilter.reverseSort);
      this.notify.clearBusy();
      this.persistFilters();
    }
  }

  applyFilterFromFirstPage(searchTerm?: string) {
    this.pageNumber = 1;
    this.applyFilterToMembers(searchTerm);
  }

  pageChanged(event: PageChangedEvent) {
    this.pageNumber = event.page;
    this.showCurrentPage();
  }

  private showCurrentPage() {
    const results = this.memberFilter?.results ?? [];
    const pageCount = Math.max(1, Math.ceil(results.length / this.pageSize));
    this.pageNumber = Math.min(Math.max(1, this.pageNumber), pageCount);
    const startIndex = (this.pageNumber - 1) * this.pageSize;
    this.currentPageMembers = results.slice(startIndex, startIndex + this.pageSize);
  }

  private openPendingMemberIfReady(): void {
    if (!this.pendingMembershipNumberToOpen || this.members.length === 0) return;
    const pendingMembershipNumber = this.pendingMembershipNumberToOpen;
    this.pendingMembershipNumberToOpen = null;
    const target = this.members.find(candidate => candidate.membershipNumber === pendingMembershipNumber || candidate.id === pendingMembershipNumber);
    if (target) {
      void this.showMemberDialog(target, EditMode.EDIT);
    } else {
      this.logger.warn("openPendingMemberIfReady: no member with membershipNumber", pendingMembershipNumber);
      this.router.navigate([], {
        relativeTo: this.route,
        queryParams: encodedQueryParams({[StoredValue.MEMBER_ID]: null}, QUERY_SPECS),
        queryParamsHandling: "merge",
        replaceUrl: true
      });
    }
  }

  async showMemberDialog(member: Member, editMode: EditMode) {
    this.notify.hide();
    const fullMember = await this.fullMemberFor(member);
    if (fullMember) {
      await this.openMemberDialog(member, fullMember, editMode);
    } else {
      this.notify.error({
        title: "Edit Member",
        message: `The record for ${this.memberLabel(member)} could not be loaded. It may have been deleted - reload the page and try again.`
      });
    }
  }

  private async openMemberDialog(member: Member, fullMember: Member, editMode: EditMode) {
    const memberIdentifier = member.membershipNumber || member.id;
    this.lastOpenedMembershipNumber = memberIdentifier || null;
    const needsModalTab = !queryValueFrom(this.route.snapshot.queryParamMap, StoredValue.MODAL_TAB, QUERY_SPECS[StoredValue.MODAL_TAB]);
    if (memberIdentifier || needsModalTab) {
      await this.router.navigate([], {
        relativeTo: this.route,
        queryParams: encodedQueryParams({
          ...(memberIdentifier ? {[StoredValue.MEMBER_ID]: memberIdentifier} : {}),
          ...(needsModalTab ? {[StoredValue.MODAL_TAB]: MemberAdminModalTab.CONTACT} : {})
        }, QUERY_SPECS),
        queryParamsHandling: "merge"
      });
    }
    const config = {
      class: "modal-xl",
      animated: false,
      show: true,
      initialState: {
        editMode,
        lastBulkLoadDate: this.latestMemberBulkLoadAudit?.createdDate,
        receivedInLastBulkLoad: this.receivedInLastBulkLoad(fullMember),
        member: fullMember,
        members: this.members,
      }
    };
    this.logger.info("showMemberDialog:config:", config);
    this.modalService.show(MemberAdminModalComponent, config);
  }

  private async fullMemberFor(member: Member): Promise<Member | null> {
    if (member.id) {
      this.notify.setBusy();
      try {
        const fullMember = await this.memberService.getById(member.id);
        return fullMember?.id ? fullMember : null;
      } catch (error) {
        this.logger.error("fullMemberFor:failed", member.id, error);
        return null;
      } finally {
        this.notify.clearBusy();
      }
    } else {
      return cloneDeep(member);
    }
  }

  showSendEmailsDialog() {
    this.notify.hide();
    void this.urlService.navigateTo([...this.urlService.pathSegments(), PathSegment.EMAIL_COMPOSER]);
  }

  composeEmailToMember(memberId: string) {
    this.notify.hide();
    void this.urlService.navigateTo([...this.urlService.pathSegments(), PathSegment.EMAIL_COMPOSER], encodedQueryParams({[StoredValue.MEMBER]: memberId}, QUERY_SPECS));
  }

applySortTo(field: string, filterSource: MemberTableFilter) {
    this.logger.off("sorting by field", field, "current value of filterSource", filterSource);
    filterSource.sortField = field;
    filterSource.sortFunction = this.deriveSortFunction(field);
    filterSource.reverseSort = !filterSource.reverseSort;
    filterSource.sortDirection = filterSource.reverseSort ? DESCENDING : ASCENDING;
    this.logger.off("sorting by field", field, "new value of filterSource", filterSource);
    this.applyFilterFromFirstPage();
  }

  private deriveSortFunction(field: string) {
    if (field === "memberName") {
      return MEMBER_SORT;
    } else if (field === "markedForDelete") {
      return (member: Member) => this.markedForDelete(member.id);
    } else if (field === "lastLoginTime") {
      return (member: Member) => lastLoginTimeFor(member, this.lastLoginIndex) ?? 0;
    } else if (field === "profileSettingsConfirmedAt") {
      return (member: Member) => member.profileSettingsConfirmedAt ?? 0;
    } else if (this.mailMessagingConfig?.brevo?.lists?.lists.map(listInfo => listInfo.name).includes(field)) {
      return (member: Member) => member.mail?.subscriptions?.find(sub => sub.id === this.mailMessagingConfig?.brevo?.lists?.lists?.find(item => item.name === field)?.id)?.subscribed;
    } else {
      return field;
    }
  }

  sortMembersBy(field: string) {
    this.applySortTo(field, this.memberFilter);
  }

  showMembersColumn(field: string) {
    return this.memberFilter.sortField === field;
  }

  addMember() {
    const member: Member = {} as Member;
    this.memberDefaultsService.applyDefaultMailSettingsToMember(member, this.systemConfig, this.mailMessagingConfig);
    member.groupMember = true;
    member.socialMember = true;
    void this.showMemberDialog(member, EditMode.ADD_NEW);
  }

  editMember(member: Member) {
    void this.showMemberDialog(member, EditMode.EDIT);
  }

  onFilterChange(memberFilter: TableFilterItem) {
    if (memberFilter) {
      this.memberFilter.selectedFilter = memberFilter;
      this.applyFilterFromFirstPage();
    } else {
      this.clearSearchAndFilter();
    }
  }

  clearSearchAndFilter() {
    this.quickSearch = "";
    this.searchChangeObservable.next("");
    this.memberFilter.selectedFilter = this.allMembersFilter();
    this.applyFilterFromFirstPage();
  }

  searchOrFilterActive(): boolean {
    return !!this.quickSearch || this.filterIsActive();
  }

  filterIsActive(): boolean {
    return this.memberFilter?.selectedFilter?.title !== ALL_MEMBERS_FILTER_TITLE;
  }

  private allMembersFilter(): TableFilterItem {
    return this.memberFilter.availableFilters.find(filter => filter.title === ALL_MEMBERS_FILTER_TITLE)
      ?? this.memberFilter.availableFilters[0];
  }

  refreshMembers(memberFilter?: TableFilterItem) {
    if (memberFilter) {
      this.memberFilter.selectedFilter = memberFilter;
    }
    if (this.membersLoad) {
      return this.membersLoad;
    } else if (this.memberLoginService.allowMemberAdminEdits()) {
      this.notify.setBusy();
      this.membersLoad = Promise.all([
        this.memberService.adminTableMembers(),
        this.latestLoginIndex()
      ]).then(([refreshedMembers, latestLoginIndex]) => {
        this.members = refreshedMembers;
        this.lastLoginIndex = latestLoginIndex;
        this.membersLoaded = true;
        this.generateFilters();
        this.logger.off("refreshMembers:found", refreshedMembers.length, "members");
        this.applyFilterToMembers();
        this.openPendingMemberIfReady();
        return this.members;
      }).finally(() => {
        this.membersLoad = null;
        this.notify.clearBusy();
      });
      return this.membersLoad;
    } else {
      return Promise.resolve(this.members);
    }
  }

  private async latestLoginIndex(): Promise<LastLoginIndex> {
    try {
      return lastLoginIndex(await this.memberAuthAuditService.latestLoginTimes());
    } catch (error) {
      this.logger.error("refreshMembers:latestLoginTimes failed", error);
      return emptyLastLoginIndex();
    }
  }

  beginBulkMemberDelete() {
    this.confirm.as(ConfirmType.BULK_DELETE);
    this.notifyDeletionInstructions();
  }

  private notifyDeletionInstructions() {
    this.notify.warning({
      title: "Member Bulk Delete Started",
      message: "Select individual members to include/exclude in bulk delete by clicking the leftmost column on a member. Or click Select All button to mark all " + this.memberFilter.results.length + " members for deletion. When you have completed your selection, click Confirm Deletion of " + this.bulkDeleteMarkedMemberIds.length + " members to physically delete them, or Cancel to exit the process without making any changes."
    });
  }

  cancelBulkDelete() {
    this.confirm.clear();
    this.deselectAllForBulkDelete();
    this.notify.hide();
  }

  async confirmBulkDelete() {
    const memberCount: string = this.stringUtilsService.pluraliseWithCount(this.bulkDeleteMarkedMemberIds.length, "member");
    this.notify.progress({
      title: "Member Bulk Delete",
      message: `Deleting ${memberCount} and synchronising email lists - this can take a few minutes for large selections, please wait`,
      percent: 0,
      completed: 0,
      total: this.bulkDeleteMarkedMemberIds.length
    }, true);
    await this.webSocketClientService.connect();
    const progressSubscription = this.webSocketClientService
      .receiveMessages<ProgressResponse>(MessageType.MEMBER_BULK_DELETE_PROGRESS)
      .subscribe(progress => {
        if (progress) {
          this.notify.progress({
            title: "Member Bulk Delete",
            message: progress.message,
            percent: progress.percent,
            completed: progress.completed,
            total: progress.total
          }, true);
        }
      });
    try {
      const deletedMembers = await this.memberService.bulkDelete(this.bulkDeleteMarkedMemberIds);
      this.logger.info("deletedMembers:", deletedMembers);
      this.notify.progress({
        title: "Member Bulk Delete",
        message: "Refreshing member list"
      }, true);
      await this.refreshMembers();
      this.notify.progress({
        title: "Member Bulk Delete",
        message: "Synchronising remaining email lists"
      }, true);
      await this.updateLists();
      this.notify.success({
        title: "Member Bulk Delete",
        message: `Finished deleting ${memberCount}`
      });
    } catch (error) {
      this.logger.error("confirmBulkDelete failed:", error);
      this.notify.error({
        title: "Member Bulk Delete",
        message: this.stringUtilsService.stringify(error),
        continue: true
      });
    } finally {
      progressSubscription.unsubscribe();
      this.confirm.clear();
      this.bulkDeleteMarkedMemberIds = [];
      this.notify.clearBusy();
    }
  }

  updateListsTitle(): string {
    return this.memberDefaultsService.updateListsTitle(this.systemConfig);
  }

  public async updateLists() {
    this.notify.setBusy();
    try {
      const fullMembers = await this.memberService.all();
      await this.memberDefaultsService.updateLists(this.systemConfig, this.notify, fullMembers);
    } finally {
      this.notify.clearBusy();
    }
  }

  selectAllForBulkDelete() {
    const itemsToAdd = this.memberFilter.results.map(item => item.id);
    this.logger.info("markAllForBulkDelete:itemsToAdd:", itemsToAdd);
    this.bulkDeleteMarkedMemberIds = uniq(this.bulkDeleteMarkedMemberIds.concat(itemsToAdd));
    this.notifyDeletionInstructions();
  }

  deselectAllForBulkDelete() {
    const itemsToRemove = this.memberFilter.results.map((member: Member) => member.id);
    this.logger.info("markNoneForBulkDelete:itemsToRemove:", itemsToRemove);
    this.bulkDeleteMarkedMemberIds = this.bulkDeleteMarkedMemberIds.filter(item => !itemsToRemove.includes(item));
    this.notifyDeletionInstructions();
  }

  markedForDelete(memberId: string): boolean {
    return this.bulkDeleteMarkedMemberIds.includes(memberId);
  }

  toggleDeletionMarker(memberId: string): void {
    if (this.markedForDelete(memberId)) {
      this.bulkDeleteMarkedMemberIds = this.bulkDeleteMarkedMemberIds.filter(item => item !== memberId);
    } else {
      this.bulkDeleteMarkedMemberIds.push(memberId);
    }
    this.notifyDeletionInstructions();
  }

  subscriptionFor(member: Member, listInfo: ListInfo): boolean {
    return member?.mail?.subscriptions?.find(sub => sub.id === listInfo.id)?.subscribed;
  }

  noEmailFromHeadOffice(member: Member): boolean {
    return !!member?.membershipNumber && this.noHeadOfficeEmailMembershipNumbers.has(member.membershipNumber);
  }

  receivedInLastBulkLoad(member: Member): boolean {
    return !!member?.membershipNumber && this.bulkLoadMembershipNumbers.has(member.membershipNumber);
  }

  lastLoginTime(member: Member): number | null {
    return lastLoginTimeFor(member, this.lastLoginIndex);
  }

  private groupFilters(): TableFilterItem[] {
    const groupNames = new Map((this.systemConfig?.area?.groups ?? []).map(group => [group.groupCode, group.name]));
    const codes = uniq(this.visibleMembers().flatMap(member => member.groupCodes ?? [])).sort();
    return codes.map(code => ({
      title: groupNames.get(code) ? `${code} ${groupNames.get(code)}` : code,
      group: GROUPS_FILTER_GROUP,
      filter: (member: Member) => (member.groupCodes ?? []).includes(code)
    }));
  }

  private volunteerRoleFilters(): TableFilterItem[] {
    const roles = uniq(this.visibleMembers().flatMap(member => volunteerRoleList(member))).sort();
    const anyRole: TableFilterItem[] = roles.length === 0 ? [] : [
      {title: "Any volunteer role", group: UNCATEGORISED_VOLUNTEER_ROLES_HEADING, filter: (member: Member) => volunteerRoleList(member).length > 0}
    ];
    const noRole: TableFilterItem[] = this.visibleMembers().some(member => volunteerWithoutRole(member)) ? [
      {title: "No assigned role", group: UNCATEGORISED_VOLUNTEER_ROLES_HEADING, filter: (member: Member) => volunteerWithoutRole(member)}
    ] : [];
    return [
      ...anyRole,
      ...noRole,
      ...volunteerRoleGroups(roles, this.systemConfig?.volunteers?.roleCategories).flatMap(group => [
        ...(group.categorised ? [{title: `Any ${group.heading} role`, group: group.heading, filter: (member: Member) => volunteerRoleList(member).some(role => group.roles.includes(role))}] : []),
        ...group.roles.map(role => ({title: role, group: group.heading, filter: (member: Member) => volunteerRoleList(member).includes(role)}))
      ])
    ];
  }

  private visibleMembers(): Member[] {
    return this.showIgnoredMembers || this.ignoredMembersFilterSelected() ? this.members : this.members.filter(member => !ignoredMember(member));
  }

  private ignoredMembersFilterSelected(): boolean {
    return this.memberFilter?.selectedFilter?.title === IGNORED_MEMBERS_FILTER_TITLE;
  }

  toggleShowIgnoredMembers() {
    this.showIgnoredMembers = !this.showIgnoredMembers;
    this.generateFilters();
    this.applyFilterFromFirstPage();
  }

  siteMemberLabel(): string {
    return siteMemberLabel(this.systemConfig);
  }

  memberLabel(member: Member): string {
    return memberFullName(member);
  }

  memberAlias(member: Member): string {
    if (meaningfulAlias(member.nameAlias)) {
      return trimmedNamePart(member.nameAlias);
    } else {
      const fullName = memberFullName(member);
      const duplicatedName = (this.resultsNameCounts().get(fullName.toLowerCase()) ?? 0) > 1;
      if (!duplicatedName) {
        return "";
      } else {
        const displayName = trimmedNamePart(member.displayName);
        return displayName && displayName.toLowerCase() !== fullName.toLowerCase() ? displayName : "";
      }
    }
  }

  private resultsNameCounts(): Map<string, number> {
    const results = this.memberFilter?.results ?? [];
    if (!this.resultsNameCountsCache || this.resultsNameCountsCache.results !== results) {
      this.resultsNameCountsCache = {results, counts: memberNameCounts(results)};
    }
    return this.resultsNameCountsCache.counts;
  }

  private subscribedToLists(): TableFilterItem[] {
    if (this.systemConfig?.mailDefaults?.mailProvider === MailProvider.NONE) {
      return [];
    } else {
      return this.mailMessagingConfig?.brevo?.lists?.lists.map(list => ({
        title: `Subscribed to ${list.name} emails`,
        group: "Email Subscriptions",
        filter: (member: Member) => this.memberDefaultsService.subscribedToEmails(member, this.systemConfig, list.id),
      }));
    }
  }

  private parseStoredSort(field: string, order: string) {
    if (!field) {
      return;
    }
    this.storedSortField = field;
    this.storedSortDescending = order === SortDirection.DESC;
  }

  private applyStoredSort() {
    if (this.memberFilter && this.storedSortField) {
      const resolvedField = this.resolveSortField(this.storedSortParamField || this.storedSortField) || this.storedSortField;
      this.memberFilter.sortField = resolvedField;
      this.memberFilter.sortFunction = this.deriveSortFunction(resolvedField);
      this.memberFilter.reverseSort = this.storedSortDescending;
      this.memberFilter.sortDirection = this.storedSortDescending ? DESCENDING : ASCENDING;
    } else if (this.memberFilter) {
      this.memberFilter.sortField = "memberName";
      this.memberFilter.sortFunction = MEMBER_SORT;
    }
  }

  private replaceQueryParams(queryValues: QueryParamValues) {
    this.router.navigate([], {queryParams: encodedQueryParams(queryValues, QUERY_SPECS), queryParamsHandling: "merge"});
  }

  private persistFilters() {
    if (!this.memberFilter) {
      return;
    }
    const sortField = this.memberFilter.sortField;
    const sortOrder = this.memberFilter.reverseSort ? SortDirection.DESC : SortDirection.ASC;
    const filterTitleKebab = this.memberFilter.selectedFilter?.title
      ? this.stringUtilsService.kebabCase(this.memberFilter.selectedFilter.title)
      : "";
    this.uiActionsService.saveValueFor(StoredValue.SEARCH, this.quickSearch || "");
    this.uiActionsService.saveValueFor(StoredValue.SORT, sortField);
    this.uiActionsService.saveValueFor(StoredValue.SORT_ORDER, sortOrder);
    this.uiActionsService.saveValueFor(StoredValue.FILTER, filterTitleKebab);
    this.uiActionsService.saveValueFor(StoredValue.SHOW_IGNORED_MEMBERS, this.showIgnoredMembers);
    this.replaceQueryParams({
      [StoredValue.SEARCH]: this.quickSearch || null,
      [StoredValue.SORT]: this.stringUtilsService.kebabCase(sortField) || null,
      [StoredValue.SORT_ORDER]: sortOrder,
      [StoredValue.FILTER]: filterTitleKebab || null,
      [StoredValue.SHOW_IGNORED_MEMBERS]: this.showIgnoredMembers ? true : null
    });
  }

  private resolveSortField(paramField: string): string {
    if (!paramField) {
      return "";
    }
    const candidate = paramField.toLowerCase();
    const defaultFields = [
      "memberName",
      "email",
      "mobileNumber",
      "createdDate",
      "updatedDate",
      "lastLoginTime",
      "profileSettingsConfirmedAt",
      "membershipExpiryDate",
      "receivedInLastBulkLoad",
      "groupMember"
    ];
    const defaultMatch = defaultFields.find(field => this.stringUtilsService.kebabCase(field) === candidate);
    if (defaultMatch) {
      return defaultMatch;
    }
    const brevoListMatch = this.mailMessagingConfig?.brevo?.lists?.lists?.find(list => this.stringUtilsService.kebabCase(list.name) === candidate)?.name;
    if (brevoListMatch) {
      return brevoListMatch;
    }
    return paramField;
  }

  phoneActions(member: Member): ContactAction[] {
    if (!this.phoneActionsByMember.has(member)) {
      this.phoneActionsByMember.set(member, this.phoneActionsFor(member.mobileNumber, this.memberLabel(member)));
    }
    return this.phoneActionsByMember.get(member);
  }

  emailActions(member: Member): ContactAction[] {
    if (!this.emailActionsByMember.has(member)) {
      this.emailActionsByMember.set(member, this.emailActionsFor(member.email, this.memberLabel(member), member.id));
    }
    return this.emailActionsByMember.get(member);
  }

  phoneActionsFor(phone: string, displayName: string): ContactAction[] {
    const cleaned = phone?.replace(/\s/g, "");
    const international = cleaned?.replace(/^\+/, "").replace(/^0/, "44");
    return [
      { label: "Call", icon: faPhone, tooltip: `Call ${displayName} on ${phone}`, href: `tel:${cleaned}` },
      { label: "SMS", icon: faComment, tooltip: `Send an SMS to ${displayName} on ${phone}`, href: `sms:${cleaned}` },
      { label: "WhatsApp", icon: faWhatsapp, tooltip: `Open WhatsApp chat with ${displayName} on ${phone}`, href: `https://wa.me/${international}`, target: "_blank" },
      { label: "Copy number", icon: faCopy, tooltip: `Copy ${phone} to clipboard`, onClick: () => this.clipboardService.copyToClipboard(phone) }
    ];
  }

  emailActionsFor(email: string, displayName: string, memberId: string): ContactAction[] {
    const actions: ContactAction[] = [
      { label: "Send email", icon: faEnvelope, tooltip: `Email ${displayName} at ${email} in the email composer`, onClick: () => this.composeEmailToMember(memberId) },
      { label: "Copy email", icon: faCopy, tooltip: `Copy ${email} to clipboard`, onClick: () => this.clipboardService.copyToClipboard(email) }
    ];
    if (navigator.share) {
      actions.splice(1, 0, {
        label: "Share",
        icon: faShareNodes,
        tooltip: `Share ${displayName}'s email`,
        onClick: () => { void navigator.share({ title: displayName, text: email }); }
      });
    }
    return actions;
  }
}
