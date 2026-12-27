import { booleanOf } from "../../../functions/strings";
import { Component, inject, OnDestroy, OnInit, ViewChild } from "@angular/core";
import { ActivatedRoute, Router } from "@angular/router";
import { faCopy, faEye, faEyeSlash, faPaste, faTriangleExclamation } from "@fortawesome/free-solid-svg-icons";
import { omit, values } from "es-toolkit/compat";
import { volunteerRoleList } from "../../../functions/volunteer-roles";
import { BsModalRef } from "ngx-bootstrap/modal";
import { NgxLoggerLevel } from "ngx-logger";
import { Subscription } from "rxjs";
import { AlertTarget } from "../../../models/alert-target.model";
import { DateValue } from "../../../models/date.model";
import { MailchimpConfig } from "../../../models/mailchimp.model";
import { HEAD_OFFICE_SUPPORTER_FIELDS, Member, MemberTerm, MemberUpdateAudit } from "../../../models/member.model";
import { annualReviewsEnabled } from "../../../functions/annual-review-access";
import { siteMemberLabel } from "../../../functions/site-membership";
import { SalesforceConfig } from "../../../models/salesforce.model";
import { MailProvider, SystemConfig } from "../../../models/system.model";
import { EditMode, StoredValue } from "../../../models/ui-actions.model";
import { encodedQueryParams, QUERY_ID, queryEnum, QueryParamSpecs, queryValueFrom } from "../../../functions/query-params";
import { FullNamePipe } from "../../../pipes/full-name.pipe";
import { FullNameWithAliasPipe } from "../../../pipes/full-name-with-alias.pipe";
import { DateUtilsService } from "../../../services/date-utils.service";
import { DbUtilsService } from "../../../services/db-utils.service";
import { Logger, LoggerFactory } from "../../../services/logger-factory.service";
import { MemberAuthAuditService } from "../../../services/member/member-auth-audit.service";
import { MemberLoginService } from "../../../services/member/member-login.service";
import { MemberNamingService } from "../../../services/member/member-naming.service";
import { MemberUpdateAuditService } from "../../../services/member/member-update-audit.service";
import { MemberService } from "../../../services/member/member.service";
import { MemberSyncNotificationService } from "../../../services/member/member-sync-notification.service";
import { MemberSyncNotificationStatus } from "../../../models/member-sync-notification.model";
import { MailListUpdaterService } from "../../../services/mail/mail-list-updater.service";
import { AlertInstance, NotifierService } from "../../../services/notifier.service";
import { ProfileConfirmationService } from "../../../services/profile-confirmation.service";
import { StringUtilsService } from "../../../services/string-utils.service";
import { ClipboardService } from "../../../services/clipboard.service";
import { SalesforceConfigService } from "../../../services/salesforce/salesforce-config.service";
import { SystemConfigService } from "../../../services/system/system-config.service";
import { MailMessagingService } from "../../../services/mail/mail-messaging.service";
import {
  MailListAudit,
  MailMessagingConfig,
  MemberAdminModalTab,
  MemberAuditSubTab,
  MemberFieldOrigin,
  RamblersMembershipSubTab,
  MemberFlagGroup
} from "../../../models/mail.model";
import { NgTemplateOutlet } from "@angular/common";
import { SectionToggle } from "../../../shared/components/section-toggle";
import { MemberFieldOriginBadge } from "./member-field-origin-badge";
import { MemberFieldOriginLegend } from "./member-field-origin-legend";
import { SectionToggleTab } from "../../../models/section-toggle.model";
import { MailListAuditService } from "../../../services/mail/mail-list-audit.service";
import { MemberDefaultsService } from "../../../services/member/member-defaults.service";
import { TabDirective, TabsetComponent } from "ngx-bootstrap/tabs";
import { FormsModule } from "@angular/forms";
import { DatePicker } from "../../../date-and-time/date-picker";
import { ContentTextEditor } from "../../../modules/common/tiptap-editor/content-text-editor";
import { TooltipDirective } from "ngx-bootstrap/tooltip";
import { FontAwesomeModule } from "@fortawesome/angular-fontawesome";
import { MailChimpSubscriptionSettingsComponent } from "./mailchimp-subscription-settings";
import { MailSubscriptionSettingsComponent } from "./mail-subscription-settings";
import { MemberSubscriptionAuditComponent } from "./member-subscription-audit";
import { legacyMemberAuditQueryParams } from "../../../functions/member-audit-links";
import { BrevoContactViewComponent } from "./brevo-contact-view";
import { SwitchIconComponent } from "../system-settings/committee/switch-icon";
import { SecretInputComponent } from "../../../modules/common/secret-input/secret-input.component";
import { JsonPipe } from "@angular/common";
import { CreatedAuditPipe } from "../../../pipes/created-audit-pipe";
import { DisplayDateAndTimePipe } from "../../../pipes/display-date-and-time.pipe";
import { DisplayDatePipe } from "../../../pipes/display-date.pipe";
import { LastConfirmedDateDisplayed } from "../../../pipes/last-confirmed-date-displayed.pipe";
import { UpdatedAuditPipe } from "../../../pipes/updated-audit-pipe";
import { FormatAuditPipe } from "../../../pipes/format-audit-pipe";
import { DeletedMemberService } from "../../../services/member/deleted-member.service";
import { InputSize } from "../../../models/ui-size.model";
import { MemberAuditHistoryComponent } from "./member-audit-history";
import { LowercaseInputDirective } from "../../../modules/common/lowercase-input/lowercase-input.directive";
import { PhotoVideoOptOutComponent } from "../profile/photo-video-opt-out";

const QUERY_SPECS: QueryParamSpecs = {
  [StoredValue.MODAL_TAB]: queryEnum(MemberAdminModalTab),
  [StoredValue.MEMBER_ID]: QUERY_ID
};

@Component({
  selector: "app-member-admin-modal",
  templateUrl: "./member-admin-modal.component.html",
  styleUrls: ["./member-admin-modal.component.sass"],
  providers: [FormatAuditPipe],
  imports: [TabsetComponent, TabDirective, FormsModule, DatePicker, ContentTextEditor, TooltipDirective,
    FontAwesomeModule, MailChimpSubscriptionSettingsComponent, MailSubscriptionSettingsComponent, SwitchIconComponent,
    SecretInputComponent, JsonPipe, CreatedAuditPipe, DisplayDateAndTimePipe, DisplayDatePipe, FullNamePipe, FullNameWithAliasPipe, LastConfirmedDateDisplayed, UpdatedAuditPipe, MemberAuditHistoryComponent, LowercaseInputDirective, PhotoVideoOptOutComponent, SectionToggle, MemberFieldOriginBadge, MemberFieldOriginLegend, MemberSubscriptionAuditComponent, BrevoContactViewComponent, NgTemplateOutlet]
})
export class MemberAdminModalComponent implements OnInit, OnDestroy {
  private logger: Logger = inject(LoggerFactory).createLogger("MemberAdminModalComponent", NgxLoggerLevel.ERROR);
  private systemConfigService = inject(SystemConfigService);
  private salesforceConfigService = inject(SalesforceConfigService);
  private notifierService = inject(NotifierService);
  private memberUpdateAuditService = inject(MemberUpdateAuditService);
  private memberAuthAuditService = inject(MemberAuthAuditService);
  private memberNamingService = inject(MemberNamingService);
  protected stringUtils = inject(StringUtilsService);
  private memberService = inject(MemberService);
  private memberSyncNotificationService = inject(MemberSyncNotificationService);
  private mailListUpdaterService = inject(MailListUpdaterService);
  private fullNameWithAliasPipe = inject(FullNameWithAliasPipe);
  private memberLoginService = inject(MemberLoginService);
  private mailListAuditService = inject(MailListAuditService);
  private profileConfirmationService = inject(ProfileConfirmationService);
  private memberDefaultsService = inject(MemberDefaultsService);
  private mailMessagingService = inject(MailMessagingService);
  private dbUtils = inject(DbUtilsService);
  private deletedMemberService = inject(DeletedMemberService);
  protected dateUtils = inject(DateUtilsService);
  private clipboardService = inject(ClipboardService);
  bsModalRef = inject(BsModalRef);
  private router = inject(Router);
  private activatedRoute = inject(ActivatedRoute);
  protected activeTabKey: MemberAdminModalTab = MemberAdminModalTab.CONTACT;
  protected readonly MemberAdminModalTab = MemberAdminModalTab;
  protected readonly RamblersMembershipSubTab = RamblersMembershipSubTab;
  protected readonly MemberAuditSubTab = MemberAuditSubTab;
  protected auditSubTab: MemberAuditSubTab = MemberAuditSubTab.MEMBER_CHANGES;
  @ViewChild(BrevoContactViewComponent) private emailActivity: BrevoContactViewComponent;
  protected readonly MemberFieldOrigin = MemberFieldOrigin;
  protected readonly StoredValue = StoredValue;
  protected ramblersMembershipSubTab: RamblersMembershipSubTab = RamblersMembershipSubTab.MEMBERSHIP;
  private readonly membershipSubTabsWithHeadOfficeData: SectionToggleTab[] = [
    {value: RamblersMembershipSubTab.MEMBERSHIP, label: "Membership"},
    {value: RamblersMembershipSubTab.TEAM_AND_VOLUNTEER_ROLES, label: "Team and volunteer roles", aliases: ["head-office-data"]},
    {value: RamblersMembershipSubTab.CONSENT_AND_OPT_OUTS, label: "Consent and opt-outs", aliases: ["sending-permissions"]},
    {value: RamblersMembershipSubTab.WALKS_MANAGER, label: "Walks Manager"},
    {value: RamblersMembershipSubTab.ALL, label: "All"}
  ];
  private readonly membershipSubTabsWithoutHeadOfficeData: SectionToggleTab[] = this.membershipSubTabsWithHeadOfficeData
    .filter(tab => tab.value !== RamblersMembershipSubTab.TEAM_AND_VOLUNTEER_ROLES);
  public systemConfig: SystemConfig;
  public salesforceConfig: SalesforceConfig;
  public mailMessagingConfig: MailMessagingConfig;
  private notify: AlertInstance;
  public notifyTarget: AlertTarget = {};
  public lastLoggedIn: number;
  public memberUpdateAudits: MemberUpdateAudit[] = [];
  public allowEdits: boolean;
  public allowDelete: boolean;
  public allowCopy: boolean;
  public allowConfirmDelete = false;
  public saveInProgress: boolean;
  public member: Member;

  public volunteerRolesText(): string {
    const roles = volunteerRoleList(this.member);
    return roles.length > 0 ? roles.join(", ") : "—";
  }

  public pendingSyncNotificationCount = 0;
  public receivedInLastBulkLoad: boolean;
  public lastBulkLoadDate: number;
  public editMode: EditMode;
  public members: Member[] = [];
  public mailListAudits: MailListAudit[] = [];
  public mailchimpConfig: MailchimpConfig;
  private subscriptions: Subscription[] = [];
  public readonly faPaste = faPaste;
  protected readonly faEye = faEye;
  protected readonly faEyeSlash = faEyeSlash;
  protected readonly faCopy = faCopy;
  protected readonly faTriangleExclamation = faTriangleExclamation;
  protected rawMemberDataVisible = false;
  public auditsLoaded = false;
  protected readonly MailProvider = MailProvider;
  protected readonly InputSize = InputSize;
  protected isLifeMember(): boolean {
    return (this.member?.memberTerm?.toString()?.toLowerCase() === MemberTerm.LIFE);
  }

  annualReviewsEnabled(): boolean {
    return annualReviewsEnabled(this.systemConfig);
  }

  siteMemberLabel(): string {
    return siteMemberLabel(this.systemConfig);
  }

  ngOnInit() {
    const initialTab = queryValueFrom(this.activatedRoute.snapshot.queryParamMap, StoredValue.MODAL_TAB, QUERY_SPECS[StoredValue.MODAL_TAB]) as MemberAdminModalTab;
    if (initialTab && values(MemberAdminModalTab).includes(initialTab)) {
      this.activeTabKey = initialTab;
    }
    this.redirectLegacyAuditLink();
    this.subscriptions.push(this.activatedRoute.queryParamMap.subscribe(params => {
      const paramValue = queryValueFrom(params, StoredValue.MODAL_TAB, QUERY_SPECS[StoredValue.MODAL_TAB]) as MemberAdminModalTab;
      if (paramValue && values(MemberAdminModalTab).includes(paramValue)) {
        this.activeTabKey = paramValue;
      }
    }));
    this.subscriptions.push(this.systemConfigService.events()
      .subscribe((systemConfig: SystemConfig) => {
        this.systemConfig = systemConfig;
        this.logger.info("received SystemConfig event:", systemConfig);
      }));
    this.subscriptions.push(this.salesforceConfigService.events()
      .subscribe((salesforceConfig: SalesforceConfig) => {
        this.salesforceConfig = salesforceConfig;
        this.logger.info("received SalesforceConfig event:", salesforceConfig?.enabled);
      }));
    void this.salesforceConfigService.refresh();
    this.subscriptions.push(this.mailMessagingService.events()
      .subscribe((mailMessagingConfig: MailMessagingConfig) => {
        this.mailMessagingConfig = mailMessagingConfig;
        this.logger.info("retrieved MailMessagingConfig event:", mailMessagingConfig?.mailConfig);
      }));
    this.logger.info("constructed with member", this.member, this.members.length, "members");
    this.allowEdits = this.memberLoginService.allowMemberAdminEdits();
    this.notify = this.notifierService.createAlertInstance(this.notifyTarget);
    const existingRecordEditEnabled = this.allowEdits && this.editMode === EditMode.EDIT;
    const memberId = this.member.id;
    this.allowConfirmDelete = false;
    this.allowCopy = existingRecordEditEnabled;
    this.allowDelete = !!memberId;
    this.memberUpdateAudits = [];
    this.auditsLoaded = false;
    if (memberId) {
      this.refreshMemberUpdateAuditsForMember(memberId);
      this.refreshMailListAuditsForMember(memberId);
      if (this.allowEdits) {
        this.refreshPendingSyncNotifications(memberId);
      }
    } else {
      this.logger.debug("new member with default values", this.member);
    }
  }

  private refreshPendingSyncNotifications(memberId: string) {
    this.memberSyncNotificationService.all({criteria: {memberId, status: MemberSyncNotificationStatus.PENDING}})
      .then(notifications => {
        this.pendingSyncNotificationCount = notifications.length;
        this.logger.debug("pending sync notifications for member", memberId, "=", this.pendingSyncNotificationCount);
      })
      .catch(error => this.logger.error("refreshPendingSyncNotifications:error", error));
  }

  private refreshMemberUpdateAuditsForMember(memberId: string) {
    this.logger.debug("querying MemberUpdateAuditService for memberId", memberId);
    this.memberUpdateAuditService.all({
      criteria: {
        memberId
      }, sort: {updateTime: -1}
    }).then(memberUpdateAudits => {
      this.logger.debug("MemberUpdateAuditService:", memberUpdateAudits.length, "events", memberUpdateAudits);
      this.memberUpdateAudits = memberUpdateAudits;
      this.auditsLoaded = true;
      this.findLastLoginTimeForMember();
    });
  }

  private redirectLegacyAuditLink(): void {
    const legacyParams = legacyMemberAuditQueryParams(this.activatedRoute.snapshot.queryParams);
    if (legacyParams?.[StoredValue.AUDIT_SUB_TAB]) {
      this.activeTabKey = MemberAdminModalTab.AUDIT;
      this.auditSubTab = legacyParams[StoredValue.AUDIT_SUB_TAB];
    }
    if (legacyParams) {
      this.router.navigate([], {queryParams: legacyParams, queryParamsHandling: "merge", replaceUrl: true});
    }
  }

  auditSubTabs(): SectionToggleTab[] {
    const brevo = this.systemConfig?.mailDefaults?.mailProvider === MailProvider.BREVO;
    return [
      {value: MemberAuditSubTab.MEMBER_CHANGES, label: "Member changes"},
      ...(brevo && this.member?.email ? [{value: MemberAuditSubTab.EMAIL_ACTIVITY, label: "Email activity"}] : []),
      ...(brevo ? [{value: MemberAuditSubTab.SUBSCRIPTION_CHANGES, label: "Subscription changes"}] : []),
      {value: MemberAuditSubTab.RAW_DATA, label: "Member raw data"}
    ];
  }

  refreshEmailAudits(): void {
    this.refreshSubscriptionAudit();
    this.emailActivity?.refresh();
  }

  refreshSubscriptionAudit(): void {
    if (this.member?.id) {
      this.refreshMailListAuditsForMember(this.member.id);
    }
  }

  private refreshMailListAuditsForMember(memberId: string) {
    this.logger.info("querying mailListAuditService for memberId", memberId);
    this.mailListAuditService.all({
      criteria: {
        memberId
      }, sort: {timestamp: -1}
    }).then(mailListAudits => {
      this.logger.info("mailListAuditService:", mailListAudits.length, "events", mailListAudits);
      this.mailListAudits = mailListAudits;
    });
  }

  ngOnDestroy(): void {
    this.subscriptions.forEach(subscription => subscription.unsubscribe());
    this.router.navigate([], {
      queryParams: encodedQueryParams({[StoredValue.MEMBER_ID]: null}, QUERY_SPECS),
      queryParamsHandling: "merge",
      replaceUrl: true
    });
  }

  tabActive(tab: MemberAdminModalTab): boolean {
    return this.activeTabKey === tab;
  }

  selectTab(tab: MemberAdminModalTab): void {
    if (this.activeTabKey === tab) {
      return;
    }
    this.activeTabKey = tab;
    this.router.navigate([], {
      queryParams: encodedQueryParams({[StoredValue.MODAL_TAB]: tab}, QUERY_SPECS),
      queryParamsHandling: "merge"
    });
  }

  deleteMemberDetails() {
    this.allowDelete = false;
    this.allowConfirmDelete = true;
  }

  findLastLoginTimeForMember() {
    return this.memberAuthAuditService.all({criteria: {userName: {$eq: this.member.userName}}, sort: {loginTime: -1}})
      .then(results => {
        if (results.length > 0) {
          this.lastLoggedIn = results[0].loginTime;
        }
      });
  }

  async confirmDeleteMemberDetails() {
    try {
      await this.memberService.delete(this.member);
      const deletedAt: number = this.dateUtils.dateTimeNowNoTime().toMillis();
      const deletedBy: string = this.memberLoginService.loggedInMember()?.memberId;
      if (deletedBy) {
        await this.deletedMemberService.create({
          deletedAt,
          deletedBy,
          memberId: this.member.id,
          membershipNumber: this.member.membershipNumber,
          firstName: this.member.firstName,
          lastName: this.member.lastName,
          displayName: this.member.displayName,
          email: this.member.email,
          mobileNumber: this.member.mobileNumber,
          postcode: this.member.postcode,
          userName: this.member.userName,
          contactId: this.member.contactId,
          salesforceId: this.member.salesforceId,
          salesforceMemberRef: this.member.salesforceMemberRef,
          brevoContactId: this.member.mail?.id,
          membershipExpiryDate: this.member.membershipExpiryDate,
          createdDate: this.member.createdDate
        });
      } else {
        this.logger.warn("confirmDeleteMemberDetails: no logged in member id available for deletedMember record");
      }
      this.bsModalRef.hide();
    } catch (error) {
      this.notify.error({title: "Delete Member", message: error});
    }
  }


  profileSettingsConfirmedChecked(profileSettingsConfirmed: boolean) {
    this.profileConfirmationService.processMember(this.member, profileSettingsConfirmed);
  }

  close() {
    this.bsModalRef.hide();
  }

  onMembershipDateChange(dateValue: DateValue) {
    this.logger.debug("onMembershipDateChange:date", dateValue);
    this.member.membershipExpiryDate = dateValue?.value || null;
  }

  protected lowercase(value: string): string {
    return value?.toLowerCase();
  }

  saveMemberDetails() {
    this.saveInProgress = true;
    this.member.email = this.lowercase(this.member.email)?.trim();
    this.member.userName = this.lowercase(this.member.userName)?.trim();

    if (!this.member.userName) {
      this.member.userName = this.memberNamingService.createUniqueUserName(this.member, this.members);
      this.logger.debug("creating username", this.member.userName);
    }

    if (!this.member.displayName) {
      this.member.displayName = this.memberNamingService.createUniqueDisplayName(this.member, this.members);
      this.logger.debug("creating displayName", this.member.displayName);
    }

    return Promise.resolve(this.notify.success("Saving member", true))
      .then(() => this.preProcessMemberBeforeSave())
      .then(() => this.memberService.createOrUpdate(this.member))
      .then((savedMember: Member) => this.closeThenSyncSavedMemberToBrevo(savedMember))
      .catch((error) => this.handleSaveError(error));
  }

  private closeThenSyncSavedMemberToBrevo(savedMember: Member): Promise<void> {
    this.bsModalRef.hide();
    return this.syncSavedMemberToBrevo(savedMember);
  }

  private syncSavedMemberToBrevo(savedMember: Member): Promise<void> {
    return this.mailListUpdaterService.syncChangedMembersToBrevo(this.notify, [savedMember ?? this.member])
      .catch(error => this.logger.warn("Brevo sync after member save failed; member will reconcile on next send", error));
  }

  handleSaveError(errorResponse) {

    this.logger.debug("handleSaveError:errorResponse", errorResponse);
    this.saveInProgress = false;
    const message = this.stringUtils.stringify(errorResponse);
    const duplicate = message.includes("duplicate");

    this.logger.debug("errorResponse", errorResponse, "duplicate", duplicate);
    let notifyMessage;
    if (duplicate) {
      notifyMessage = `You've entered duplicate data: ${this.dbUtils.duplicateErrorFields(message)}.
         A member record must have a unique Email Address, Display Name, Ramblers Membership Number and combination of First Name,
          Last Name and Alias. Please amend the current details and try again.`;
    } else {
      notifyMessage = errorResponse;
    }
    this.notify.clearBusy();
    this.notify.error({
      title: "Member could not be saved",
      message: notifyMessage
    });
  }

  preProcessMemberBeforeSave() {
    if (!this.member.contactId) {
      this.defaultContactName();
    }
    return this.memberDefaultsService.resetUpdateStatusForMember(this.member, this.systemConfig);
  }

  copyDetailsToNewMember() {
    const mailProviderFields = this.systemConfig.mailDefaults.mailProvider === MailProvider.BREVO ? ["mail"] : ["mailchimpLists", "mailchimpSegmentIds"];
    const copiedMember = omit(this.member, mailProviderFields.concat(["id",
      "createdBy",
      "createdDate",
      "lastBulkLoadDate",
      "mail",
      "mailchimpLists",
      "password",
      "profileSettingsConfirmed",
      "profileSettingsConfirmedAt",
      "profileSettingsConfirmedBy",
      "photoVideoOptOut",
      "photoVideoOptOutLastUpdated",
      "photoVideoOptOutLastUpdatedBy",
      "receivedInLastBulkLoad",
      "updatedBy",
      "updatedDate"])) as Member;
    this.memberDefaultsService.applyDefaultMailSettingsToMember(copiedMember, this.systemConfig, this.mailMessagingConfig);
    this.profileConfirmationService.unconfirmProfile(copiedMember);
    this.member = copiedMember;
    this.editMode = EditMode.COPY_EXISTING;
    this.memberUpdateAudits = [];
    this.mailListAudits = [];
    this.lastLoggedIn = null;
    this.notify.success("Existing Member copied! Make changes here and save to create new member.");
  }

  defaultContactName() {
    this.member.contactId = this.memberNamingService.memberFullName(this.member);
  }

  jointWith(jointWith: string): string {
    const member = this?.members?.find(member => member.membershipNumber === jointWith);
    return member ? this.fullNameWithAliasPipe.transform(member) : null;
  }

  consentGiven(): boolean {
    return booleanOf(this.member?.emailMarketingConsent);
  }

  consentFlagGroups(): MemberFlagGroup[] {
    const member = this.member;
    const emailConsent = {label: "Email Marketing Consent", on: this.consentGiven(), updated: member?.emailPermissionLastUpdated, origin: MemberFieldOrigin.INSIGHT_HUB_AND_TEAM_EMAILS};
    if (!this.hasHeadOfficeSupporterData()) {
      return [{title: "Consent", flags: [emailConsent]}];
    } else {
      return [
        {title: "Consent", flags: [
          emailConsent,
          {label: "Wellbeing Walks Email Consent", on: member.emailConsentWellbeingWalks},
          {label: "Post Consent", on: member.postConsent, updated: member.postConsentLastUpdated},
          {label: "Phone Consent", on: member.phoneConsent, updated: member.phoneConsentLastUpdated}
        ]},
        {title: "Opt-outs", flags: [
          {label: "Do Not Email", on: member.doNotEmail},
          {label: "No Walk Programme", on: member.noWalkProgram},
          {label: "No Campaigning", on: member.noCampaigning},
          {label: "No Surveys", on: member.noSurveys}
        ]}
      ];
    }
  }

  walkingFlagGroups(): MemberFlagGroup[] {
    return [{title: "Walking", flags: [
      {label: "Walk Leader", on: this.member?.walkLeader},
      {label: "Wellbeing Walker", on: this.member?.wellbeingWalker}
    ]}];
  }

  consentNotRecorded(): boolean {
    return this.member?.emailMarketingConsent === undefined || this.member?.emailMarketingConsent === null;
  }

  everBulkLoaded(): boolean {
    return this.memberUpdateAudits?.length > 0;
  }

  copyRawMemberData(): void {
    this.clipboardService.copyToClipboard(JSON.stringify(this.member, null, 2))
      .then(() => this.notify.success({title: "Member Raw Data", message: "Copied to clipboard"}))
      .catch(error => this.notify.error({title: "Member Raw Data", message: error}));
  }

  hasHeadOfficeSupporterData(): boolean {
    return HEAD_OFFICE_SUPPORTER_FIELDS.some(field => this.member?.[field] !== undefined && this.member?.[field] !== null);
  }

  membershipSubTabs(): SectionToggleTab[] {
    return this.hasHeadOfficeSupporterData() ? this.membershipSubTabsWithHeadOfficeData : this.membershipSubTabsWithoutHeadOfficeData;
  }

  showMembershipSection(subTab: RamblersMembershipSubTab): boolean {
    return this.ramblersMembershipSubTab === RamblersMembershipSubTab.ALL || this.ramblersMembershipSubTab === subTab;
  }

  ramblersTeamEmailsEnabled(): boolean {
    return booleanOf(this.salesforceConfig?.enabled);
  }

  allowSendingPermissionEdits(): boolean {
    return this.allowEdits && !this.ramblersTeamEmailsEnabled();
  }
}
