import { SortableTableCellDirective } from "../../../../modules/common/sortable-table/sortable-table-cell.directive";
import { MemberService } from "../../../../services/member/member.service";
import { MemberResourcesReferenceDataService } from "../../../../services/member/member-resources-reference-data.service";
import { AccessLevel } from "../../../../models/member-resource.model";
import { committeeFileAccessLevel, committeeFileTypeComplete, mapCommitteeFileTypeAccessLevels } from "../../../../functions/committee-file-access";
import { Component, inject, OnDestroy, OnInit, ViewChild } from "@angular/core";
import { AdminPath, AdminPlatformPath } from "../../../../models/admin-route-paths.model";
import { ActivatedRoute, Router, RouterLink } from "@angular/router";
import {
  faAdd,
  faCheck,
  faClose,
  faEdit,
  faExternalLinkAlt,
  faIdBadge,
  faObjectGroup,
  faSave,
  faSearch,
  faSort,
  faSortDown,
  faSortUp,
  faSpinner,
  faTimes,
  faTrash
} from "@fortawesome/free-solid-svg-icons";
import { NgxLoggerLevel } from "ngx-logger";
import { ALERT_ERROR, AlertTarget } from "../../../../models/alert-target.model";
import {
  BuiltInRole,
  CommitteeConfig,
  CommitteeFileMeetingRole,
  CommitteeFileType,
  CommitteeSettingsTab,
  LEGACY_COMMITTEE_CONFIGURATION_TAB,
  CommitteeFileTypeField,
  CommitteeMember,
  CommitteeRoleChange,
  CommitteeRoleChangeKind,
  DEFAULT_COST_PER_MILE,
  EmailDerivation,
  ForwardEmailTarget,
  Notification,
  RoleType,
  preferredCommitteeRoleType,
  roleEmailAddresses,
  roleMailboxExtras,
  uniqueCommitteeRoleType,
  uniqueCommitteeRoleTypes,
  roleTypeLabel, roleHasBuiltInRole, HiddenCommitteeMailbox, HiddenMailboxReason } from "../../../../models/committee.model";
import { committeeConfigWithIncoming, mailboxesHiddenBy, roleDeletionConsequences, roleTypeMoves, roleTypeRenamesCombining, roleTypeRenamesWith, rolesFollowingRename } from "../../../../functions/committee-config-changes";
import { combiningSharesMail, roleMemberLooksWrong, rolesCombinableWith, roleSharesMemberByName, rolesWithCombined } from "../../../../functions/committee-role-combine";
import { RANGE_UNIT_OPTIONS } from "../../../../models/search.model";
import { Member } from "../../../../models/member.model";
import {
  CatchAllAction,
  DestinationAddress,
  DestinationVerificationStatus,
  EmailForwardStatus,
  AddressRuleKind,
  addressRuleKind,
  EmailRoutingActionType,
  EmailRoutingMatcherField,
  EmailRoutingMatcherType,
  DomainRoutingRuleSummary,
  EmailRoutingRule,
  emailRoutingRuleAddress,
  isLiteralDomainAddressRule,
  EmailWorkerScript,
  CloudflareWorkerRow,
  NonSensitiveCloudflareConfig,
  inboxRouterWorkerName,
  isInboxRouterWorkerName,
  inboxRouterFallbackAddress,
} from "../../../../models/cloudflare-email-routing.model";
import { EnvironmentSettingsSubTab, SystemConfig } from "../../../../models/system.model";
import { EnvironmentSetupTab } from "../../../../models/environment-setup.model";
import { StoredValue } from "../../../../models/ui-actions.model";
import { sortBy } from "../../../../functions/arrays";
import { assignedMemberId, roleHolderNotMarkedCommittee } from "../../../../functions/committee-members";
import { extractErrorMessage, toDotCase, toKebabCase } from "../../../../functions/strings";
import { CommitteeSenderPlan, sendingDomainAuthenticated, unregisteredCommitteeSenders } from "../../../../functions/committee-senders";
import { SortDirection } from "../../../../models/sort.model";
import { Logger, LoggerFactory } from "../../../../services/logger-factory.service";
import { AlertInstance, NotifierService } from "../../../../services/notifier.service";
import { StringUtilsService } from "../../../../services/string-utils.service";
import { DateUtilsService } from "../../../../services/date-utils.service";
import { UrlService } from "../../../../services/url.service";
import { CommitteeConfigService } from "../../../../services/committee/commitee-config.service";
import { CommitteeFileService } from "../../../../services/committee/committee-file.service";
import { CommitteeDocumentsPageChoice } from "../../../../models/content-text.model";
import { CloudflareEmailRoutingService } from "../../../../services/cloudflare/cloudflare-email-routing.service";
import { destinationVerificationStatusFor } from "./email-routing-view-resolver";
import { CloudflareUrlService } from "../../../../services/cloudflare/cloudflare-url.service";
import { CommitteeQueryService } from "../../../../services/committee/committee-query.service";
import { InboxService } from "../../../../services/inbox/inbox.service";
import { MailService } from "../../../../services/mail/mail.service";
import { MailMessagingService } from "../../../../services/mail/mail-messaging.service";
import { MailSettingsTab, Sender } from "../../../../models/mail.model";
import { InboxAliasConnectionStatus, InboxCatchAllMode, InboxReaderProvider } from "../../../../models/inbox.model";
import { SystemConfigService } from "../../../../services/system/system-config.service";
import { filter, Subscription } from "rxjs";
import { ConfigKey } from "../../../../models/config.model";
import { MessageType } from "../../../../models/websocket.model";
import { WebSocketClientService } from "../../../../services/websockets/websocket-client.service";
import { cloneDeep, isBoolean, isEqual, isString, values } from "es-toolkit/compat";
import { PageComponent } from "../../../../page/page.component";
import { TabDirective, TabsetComponent } from "ngx-bootstrap/tabs";
import { ContentTextEditor } from "../../../../modules/common/tiptap-editor/content-text-editor";
import { CommitteeUnassignedRolesComponent } from "./committee-unassigned-roles";
import { CommitteeRamblersRolesComponent } from "./committee-ramblers-roles";
import { committeeRoleChangeActionLabel, committeeRoleChangeChipText, committeeRoleChangeSummary, committeeRolesWithChange, rejectedRamblersRoles } from "../../../../functions/committee-ramblers-roles";
import { CommitteeMemberEditor } from "./committee-member";
import { EmailRoutingLogComponent } from "./email-routing-log";
import { RecipientMultiSelect } from "./recipient-multi-select";
import { CloudflareButton } from "../../../../modules/common/third-parties/cloudflare-button";
import { FormSaveActionsComponent } from "../../../../modules/common/form-save-actions/form-save-actions";
import { FormSaveActions } from "../../../../models/form-save-actions.model";
import { TooltipDirective } from "ngx-bootstrap/tooltip";
import { FontAwesomeModule } from "@fortawesome/angular-fontawesome";
import { FormsModule } from "@angular/forms";
import { AsyncPipe, NgTemplateOutlet } from "@angular/common";
import { AlertComponent } from "ngx-bootstrap/alert";
import { EnvironmentSetupService } from "../../../../services/environment-setup/environment-setup.service";
import { SortableTableComponent } from "../../../../modules/common/sortable-table/sortable-table.component";
import { CloudflareWorkersList } from "../../../../modules/common/cloudflare-workers/cloudflare-workers-list";
import { SortableTableColumn, SortableTableSortState } from "../../../../modules/common/sortable-table/sortable-table.model";
import { DurationPickerComponent } from "../../../../modules/common/duration-picker/duration-picker";
import { ASCENDING } from "../../../../models/table-filtering.model";
import { encodedQueryParams, QUERY_KEBAB, QUERY_TEXT, queryEnum, QueryParamSpecs, queryValueFrom } from "../../../../functions/query-params";
import { valueForKebab } from "../../../../functions/query-value-codec";
import { sortDirectionFromParam, sortDirectionParam } from "../../../../functions/sort-direction";

const COMMITTEE_MEMBER_SORT_FIELDS = ["fullName", "email", "roleType", "description", "vacant", "emailForward"];

const QUERY_SPECS: QueryParamSpecs = {
  [StoredValue.COMMITTEE_FILE_TYPE_SORT]: queryEnum(CommitteeFileTypeField),
  [StoredValue.COMMITTEE_FILE_TYPE_SORT_ORDER]: QUERY_KEBAB,
  [StoredValue.SORT]: queryEnum(COMMITTEE_MEMBER_SORT_FIELDS),
  [StoredValue.SORT_ORDER]: QUERY_KEBAB,
  [StoredValue.TAB]: queryEnum([...values(CommitteeSettingsTab), LEGACY_COMMITTEE_CONFIGURATION_TAB]),
  [StoredValue.EDIT]: QUERY_KEBAB,
  [StoredValue.SEARCH]: QUERY_TEXT
};

@Component({
    selector: "app-committee-settings",
    styles: [`
      .table-container
        max-height: calc(100vh - 520px)
        overflow: auto
        border: 1px solid rgba(155, 200, 171, 0.4)
        border-radius: 8px
        box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08)
      .ngx-data-table th
        white-space: nowrap
      .ngx-data-table th.role-email-column
        min-width: 260px
      .ngx-data-table tbody td.role-email
        overflow-wrap: anywhere
      .ngx-data-table tbody td.role-type
        word-break: normal
      th .sort-icon
        margin-left: 0.25rem
        opacity: 0.5
      th.sorted .sort-icon
        opacity: 1
      thead.sticky-top
        background-color: white
        box-shadow: 0 2px 4px rgba(0, 0, 0, 0.08)
      tr.row-selected
        background-color: rgba(155, 200, 171, 0.15) !important
        border-left: 3px solid var(--ramblers-colour-mintcake, rgb(155, 200, 171))
      tr.row-selected:hover
        background-color: rgba(155, 200, 171, 0.25) !important
      tr.no-hover,
      tr.no-hover:hover,
      tr.no-hover > td,
      tr.no-hover:hover > td
        --bs-table-bg-type: transparent !important
        --bs-table-bg-state: transparent !important
        --bs-table-accent-bg: transparent !important
        --bs-table-striped-bg: transparent !important
        background-color: white !important
        cursor: default
      tr.no-hover .thumbnail-heading-frame
        background-color: white
        border-color: #dee2e6
      .btn-outline-cloudflare
        border: 1px solid #F6821F
        color: #F6821F
        background-color: transparent
        &:hover
          background-color: #F6821F
          border-color: #F6821F
          color: white
      tr.has-role-chips > td
        border-bottom: none !important
      tr.role-chips-row > td
        padding-top: 0 !important
      .role-chips
        display: flex
        flex-wrap: wrap
        align-items: center
        gap: 0.4rem
      .role-chips-label
        display: inline-flex
        align-items: center
        gap: 0.3rem
        font-size: 0.75rem
        font-weight: 600
        color: var(--bs-secondary-color)
      .role-chip
        display: inline-flex
        align-items: center
        gap: 0.15rem
        padding: 0.05rem 0.15rem 0.05rem 0.6rem
        font-size: 0.75rem
        font-weight: 600
        line-height: 1.4
        white-space: nowrap
        border-radius: 999px
        border: 1px solid var(--ramblers-colour-mintcake, rgb(155, 200, 171))
        background-color: rgba(155, 200, 171, 0.2)
      .role-chip-action
        display: inline-flex
        align-items: center
        justify-content: center
        width: 1.4rem
        height: 1.4rem
        padding: 0
        border: none
        border-radius: 50%
        background: transparent
        color: inherit
        cursor: pointer
        &:hover
          background-color: var(--ramblers-colour-mintcake, rgb(155, 200, 171))
      .proposed-role-text
        color: var(--bs-secondary-color)
        font-style: italic
      .role-delete-button
        display: inline-flex
        align-items: center
        justify-content: center
        min-width: 40px
        min-height: 40px
        padding: 0
        margin: 0
        border: none !important
        background: transparent !important
        box-shadow: none !important
        color: inherit
        line-height: 1
        &:hover:not(:disabled)
          color: var(--ramblers-colour-rosycheeks, #e94b35)
        &:focus, &:focus-visible
          outline: none !important
          box-shadow: none !important
          border: none !important
        &:disabled
          opacity: 0.4
          cursor: not-allowed
      :host ::ng-deep .email-forward-tooltip .tooltip-inner
        max-width: none
        white-space: nowrap
      :host ::ng-deep alert.zone-catch-all-note .alert
        margin-top: 1rem
        margin-bottom: 0.25rem
    `],
    template: `
    <app-page autoTitle>
      <div class="row">
        <div class="col-sm-12">
          @if (committeeConfig) {
            <tabset class="custom-tabset">
              <tab heading="Committee Members" [active]="tabActive(CommitteeSettingsTab.COMMITTEE_MEMBERS)" (selectTab)="selectTab(CommitteeSettingsTab.COMMITTEE_MEMBERS)">
                @if (tabActive(CommitteeSettingsTab.COMMITTEE_MEMBERS)) {
                <div class="img-thumbnail thumbnail-admin-edit">
                  <div class="col-sm-12 mt-2 mb-2">
                    <app-content-text-editor standalone category="admin" name="committee-roles-help"
                                         description="Committee roles help"/>
                  </div>
                  @if (cloudflareEmailRoutingService.hasConfigError()) {
                    <div class="col-sm-12 mt-2 mb-2">
                      <alert type="warning">
                        <fa-icon [icon]="ALERT_ERROR.icon"></fa-icon>
                        <strong class="ms-2">Email Forwarding Error</strong>
                        @if (platformAdminEnabled) {
                          <span class="ms-2">Cloudflare Email Routing could not be contacted. To enable
                            email forwarding for committee roles:
                            <ol class="mt-1 mb-0">
                              <li>Open <a [routerLink]="'/' + adminPlatformEnvironmentManagementSetupPath" [queryParams]="environmentSetupGlobalQueryParams">Global Settings</a> and ensure
                                the Cloudflare section has a valid <strong>API Token</strong>,
                                <strong>Zone ID</strong>, and <strong>Base Domain</strong></li>
                              <li>The <a [href]="cloudflareApiTokensUrl"
                                target="_blank">API Token</a> must include
                                <em>Zone &gt; Email Routing Rules &gt; Edit</em></li>
                              <li>Enable Email Routing for your zone in the
                                <a [href]="cloudflareDashboardUrl" target="_blank">Cloudflare dashboard</a></li>
                            </ol>
                            <div class="mt-2"><strong>Detail:</strong>
                              {{ cloudflareEmailRoutingService.configErrorNotifications() | async }}</div>
                          </span>
                        } @else {
                          <span class="ms-2">Email forwarding encountered an error. Contact the platform administrator.</span>
                        }
                      </alert>
                    </div>
                  }
                  <div class="d-flex justify-content-between mb-3">
                    <div>
                      @if (platformAdminEnabled && cloudflareEmailRoutingService.emailForwardingAvailable() && cloudflareRoutingUrl()) {
                        <a [href]="cloudflareRoutingUrl()" target="_blank"
                           class="btn btn-sm btn-outline-cloudflare d-inline-flex align-items-center gap-2">
                          <fa-icon [icon]="faExternalLinkAlt"/>View Routing Rules in Cloudflare
                        </a>
                      }
                      @if (platformAdminEnabled && cloudflareEmailRoutingService.emailForwardingAvailable() && !cloudflareRoutingUrl()) {
                        <alert type="warning" class="mt-2 mb-0">
                          <fa-icon [icon]="ALERT_ERROR.icon"></fa-icon>
                          <strong class="ms-2">Routing link unavailable</strong>
                          <span class="ms-2">{{ routingLinkUnavailableReason() }}</span>
                        </alert>
                      }
                    </div>
                    <div class="d-flex gap-2">
                      <button class="btn btn-success btn-sm d-inline-flex align-items-center gap-2" [disabled]="hasUnsavedRole() || !!editingRoleDraft"
                              (click)="createNewRole()" tooltip="Add a new committee role">
                        <fa-icon [icon]="faAdd"/>Add Role
                      </button>
                      <span class="d-inline-block" [tooltip]="domainForwardRules().length ? 'Delete every per-address Cloudflare rule for this domain. The catch-all is left.' : 'No per-address Cloudflare rules to delete. The catch-all is left as it is.'">
                        <button class="btn btn-quiet btn-sm d-inline-flex align-items-center gap-2" [disabled]="!!editingRoleDraft || !cloudflareZoneId || clearForwardsPending || clearForwardsConfirmPending || !domainForwardRules().length"
                                (click)="requestClearAllForwards()">
                          <fa-icon [icon]="faTrash"/>Clear all forwards
                        </button>
                      </span>
                    </div>
                  </div>
                  @if (cloudflareEmailRoutingService.emailForwardingAvailable() && cloudflareZoneId && domainRuleSummaries().length) {
                    <div class="thumbnail-heading-frame mb-3">
                      <div class="thumbnail-heading">Cloudflare address rules for {{ baseDomain }}</div>
                      <p class="text-muted small mb-2">These are the per-address Email Routing rules Cloudflare has for this domain. The Email Forward column on each role is that role's setting. Clear all forwards deletes the rows below and leaves the catch-all.</p>
                      <app-sortable-table
                        [columns]="addressRuleColumns"
                        [rows]="domainRuleSummaries()"
                        defaultSortKey="address"
                        emptyMessage="No per-address rules"
                        [trackBy]="trackAddressRule">
                      </app-sortable-table>
                    </div>
                  }
                  @if (clearForwardsConfirmPending) {
                    <div class="alert alert-warning d-flex align-items-start">
                      <fa-icon [icon]="ALERT_ERROR.icon" class="me-2 mt-1"></fa-icon>
                      <div class="flex-grow-1">
                        <strong>Clear all forwards for {{ baseDomain }}?</strong>
                        @if (domainRuleSummaries().length) {
                          <div class="mt-2">This deletes {{ clearForwardsKindLabel() }} listed above. The catch-all is not deleted.</div>
                        } @else {
                          <div class="mt-2">There are no per-address Cloudflare rules for this domain. Nothing will be deleted. The catch-all is left as it is.</div>
                        }
                        <div class="d-flex gap-2 mt-2">
                          <button type="button" class="btn btn-sm btn-danger d-inline-flex align-items-center gap-2" [disabled]="clearForwardsPending || !domainRuleSummaries().length"
                                  (click)="clearAllForwards()">
                            @if (clearForwardsPending) {
                              <fa-icon [icon]="faSpinner" animation="spin"/>
                            } @else {
                              <fa-icon [icon]="faTrash"/>
                            }
                            Delete
                          </button>
                          <button type="button" class="btn btn-sm btn-quiet d-inline-flex align-items-center gap-2" [disabled]="clearForwardsPending"
                                  (click)="cancelClearAllForwards()">
                            <fa-icon [icon]="faTimes"/>Cancel
                          </button>
                        </div>
                      </div>
                    </div>
                  }
                  <div class="row mb-3">
                    <div class="col-sm-8">
                      <div class="input-group">
                        <span class="input-group-text"><fa-icon [icon]="faSearch"></fa-icon></span>
                        <input type="text" class="form-control" [(ngModel)]="searchTerm"
                               (ngModelChange)="updateQueryParams()"
                               placeholder="Search roles...">
                      </div>
                    </div>
                    <div class="col-sm-4">
                      <div class="form-control-plaintext">
                        {{ filteredRoles.length }} of {{ committeeConfig.roles.length }} roles
                        ({{ vacantCount }} vacant)
                      </div>
                    </div>
                  </div>
                  @if (hiddenConversationCount > 0) {
                    <div class="alert alert-warning d-flex align-items-start mb-3">
                      <fa-icon [icon]="ALERT_ERROR.icon" class="me-2 mt-1"></fa-icon>
                      <div>
                        <strong>{{ stringUtils.pluraliseWithCount(hiddenConversationCount, "inbox conversation") }} hidden</strong>
                        <span class="ms-1">- their mailbox no longer exists. <a [routerLink]="'/' + inboxPath">Open the Email inbox</a> to choose where each should go and remap them.</span>
                      </div>
                    </div>
                  }
                  <app-committee-unassigned-roles/>
                  <app-committee-ramblers-roles [roles]="committeeConfig.roles" [baseDomain]="baseDomain" [rejections]="committeeConfig.rejectedRamblersRoles ?? []"
                                                (membersChange)="members = $event" (rolesChange)="ramblersRolesApplied($event)" (changesChange)="ramblersChanges = $event"
                                                (rejectionsChange)="committeeConfig.rejectedRamblersRoles = $event"
                                                [(suggestionsHidden)]="ramblersSuggestionsHidden"/>
                  @if (mailMessagingService.brevoAccountConfigured() && missingCommitteeSenderPlans.length > 0 && !committeeSendersAlertDismissed && !editingRoleDraft) {
                    <div class="alert alert-warning d-flex align-items-start mt-2 mb-3">
                      <fa-icon [icon]="ALERT_ERROR.icon" class="me-2 mt-1"></fa-icon>
                      <div class="flex-grow-1">
                        <strong>Brevo senders not yet created</strong>
                        <div class="mt-2">
                          @if (sendingDomainReady) {
                            These filled committee roles have no outbound sender yet. Extra addresses on a role that already has a sender are added from that role's Outbound Email tab.
                          } @else {
                            These filled committee roles have no outbound sender yet. Create senders after the sending domain is authenticated
                            (<a [routerLink]="'/' + mailSettingsDomainsPath" [queryParams]="mailSettingsDomainsQueryParams">Mail Settings → Domains</a>).
                            A subdomain of an authenticated domain is already ready.
                          }
                        </div>
                        <ul class="mt-2 mb-2">
                          @for (plan of missingCommitteeSenderPlans; track plan.email) {
                            <li>{{ plan.name }} - {{ plan.email }}</li>
                          }
                        </ul>
                        <div class="d-flex gap-2">
                          @if (sendingDomainReady) {
                            <button type="button" class="btn btn-sm btn-primary d-inline-flex align-items-start gap-2"
                                    [disabled]="creatingMissingSenders"
                                    (click)="createMissingCommitteeSenders()">
                              @if (creatingMissingSenders) {
                                <fa-icon [icon]="faSpinner" animation="spin"/>
                              } @else {
                                <fa-icon [icon]="faAdd"/>
                              }
                              Create {{ stringUtils.pluraliseWithCount(missingCommitteeSenderPlans.length, "missing sender") }}
                            </button>
                          }
                          <button type="button" class="btn btn-sm btn-quiet d-inline-flex align-items-center gap-2"
                                  (click)="committeeSendersAlertDismissed = true">
                            <fa-icon [icon]="faTimes"/>Dismiss
                          </button>
                        </div>
                        @if (missingSendersError) {
                          <div class="alert alert-danger d-flex align-items-start mt-3 mb-0">
                            <fa-icon [icon]="ALERT_ERROR.icon" class="me-2 mt-1"></fa-icon>
                            <div>
                              <strong>Could not create senders</strong>
                              <div>{{ missingSendersError }}</div>
                            </div>
                          </div>
                        }
                      </div>
                    </div>
                  }
                  @if (platformAdminEnabled && orphanedWorkerRows.length) {
                    <div class="thumbnail-heading-frame mb-3">
                      <div class="thumbnail-heading">Cloudflare Workers Without a Rule on This Site</div>
                      <p>These workers have no address rule on this site. <a [routerLink]="AdminPlatformPath.CLOUDFLARE_WORKERS">Check account-wide usage</a> before deleting.</p>
                      <app-cloudflare-workers-list [rows]="orphanedWorkerRows" [accountId]="cloudflareAccountId"
                        [allowDelete]="true" [deleteConfirmPending]="workerDeleteConfirmPending" [deletePending]="workerDeletePending"
                        emptyMessage="No workers without a rule on this site"
                        (requestDelete)="requestDeleteWorkerScript($event)" (cancelDelete)="cancelDeleteWorkerScript()"
                        (deleteWorker)="deleteWorkerScript($event)"/>
                    </div>
                  }
                  <ng-template #deleteRoleConfirm>
                    <div class="alert alert-warning d-flex align-items-start justify-content-between gap-3 py-2 mb-0">
                      <div class="d-flex align-items-start">
                        <fa-icon [icon]="ALERT_ERROR.icon" class="me-2 mt-1"/>
                        <div>
                          <strong class="d-block">Delete {{ pendingDeleteRole?.description || "this role" }}{{ pendingDeleteRole?.fullName ? " (" + pendingDeleteRole.fullName + ")" : "" }}?</strong>
                          @for (consequence of deleteRoleConsequences(); track consequence) {
                            <div>{{ consequence }}</div>
                          }
                        </div>
                      </div>
                      <div class="d-flex gap-2 flex-shrink-0">
                        <button type="button" class="btn btn-danger d-inline-flex align-items-center gap-2" (click)="executeDeleteRole()">
                          <fa-icon [icon]="faTrash"/>Delete
                        </button>
                        <button type="button" class="btn btn-quiet d-inline-flex align-items-center gap-2" (click)="cancelDeleteRole()">
                          <fa-icon [icon]="faTimes"/>Cancel
                        </button>
                      </div>
                    </div>
                  </ng-template>
                  @if (!editingRoleDraft) {
                    <div class="table-responsive table-container">
                      <table class="ngx-data-table">
                        <thead class="sticky-top">
                          <tr>
                            <th style="width: 150px" class="sortable" [class.sorted]="sortField === 'fullName'"
                                (click)="toggleSort('fullName')">
                              Name
                              <fa-icon [icon]="sortIcon('fullName')" class="sort-icon"></fa-icon>
                            </th>
                            <th class="sortable role-email-column" [class.sorted]="sortField === 'email'"
                                (click)="toggleSort('email')">
                              Email
                              <fa-icon [icon]="sortIcon('email')" class="sort-icon"></fa-icon>
                            </th>
                            <th style="width: 140px" class="sortable" [class.sorted]="sortField === 'roleType'"
                                (click)="toggleSort('roleType')">
                              Role
                              <fa-icon [icon]="sortIcon('roleType')" class="sort-icon"></fa-icon>
                            </th>
                            <th class="sortable" [class.sorted]="sortField === 'description'"
                                (click)="toggleSort('description')">
                              Description
                              <fa-icon [icon]="sortIcon('description')" class="sort-icon"></fa-icon>
                            </th>
                            <th style="width: 80px" class="sortable" [class.sorted]="sortField === 'vacant'"
                                (click)="toggleSort('vacant')">
                              Vacant
                              <fa-icon [icon]="sortIcon('vacant')" class="sort-icon"></fa-icon>
                            </th>
                            @if (cloudflareEmailRoutingService.emailForwardingAvailable()) {
                              <th style="width: 120px" class="sortable" [class.sorted]="sortField === 'emailForward'"
                                  (click)="toggleSort('emailForward')">
                                Email Forward
                                <fa-icon [icon]="sortIcon('emailForward')" class="sort-icon"></fa-icon>
                              </th>
                            }
                            <th style="width: 70px">Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          @for (role of filteredRoles; track $index) {
                            <tr [class.row-selected]="editingRoleOriginal === role || pendingDeleteRole === role || pendingCombineRole === role"
                                [class.has-role-chips]="ramblersChangesFor(role).length > 0 || holderNotMarkedCommittee(role)"
                                class="pointer" (click)="toggleEditRole(role)">
                              <td>
                                {{ role.fullName || '\u2014' }}
                                @if (memberLooksWrong(role)) {
                                  <span class="badge bg-warning ms-2"
                                        [tooltip]="wrongMemberTooltip(role)"><fa-icon [icon]="ALERT_ERROR.icon" class="me-1"/>Wrong member?</span>
                                } @else if (combinableRoles(role).length > 0) {
                                  <button type="button" class="badge bg-warning border-0 ms-2"
                                          (click)="startCombine(role); $event.stopPropagation()"
                                          [disabled]="!!editingRoleDraft || !!pendingDeleteRole"
                                          [tooltip]="duplicateMemberIdTooltip(role)">
                                    <fa-icon [icon]="faObjectGroup" class="me-1"/>Same member: combine
                                  </button>
                                } @else if (isDuplicateMemberIdRole(role)) {
                                  <span class="badge bg-warning ms-2"
                                        [tooltip]="duplicateMemberIdTooltip(role)">Same member</span>
                                }
                                @if (isDuplicateRoleType(role)) {
                                  <span class="badge bg-warning ms-2"
                                        [tooltip]="duplicateRoleTypeTooltip(role)">Shared role type</span>
                                }
                              </td>
                              <td class="small role-email">
                                <div>{{ role.email || '\u2014' }}</div>
                                @if (roleMailboxAddresses(role); as addresses) {
                                  @if (addresses.length > 1) {
                                    <div class="text-muted" [tooltip]="addresses.join(', ')" container="body">{{ stringUtils.pluraliseWithCount(addresses.length, "address", "addresses") }}</div>
                                  }
                                }
                              </td>
                              <td class="role-type">{{ roleTypeLabel(role.roleType) }}</td>
                              <td>{{ role.description }}</td>
                              <td class="text-center">
                                @if (role.vacant) {
                                  <span class="badge bg-warning">Yes</span>
                                }
                              </td>
                              @if (cloudflareEmailRoutingService.emailForwardingAvailable()) {
                                <td class="text-center">
                                  @switch (emailForwardStatus(role)) {
                                    @case (EmailForwardStatus.ACTIVE) {
                                      <span class="badge text-style-sunset"
                                            containerClass="email-forward-tooltip"
                                            tooltip="{{ roleEmailFor(role) }} &rarr; {{ resolvedForwardEmailFor(role) }}">Active</span>
                                    }
                                    @case (EmailForwardStatus.OUTDATED) {
                                      <span class="badge bg-warning"
                                            tooltip="Destination mismatch - click to update">Outdated</span>
                                    }
                                    @case (EmailForwardStatus.CATCH_ALL) {
                                      <span class="badge text-style-sunset"
                                            containerClass="email-forward-tooltip"
                                            tooltip="Routed via catch-all &rarr; {{ catchAllTooltipDestination() }}">Catch-all</span>
                                    }
                                    @case (EmailForwardStatus.WORKER) {
                                      <span class="badge text-style-sunset"
                                            containerClass="email-forward-tooltip"
                                            tooltip="{{ roleEmailFor(role) }} &rarr; {{ role.forwardEmailRecipients?.length || 0 }} recipients">Multiple</span>
                                    }
                                    @case (EmailForwardStatus.MISSING) {
                                      <span class="badge bg-warning"
                                            tooltip="No forwarding rule - click to create">Not Set</span>
                                    }
                                  }
                                </td>
                              }
                              <td>
                                @if (isContactUsSystemRole(role)) {
                                  <span class="d-inline-block" (click)="$event.stopPropagation()"
                                        tooltip="The Contact Us system role is the sender of contact-us emails and is linked across the site, so it can't be deleted.">
                                    <button type="button" class="role-delete-button" disabled>
                                      <fa-icon [icon]="faTrash"></fa-icon>
                                    </button>
                                  </span>
                                } @else {
                                  <button type="button" class="role-delete-button"
                                          (click)="confirmDeleteRole(role); $event.stopPropagation()"
                                          [disabled]="!!editingRoleDraft || !!pendingDeleteRole || !!pendingCombineRole" tooltip="Delete role">
                                    <fa-icon [icon]="faTrash"></fa-icon>
                                  </button>
                                }
                              </td>
                            </tr>
                            @if (holderNotMarkedCommittee(role)) {
                              <tr class="no-hover role-chips-row" [class.has-role-chips]="ramblersChangesFor(role).length > 0">
                                <td [attr.colspan]="cloudflareEmailRoutingService.emailForwardingAvailable() ? 7 : 6">
                                  <div class="role-chips">
                                    <span class="role-chips-label"><fa-icon [icon]="ALERT_ERROR.icon"/>Has a role here, but isn't marked as a Committee Member in Member Admin, so can't see committee documents:</span>
                                    <span class="role-chip">
                                      <span>Mark as Committee Member</span>
                                      <button type="button" class="role-chip-action" (click)="markHolderAsCommittee(role)"
                                              [disabled]="markingCommitteeMemberId === role.memberId"
                                              tooltip="Mark as Committee Member. This is saved straight away." placement="bottom" container="body"
                                              [attr.aria-label]="'Mark ' + role.fullName + ' as a Committee Member'">
                                        <fa-icon [icon]="markingCommitteeMemberId === role.memberId ? faSpinner : faCheck" [animation]="markingCommitteeMemberId === role.memberId ? 'spin' : undefined"/>
                                      </button>
                                    </span>
                                  </div>
                                </td>
                              </tr>
                            }
                            @if (ramblersChangesFor(role).length > 0) {
                              <tr class="no-hover role-chips-row">
                                <td [attr.colspan]="cloudflareEmailRoutingService.emailForwardingAvailable() ? 7 : 6">
                                  <div class="role-chips">
                                    <span class="role-chips-label"><fa-icon [icon]="faIdBadge"/>From Ramblers:</span>
                                    @for (change of ramblersChangesFor(role); track change.ramblersRole) {
                                      <span class="role-chip">
                                        <span [tooltip]="ramblersChangeSummary(change)" placement="bottom" [adaptivePosition]="false" container="body">{{ ramblersChipText(change) }}</span>
                                        <button type="button" class="role-chip-action" (click)="applyRamblersChange(change)"
                                                [tooltip]="ramblersChangeActionLabel(change)" placement="bottom" container="body"
                                                [attr.aria-label]="ramblersChangeActionLabel(change) + ': ' + ramblersChipText(change)">
                                          <fa-icon [icon]="faCheck"/>
                                        </button>
                                        <button type="button" class="role-chip-action" (click)="rejectRamblersChange(change)"
                                                tooltip="Reject: Ramblers has this wrong" placement="bottom" container="body"
                                                [attr.aria-label]="'Reject: ' + ramblersChipText(change)">
                                          <fa-icon [icon]="faTimes"/>
                                        </button>
                                      </span>
                                    }
                                  </div>
                                </td>
                              </tr>
                            }
                            @if (pendingCombineRole === role) {
                              <tr class="no-hover">
                                <td [attr.colspan]="cloudflareEmailRoutingService.emailForwardingAvailable() ? 7 : 6" class="p-2">
                                  <div class="alert alert-warning d-flex align-items-start mb-0">
                                    <fa-icon [icon]="ALERT_ERROR.icon" class="me-2 mt-1"></fa-icon>
                                    <div class="flex-grow-1">
                                      <strong>Combine {{ role.fullName }}'s roles</strong>
                                      <div class="mt-1">{{ role.description }} is kept, and mail is sent from {{ role.email || "the first address below" }}. Choose which roles to add to it:</div>
                                      @for (other of combinableRoles(role); track other.type) {
                                        <div class="form-check mt-1">
                                          <input type="checkbox" class="form-check-input" [id]="'combine-' + other.type"
                                                 [checked]="rolesToCombine.includes(other)" (change)="toggleRoleToCombine(other)">
                                          <label class="form-check-label" [for]="'combine-' + other.type">{{ other.description }} ({{ roleMailboxAddresses(other).join(", ") }})</label>
                                        </div>
                                      }
                                      <div class="mt-2">All their addresses and inbox conversations move to the one role. Nothing changes until you Save, but conversations can't be separated again afterwards.</div>
                                      @if (combiningSharesMail([role].concat(rolesToCombine))) {
                                        <div class="mt-2">Other people receive mail for some of these roles. They will receive it for the combined role.</div>
                                      }
                                      <div class="d-flex gap-2 mt-2">
                                        <button type="button" class="btn btn-sm btn-primary d-inline-flex align-items-center gap-2"
                                                [disabled]="rolesToCombine.length === 0" (click)="combineRoles()">
                                          <fa-icon [icon]="faObjectGroup"/>Combine
                                        </button>
                                        <button type="button" class="btn btn-sm btn-quiet d-inline-flex align-items-center gap-2" (click)="cancelCombine()">
                                          <fa-icon [icon]="faTimes"/>Cancel
                                        </button>
                                      </div>
                                    </div>
                                  </div>
                                </td>
                              </tr>
                            }
                            @if (pendingDeleteRole === role) {
                              <tr class="no-hover">
                                <td [attr.colspan]="cloudflareEmailRoutingService.emailForwardingAvailable() ? 7 : 6" class="p-2">
                                  <ng-container [ngTemplateOutlet]="deleteRoleConfirm"/>
                                </td>
                              </tr>
                            }
                          }
                          @for (member of unlinkedCommitteeMembers(); track member.id) {
                            <tr class="no-hover proposed-role-row has-role-chips">
                              <td class="proposed-role-text">{{ memberFullName(member) }}</td>
                              <td class="small proposed-role-text">{{ '—' }}</td>
                              <td class="proposed-role-text">{{ roleTypeLabel(RoleType.COMMITTEE_MEMBER) }}</td>
                              <td class="proposed-role-text">No role yet</td>
                              <td></td>
                              @if (cloudflareEmailRoutingService.emailForwardingAvailable()) {
                                <td></td>
                              }
                              <td></td>
                            </tr>
                            <tr class="no-hover role-chips-row">
                              <td [attr.colspan]="cloudflareEmailRoutingService.emailForwardingAvailable() ? 7 : 6">
                                <div class="role-chips">
                                  <span class="role-chips-label"><fa-icon [icon]="ALERT_ERROR.icon"/>Marked as a Committee Member in Member Admin, but has no role here:</span>
                                  <span class="role-chip">
                                    <span>Add a role</span>
                                    <button type="button" class="role-chip-action" (click)="addCommitteeRoleFor(member)"
                                            tooltip="Add role" placement="bottom" container="body" aria-label="Add role">
                                      <fa-icon [icon]="faCheck"/>
                                    </button>
                                  </span>
                                </div>
                              </td>
                            </tr>
                          }
                          @for (change of ramblersRolesToAdd(); track change.memberId) {
                            <tr class="no-hover proposed-role-row has-role-chips">
                              <td class="proposed-role-text">{{ change.memberName }}</td>
                              <td class="small proposed-role-text">{{ '—' }}</td>
                              <td class="proposed-role-text">{{ roleTypeLabel(RoleType.COMMITTEE_MEMBER) }}</td>
                              <td class="proposed-role-text">{{ change.description }}</td>
                              <td></td>
                              @if (cloudflareEmailRoutingService.emailForwardingAvailable()) {
                                <td></td>
                              }
                              <td></td>
                            </tr>
                            <tr class="no-hover role-chips-row">
                              <td [attr.colspan]="cloudflareEmailRoutingService.emailForwardingAvailable() ? 7 : 6">
                                <div class="role-chips">
                                  <span class="role-chips-label"><fa-icon [icon]="faIdBadge"/>From Ramblers:</span>
                                  <span class="role-chip">
                                    <span [tooltip]="ramblersChangeSummary(change)" placement="bottom" [adaptivePosition]="false" container="body">{{ ramblersChipText(change) }}</span>
                                    <button type="button" class="role-chip-action" (click)="applyRamblersChange(change)"
                                            tooltip="Add role" placement="bottom" container="body"
                                            [attr.aria-label]="'Add role: ' + ramblersChipText(change)">
                                      <fa-icon [icon]="faCheck"/>
                                    </button>
                                    <button type="button" class="role-chip-action" (click)="rejectRamblersChange(change)"
                                            tooltip="Reject: Ramblers has this wrong" placement="bottom" container="body"
                                            [attr.aria-label]="'Reject: ' + ramblersChipText(change)">
                                      <fa-icon [icon]="faTimes"/>
                                    </button>
                                  </span>
                                </div>
                              </td>
                            </tr>
                          }
                        </tbody>
                      </table>
                    </div>
                  } @else {
                    <div class="thumbnail-heading-frame">
                      <div class="thumbnail-heading">
                        {{ editingRoleHeading() }}
                      </div>
                      <app-committee-member [committeeMember]="editingRoleDraft"
                                            [roles]="committeeConfig.roles"
                                            [index]="editingRoleIndex()"/>
                      @if (pendingDeleteRole) {
                        <div class="mt-3"><ng-container [ngTemplateOutlet]="deleteRoleConfirm"/></div>
                      }
                      <div class="d-flex justify-content-end gap-2 mt-3 pe-2">
                        @if (editedRoleDeletable()) {
                          <button type="button" class="btn btn-danger d-inline-flex align-items-center gap-2 me-auto"
                            [disabled]="!!pendingDeleteRole" (click)="confirmDeleteRole(editingRoleOriginal)">
                            <fa-icon [icon]="faTrash"/>Delete role
                          </button>
                        }
                        <button type="button" class="btn btn-quiet d-inline-flex align-items-center gap-2"
                          (click)="cancelRoleEdit()">
                          <fa-icon [icon]="faTimes"/>Cancel
                        </button>
                        <button type="button" class="btn btn-success d-inline-flex align-items-center gap-2"
                          (click)="saveRoleEditAndPersist()">
                          <fa-icon [icon]="faSave"/>Save
                        </button>
                      </div>
                    </div>
                  }
                  @if (cloudflareEmailRoutingService.emailForwardingAvailable() && baseDomain) {
                      <div class="card ngx-data-card mb-3 mt-3">
                        <div class="card-header d-flex justify-content-between align-items-center">
                          <div>
                            <strong>Catch-all rule for *&commat;{{ baseDomain }}</strong>
                            @if (catchAllWorkerScriptName()) {
                              <span class="small text-muted ms-2">({{ catchAllWorkerScriptName() }})</span>
                              @if (catchAllDeployedRecipientCount()) {
                                <span class="small text-muted ms-2">· {{ stringUtils.pluraliseWithCount(catchAllDeployedRecipientCount(), "recipient") }} deployed</span>
                              }
                            }
                          </div>
                          <span class="badge {{ catchAllStatusBadgeClass() }}">{{ catchAllStatusLabel() }}</span>
                        </div>
                        <div class="card-body">
                          @if (isSharedZoneSubdomain()) {
                            <p class="small text-muted mb-2">
                              This subdomain shares the <strong>{{ parentZoneName() }}</strong> zone, so the Cloudflare catch-all rule itself is set once on the {{ parentZoneName() }} site (it must be pointed at the shared inbox router). What you set here is what that shared router does with any <code>&#64;{{ baseDomain }}</code> address that doesn't match a committee role rule:
                            </p>
                            <div class="form-check">
                              <input class="form-check-input" type="radio" name="site-catch-all-mode" id="site-catch-all-inbox"
                                     [checked]="siteCatchAllMode === InboxCatchAllMode.INBOX" (change)="siteCatchAllMode = InboxCatchAllMode.INBOX; editingSiteCatchAll = true">
                              <label class="form-check-label" for="site-catch-all-inbox">Deliver to this site's inbox (general mailbox)</label>
                            </div>
                            <div class="form-check">
                              <input class="form-check-input" type="radio" name="site-catch-all-mode" id="site-catch-all-forward"
                                     [checked]="siteCatchAllMode === InboxCatchAllMode.FORWARD" (change)="siteCatchAllMode = InboxCatchAllMode.FORWARD; editingSiteCatchAll = true">
                              <label class="form-check-label" for="site-catch-all-forward">Forward to an address</label>
                            </div>
                            @if (siteCatchAllMode === InboxCatchAllMode.FORWARD) {
                              <input type="email" class="form-control form-control-sm mt-1 mb-2"
                                     [(ngModel)]="siteCatchAllForwardTo" (ngModelChange)="editingSiteCatchAll = true"
                                     name="site-catch-all-forward-to"
                                     placeholder="e.g. committee@gmail.com">
                              <div class="small text-muted mb-2">Must be a verified Cloudflare forwarding destination. If the router can't reach it, mail falls back to the zone's shared fallback rather than being lost.</div>
                            }
                            <div class="form-check">
                              <input class="form-check-input" type="radio" name="site-catch-all-mode" id="site-catch-all-drop"
                                     [checked]="siteCatchAllMode === InboxCatchAllMode.DROP" (change)="siteCatchAllMode = InboxCatchAllMode.DROP; editingSiteCatchAll = true">
                              <label class="form-check-label" for="site-catch-all-drop">Drop (don't deliver unmatched mail)</label>
                            </div>
                            <div class="mt-3 d-flex gap-2">
                              <button class="btn btn-success btn-sm d-inline-flex align-items-center gap-2" type="button" (click)="saveSiteCatchAll()" [disabled]="siteCatchAllSaving">
                                @if (siteCatchAllSaving) {
                                  <fa-icon [icon]="faSpinner" animation="spin"/>
                                } @else {
                                  <fa-icon [icon]="faSave"/>
                                }
                                {{ siteCatchAllSaving ? "Saving..." : "Save catch-all" }}
                              </button>
                            </div>
                            <alert type="warning" class="zone-catch-all-note">
                              <fa-icon [icon]="ALERT_ERROR.icon"></fa-icon>
                              <strong class="ms-2">Depends on the zone catch-all</strong>
                              <span class="ms-2">This only applies while {{ parentZoneName() }} routes unmatched mail through the shared inbox router. The zone catch-all is currently <strong>{{ catchAllStatusLabel() }}</strong>.</span>
                            </alert>
                            @if (siteCatchAllError) {
                              <div class="alert alert-warning mt-2 mb-0">
                                <fa-icon [icon]="ALERT_ERROR.icon"></fa-icon>
                                <div><strong>Could not load catch-all routing</strong><div>{{ siteCatchAllError }}</div></div>
                              </div>
                            }
                          } @else {
                          <p class="small text-muted mb-2">
                            Mail to an address on <strong>{{ baseDomain }}</strong> that is not a committee role comes here.
                            @if (inboxFilesLocally()) {
                              This site keeps mail in the Admin Inbox, so unmatched mail is delivered there.
                            } @else {
                              This site reads a Gmail account, so unmatched mail is forwarded to that account.
                            }
                          </p>
                          @if (!editingCatchAll) {
                            <div class="d-flex flex-wrap align-items-center gap-2 mb-2">
                              <button class="btn btn-sm btn-primary d-inline-flex align-items-center gap-2" type="button" (click)="startEditCatchAll()">
                                <fa-icon [icon]="faEdit"/>Edit catch-all
                              </button>
                              @if (showCatchAllRedeploy()) {
                                <app-cloudflare-button button
                                  [disabled]="catchAllRedeploying"
                                  [loading]="catchAllRedeploying"
                                  (click)="redeployCatchAllWorker()"
                                  title="Redeploy Worker with latest code"></app-cloudflare-button>
                                <span class="small text-muted">{{ catchAllRedeployReason() }}</span>
                              }
                            </div>
                          } @else {
                            <div class="row g-2">
                              <div class="col-sm-4">
                                <label class="form-label">Action</label>
                                <select class="form-select form-select-sm" [ngModel]="catchAllDraftAction"
                                        (ngModelChange)="catchAllDraftActionChanged($event)"
                                        name="catch-all-action">
                                  @for (choice of catchAllActionChoices(); track choice.action) {
                                    <option [ngValue]="choice.action">{{ choice.label }}</option>
                                  }
                                </select>
                                <div class="small text-muted mt-1">{{ catchAllActionHelp() }}</div>
                              </div>
                              @if (catchAllDraftAction === CatchAllAction.SHARED_ROUTER) {
                                <div class="col-sm-8">
                                  <label class="form-label">Spare address if this site is down (optional)</label>
                                  <input type="email" class="form-control form-control-sm"
                                         [(ngModel)]="catchAllDraftSingleDestination"
                                         name="catch-all-router-fallback"
                                         placeholder="a mailbox that is not this site">
                                  <div class="small text-muted mt-1">
                                    Normal mail is filed in the Admin Inbox. An optional verified address receives mail if this site cannot accept it. Without one, delivery failures are reported in the worker logs.
                                  </div>
                                </div>
                              }
                              @if (catchAllDraftAction === CatchAllAction.FORWARD) {
                                <div class="col-sm-8">
                                  <label class="form-label">Destination email</label>
                                  @if (connectedGmailInboxes.length) {
                                    <select class="form-select form-select-sm"
                                            [ngModel]="catchAllDestinationToken()"
                                            (ngModelChange)="catchAllDestinationChanged($event)"
                                            name="catch-all-destination-select">
                                      @for (option of catchAllDestinationOptions(); track option.token) {
                                        <option [ngValue]="option.token">{{ option.label }}</option>
                                      }
                                    </select>
                                  }
                                  @if (!connectedGmailInboxes.length || catchAllDestinationToken() === CATCH_ALL_OTHER_DESTINATION) {
                                    <input type="email" class="form-control form-control-sm"
                                           [class.mt-2]="connectedGmailInboxes.length"
                                           [(ngModel)]="catchAllDraftSingleDestination"
                                           name="catch-all-destination"
                                           placeholder="recipient@example.com">
                                  }
                                </div>
                                @if (catchAllForwardDestinationUnverified()) {
                                  <div class="col-sm-12 mt-2">
                                    <div class="d-flex align-items-center gap-2">
                                      <div class="alert alert-warning mb-0 flex-grow-1">
                                        <fa-icon [icon]="ALERT_ERROR.icon"></fa-icon>
                                        @if (catchAllDestinationVerificationStatus() === DestinationVerificationStatus.NOT_REGISTERED) {
                                          <strong class="ms-2">Destination not verified</strong>
                                          <span class="ms-2">{{ catchAllDraftSingleDestination }} is not yet a verified forwarding destination, so Cloudflare cannot deliver mail to it. Register and verify it first.</span>
                                        } @else {
                                          <strong class="ms-2">Verification pending</strong>
                                          <span class="ms-2">{{ catchAllDraftSingleDestination }} has not yet confirmed the verification email from Cloudflare, so mail cannot be delivered there yet.</span>
                                        }
                                      </div>
                                      <app-cloudflare-button button
                                        [disabled]="catchAllVerifying" [loading]="catchAllVerifying"
                                        (click)="registerOrResendCatchAllDestination()"
                                        [title]="catchAllVerifyButtonTitle()"></app-cloudflare-button>
                                    </div>
                                    @if (catchAllVerificationMessage) {
                                      <div class="small text-muted mt-1">{{ catchAllVerificationMessage }}</div>
                                    }
                                  </div>
                                }
                              }
                              @if (catchAllDraftAction === CatchAllAction.WORKER) {
                                <div class="col-sm-12 mt-2">
                                  <label class="form-label">Recipients</label>
                                  <app-recipient-multi-select
                                    inputId="catch-all-recipients"
                                    [recipients]="catchAllDraftMultipleDestinations"
                                    (recipientsChange)="catchAllDraftMultipleDestinations = $event"/>
                                  @if (catchAllDraftRecipientsChanged()) {
                                    <div class="small text-muted mt-1">
                                      Recipients changed - click Save to redeploy the worker with the new list.
                                    </div>
                                  } @else if (catchAllDeployedScriptOutOfDate) {
                                    <div class="small text-muted mt-1">
                                      Worker code is out of date - saving will also redeploy with the latest template.
                                    </div>
                                  }
                                </div>
                              }
                              <div class="col-sm-12 mt-3 d-flex gap-2">
                                <button class="btn btn-success btn-sm d-inline-flex align-items-center gap-2" type="button"
                                        (click)="saveCatchAll()" [disabled]="catchAllSaving">
                                  @if (catchAllSaving) {
                                    <fa-icon [icon]="faSpinner" animation="spin"/>
                                  } @else {
                                    <fa-icon [icon]="faSave"/>
                                  }
                                  {{ catchAllSaving ? "Saving..." : "Save catch-all" }}
                                </button>
                                <button class="btn btn-quiet btn-sm d-inline-flex align-items-center gap-2" type="button"
                                        (click)="cancelEditCatchAll()" [disabled]="catchAllSaving">
                                  <fa-icon [icon]="faTimes"/>Cancel
                                </button>
                              </div>
                              @if (catchAllError) {
                                <div class="col-sm-12 mt-2">
                                  <div class="alert alert-warning mb-0">
                                    <fa-icon [icon]="ALERT_ERROR.icon"></fa-icon>
                                    <div><strong>Could not update catch-all routing</strong><div>{{ catchAllError }}</div></div>
                                  </div>
                                </div>
                              }
                            </div>
                          }
                          }
                        </div>
                      </div>
                    }
                </div>
                }
              </tab>
              <tab heading="Email logs" [active]="tabActive(CommitteeSettingsTab.EMAIL_LOGS)" (selectTab)="selectTab(CommitteeSettingsTab.EMAIL_LOGS)">
                @if (tabActive(CommitteeSettingsTab.EMAIL_LOGS)) {
                <div class="img-thumbnail thumbnail-admin-edit">
                  <p class="small text-muted mb-3">Inbound mail for this domain, from Cloudflare Email Routing. Includes catch-all and every role address.</p>
                  <app-email-routing-log
                    [workerScriptName]="inboxRouterScriptName()"
                    routeType="worker"/>
                </div>
                }
              </tab>
              <tab heading="File Types" [active]="tabActive(CommitteeSettingsTab.FILE_TYPES)" (selectTab)="selectTab(CommitteeSettingsTab.FILE_TYPES)">
                @if (tabActive(CommitteeSettingsTab.FILE_TYPES)) {
                <div class="img-thumbnail thumbnail-admin-edit">
                  <div class="row">
                    <div class="col-sm-12 mt-2 mb-2">
                      <app-content-text-editor standalone category="admin" name="committee-file-types-help"
                                           description="Committee file types help"/>
                    </div>
                  </div>
                  <button class="btn btn-primary mb-3" type="button" (click)="addFileType()" [disabled]="hasIncompleteFileType()">
                    <fa-icon [icon]="faAdd" class="me-2"/>Add file type
                  </button>
                  @if (hasIncompleteFileType()) {
                    <div class="alert alert-warning d-flex align-items-start mb-3">
                      <fa-icon [icon]="ALERT_ERROR.icon" class="me-2 mt-1"/>
                      <div><strong>Complete the file type first</strong>
                        <div>Enter a description and choose who can view it. Agenda and minutes types also need a meeting name. Complete or remove the unfinished row before adding another.</div>
                      </div>
                    </div>
                  }
                  <app-sortable-table [columns]="fileTypeColumns" [rows]="committeeConfig.fileTypes"
                                      [defaultSortKey]="fileTypeSortKey" [defaultSortDirection]="fileTypeSortDirection"
                                      [trackBy]="trackFileType" emptyMessage="No file types configured. Add a file type to get started."
                                      (sortChange)="fileTypeSortChanged($event)">
                    <ng-template [appSortableTableCell]="CommitteeFileTypeField.DESCRIPTION" let-fileType>
                      <input class="form-control" aria-label="File type" placeholder="File type description"
                             [(ngModel)]="fileType.description">
                    </ng-template>
                    <ng-template [appSortableTableCell]="CommitteeFileTypeField.MEETING_ROLE" let-fileType>
                      <select class="form-select" aria-label="Meeting role" [(ngModel)]="fileType.meetingRole">
                        <option [ngValue]="null">Not a meeting document</option>
                        <option [ngValue]="CommitteeFileMeetingRole.AGENDA">Agenda</option>
                        <option [ngValue]="CommitteeFileMeetingRole.MINUTES">Minutes</option>
                      </select>
                    </ng-template>
                    <ng-template [appSortableTableCell]="CommitteeFileTypeField.MEETING_CATEGORY" let-fileType>
                      <input class="form-control" aria-label="Meeting" placeholder="e.g. AGM"
                             [disabled]="!fileType.meetingRole" [(ngModel)]="fileType.meetingCategory">
                    </ng-template>
                    <ng-template [appSortableTableCell]="CommitteeFileTypeField.ACCESS_LEVEL" let-fileType>
                      <select class="form-select" aria-label="Who can view" [(ngModel)]="fileType.accessLevel">
                        @for (level of memberResourcesReferenceData.accessLevels(); track level.id) {
                          <option [ngValue]="level.id">{{ level.description }}</option>
                        }
                      </select>
                    </ng-template>
                    <ng-template [appSortableTableCell]="CommitteeFileTypeField.ACTIONS" let-fileType>
                      <button class="btn btn-quiet btn-icon" type="button" (click)="deleteFileType(fileType)"
                              aria-label="Remove file type" tooltip="Remove file type">
                        <fa-icon [icon]="faTrash"/>
                      </button>
                    </ng-template>
                  </app-sortable-table>
                  <p class="text-muted mt-2 mb-0">File administrators can still view and manage all documents, including hidden documents.</p>
                </div>
                }
              </tab>
              <tab heading="Documents Page" [active]="tabActive(CommitteeSettingsTab.DOCUMENTS_PAGE)" (selectTab)="selectTab(CommitteeSettingsTab.DOCUMENTS_PAGE)">
                @if (tabActive(CommitteeSettingsTab.DOCUMENTS_PAGE)) {
                <div class="img-thumbnail thumbnail-admin-edit">
                  <div class="row">
                    <div class="col-sm-12 mt-2 mb-2">
                      <p class="text-muted mb-2">New agendas and minutes are added to this page. Leave it on automatic
                        to use the documents page for the meeting year when one exists, or the first documents list on
                        the site.</p>
                    </div>
                    <div class="col-sm-12">
                      <div class="form-group mb-0">
                        <label for="documents-page-path">Documents page</label>
                        <select id="documents-page-path" class="form-select"
                                [(ngModel)]="committeeConfig.documentsPagePath">
                          <option [ngValue]="null">Choose automatically</option>
                          @for (page of documentsPages; track page.path) {
                            <option [ngValue]="page.path">{{ page.label }}</option>
                          }
                        </select>
                      </div>
                    </div>
                  </div>
                </div>
                }
              </tab>
              <tab heading="Meeting Frequency" [active]="tabActive(CommitteeSettingsTab.MEETING_FREQUENCY)" (selectTab)="selectTab(CommitteeSettingsTab.MEETING_FREQUENCY)">
                @if (tabActive(CommitteeSettingsTab.MEETING_FREQUENCY)) {
                <div class="img-thumbnail thumbnail-admin-edit">
                  <div class="row">
                    <div class="col-sm-12 mt-2 mb-2">
                      <p class="text-muted mb-2">How often does your committee meet? When you plan a meeting from the
                        Video Meetings page, the next date is suggested this far after the last committee meeting.</p>
                    </div>
                    <div class="col-sm-12">
                      <app-duration-picker [(amount)]="committeeConfig.meetingFrequencyAmount"
                                           [unit]="committeeConfig.meetingFrequencyUnit"
                                           (unitChange)="committeeConfig.meetingFrequencyUnit = $any($event)"
                                           [units]="meetingFrequencyUnitOptions"
                                           amountLabel="Meets every" unitLabel="Period"
                                           idPrefix="meeting-frequency"/>
                    </div>
                  </div>
                </div>
                }
              </tab>
              <tab heading="Expenses" [active]="tabActive(CommitteeSettingsTab.EXPENSES)" (selectTab)="selectTab(CommitteeSettingsTab.EXPENSES)">
                @if (tabActive(CommitteeSettingsTab.EXPENSES)) {
                <div class="img-thumbnail thumbnail-admin-edit">
                  <div class="row">
                    <div class="col-sm-12 mt-2 mb-2">
                      <app-content-text-editor standalone category="admin" name="committee-expenses-help"
                                           description="Committee file expenses help"/>
                    </div>
                  </div>
                  <div class="col-sm-12">
                    <div class="form-group">
                      <label for="cost-per-mile">Cost Per Mile</label>
                      @if (committeeConfig?.expenses) {
                        <input [(ngModel)]="committeeConfig.expenses.costPerMile"
                               type="text"
                               class="form-control input-sm" id="cost-per-mile"
                               placeholder="Enter cost per mile for travel expenses here">
                      }
                    </div>
                  </div>
                </div>
                }
              </tab>
            </tabset>
          }
          @if (notifyTarget.showAlert) {
            <div class="row">
              <div class="col-sm-12 mb-10">
                <div class="alert {{notifyTarget.alert.class}}">
                  <fa-icon [icon]="notifyTarget.alert.icon"></fa-icon>
                  <strong>{{ notifyTarget.alertTitle || "Committee settings" }}: </strong>
                  {{ notifyTarget.alertMessage }}
                </div>
              </div>
            </div>
          }
        </div>
        @if (pendingHiddenMailboxes.length > 0) {
          <div class="col-sm-12">
            <div class="alert alert-warning d-flex align-items-start">
              <fa-icon [icon]="ALERT_ERROR.icon" class="me-2 mt-1"></fa-icon>
              <div class="flex-grow-1">
                <strong>Saving will hide inbox conversations</strong>
                <ul class="mb-2 mt-1">
                  @for (mailbox of pendingHiddenMailboxes; track mailbox.roleType) {
                    <li>{{ stringUtils.pluraliseWithCount(mailbox.conversations, "conversation") }} in {{ mailbox.description }}, because {{ hiddenMailboxReasonText(mailbox) }}</li>
                  }
                </ul>
                <div class="mb-2">Nothing is deleted, but these conversations stop showing in the inbox until the role has an email address again or they are moved to another mailbox.</div>
                <div class="d-flex gap-2">
                  <button type="button" class="btn btn-danger d-inline-flex align-items-center gap-2" (click)="saveHidingMailboxes()">
                    <fa-icon [icon]="faSave"/>Save anyway
                  </button>
                  <button type="button" class="btn btn-quiet d-inline-flex align-items-center gap-2" (click)="cancelHidingMailboxes()">
                    <fa-icon [icon]="faTimes"/>Cancel
                  </button>
                </div>
              </div>
            </div>
          </div>
        }
        <div class="col-sm-12">
          <app-form-save-actions
            [disabled]="notReady()"
            [actions]="formSaveActions"/>
        </div>
      </div>
    </app-page>`,
    imports: [PageComponent, NgTemplateOutlet, TabsetComponent, TabDirective, ContentTextEditor, CommitteeMemberEditor, EmailRoutingLogComponent, TooltipDirective, FontAwesomeModule, FormsModule, AlertComponent, AsyncPipe, RouterLink, RecipientMultiSelect, CloudflareButton, FormSaveActionsComponent, DurationPickerComponent, CommitteeUnassignedRolesComponent, CommitteeRamblersRolesComponent, SortableTableComponent, SortableTableCellDirective, CloudflareWorkersList]
})
export class CommitteeSettingsComponent implements OnInit, OnDestroy {
  @ViewChild(CommitteeMemberEditor) private roleEditor: CommitteeMemberEditor | null = null;
  protected readonly AdminPlatformPath = AdminPlatformPath;
  adminPlatformEnvironmentManagementSetupPath = AdminPlatformPath.ENVIRONMENT_MANAGEMENT_SETUP;
  public formSaveActions: FormSaveActions = {
    save: () => this.save(),
    saveAndExit: () => this.saveAndExit(),
    undo: () => this.undoChanges(),
    cancel: () => this.cancel()
  };

  protected memberResourcesReferenceData = inject(MemberResourcesReferenceDataService);
  protected readonly CommitteeFileTypeField = CommitteeFileTypeField;
  protected fileTypeSortKey: string = CommitteeFileTypeField.DESCRIPTION;
  protected fileTypeSortDirection = ASCENDING;
  protected readonly trackFileType = (_index: number, fileType: CommitteeFileType) => fileType;
  protected readonly fileTypeColumns: SortableTableColumn<CommitteeFileType>[] = [
    {key: CommitteeFileTypeField.DESCRIPTION, label: "File type", sortKey: CommitteeFileTypeField.DESCRIPTION},
    {key: CommitteeFileTypeField.MEETING_ROLE, label: "Meeting role", sortKey: CommitteeFileTypeField.MEETING_ROLE},
    {key: CommitteeFileTypeField.MEETING_CATEGORY, label: "Meeting", sortKey: CommitteeFileTypeField.MEETING_CATEGORY},
    {key: CommitteeFileTypeField.ACCESS_LEVEL, label: "Who can view", sortKey: CommitteeFileTypeField.ACCESS_LEVEL, cellGetter: fileType => this.memberResourcesReferenceData.accessLevelFor(committeeFileAccessLevel(fileType))?.description},
    {key: CommitteeFileTypeField.ACTIONS, label: "Actions"}
  ];
  private logger: Logger = inject(LoggerFactory).createLogger("CommitteeSettingsComponent", NgxLoggerLevel.ERROR);
  stringUtils = inject(StringUtilsService);
  private dateUtils = inject(DateUtilsService);
  private urlService = inject(UrlService);
  private router = inject(Router);
  private activatedRoute = inject(ActivatedRoute);
  private committeeConfigService = inject(CommitteeConfigService);
  private committeeFileService = inject(CommitteeFileService);
  cloudflareEmailRoutingService = inject(CloudflareEmailRoutingService);
  private cloudflareUrl = inject(CloudflareUrlService);
  protected readonly cloudflareDashboardUrl = this.cloudflareUrl.dashboard();
  protected readonly cloudflareApiTokensUrl = this.cloudflareUrl.apiTokens();
  inboxRouterScriptName(): string {
    return inboxRouterWorkerName(this.cloudflareZoneName || this.baseDomain);
  }
  private committeeQueryService = inject(CommitteeQueryService);
  private memberService = inject(MemberService);
  private environmentSetupService = inject(EnvironmentSetupService);
  private inboxService = inject(InboxService);
  mailMessagingService = inject(MailMessagingService);
  private mailService = inject(MailService);
  private systemConfigService = inject(SystemConfigService);
  private webSocketClientService = inject(WebSocketClientService);
  private notifierService = inject(NotifierService);
  private subscriptions: Subscription[] = [];
  private pendingEditType: string | null = null;
  private notify: AlertInstance;
  public notifyTarget: AlertTarget = {};
  public notification: Notification;
  public committeeConfig: CommitteeConfig;
  documentsPages: CommitteeDocumentsPageChoice[] = [];
  protected readonly CommitteeSettingsTab = CommitteeSettingsTab;
  protected readonly knownTabs: string[] = values(CommitteeSettingsTab);
  protected selectedTab: string = CommitteeSettingsTab.COMMITTEE_MEMBERS;
  protected readonly meetingFrequencyUnitOptions = RANGE_UNIT_OPTIONS;
  protected readonly environmentSetupGlobalQueryParams = {[StoredValue.TAB]: toKebabCase(EnvironmentSetupTab.SETTINGS), [StoredValue.SUB_TAB]: EnvironmentSettingsSubTab.GLOBAL};
  protected readonly ALERT_ERROR = ALERT_ERROR;
  protected readonly roleTypeLabel = roleTypeLabel;
  protected readonly EmailForwardStatus = EmailForwardStatus;
  protected readonly CatchAllAction = CatchAllAction;
  protected readonly CommitteeFileMeetingRole = CommitteeFileMeetingRole;
  protected readonly faClose = faClose;
  protected readonly faAdd = faAdd;
  protected readonly faCheck = faCheck;
  protected readonly faIdBadge = faIdBadge;
  protected readonly faObjectGroup = faObjectGroup;
  protected readonly combiningSharesMail = combiningSharesMail;
  protected readonly RoleType = RoleType;
  ramblersChanges: CommitteeRoleChange[] = [];
  ramblersSuggestionsHidden = false;
  members: Member[] = [];
  markingCommitteeMemberId: string | null = null;
  protected readonly faEdit = faEdit;
  protected readonly faSave = faSave;
  protected readonly faSpinner = faSpinner;
  protected readonly faTimes = faTimes;
  protected readonly faTrash = faTrash;
  protected readonly faExternalLinkAlt = faExternalLinkAlt;
  protected readonly faSearch = faSearch;
  protected readonly faSort = faSort;
  protected readonly faSortUp = faSortUp;
  protected readonly faSortDown = faSortDown;

  editingRoleOriginal: CommitteeMember | null = null;
  editingRoleDraft: CommitteeMember | null = null;
  pendingDeleteRole: CommitteeMember | null = null;
  pendingCombineRole: CommitteeMember | null = null;
  rolesToCombine: CommitteeMember[] = [];
  searchTerm = "";
  sortField: keyof CommitteeMember | "emailForward" | null = "fullName";
  sortDirection: SortDirection = SortDirection.ASC;
  emailRoutingRules: EmailRoutingRule[] = [];
  catchAllRule: EmailRoutingRule = null;
  editingCatchAll = false;
  catchAllDraftAction: CatchAllAction = CatchAllAction.DISABLED;
  catchAllDraftSingleDestination = "";
  catchAllDraftMultipleDestinations: string[] = [];
  readonly CATCH_ALL_OTHER_DESTINATION = "__other__";
  connectedGmailInboxes: string[] = [];
  catchAllSaving = false;
  catchAllError: string | null = null;
  catchAllDeployedRecipients: string[] = [];
  catchAllDeployedScriptOutOfDate = false;
  catchAllRouterNeedsRefresh = false;
  catchAllRedeploying = false;
  destinationAddresses: DestinationAddress[] = [];
  catchAllVerifying = false;
  catchAllVerificationMessage: string | null = null;
  protected readonly DestinationVerificationStatus = DestinationVerificationStatus;
  workerScripts: EmailWorkerScript[] = [];
  workerDeletePending: string | null = null;
  baseDomain = "";
  savedCommitteeConfig: CommitteeConfig | null = null;
  discardUnsavedChanges = false;
  pendingHiddenMailboxes: HiddenCommitteeMailbox[] = [];
  exitAfterConfirmedSave = false;
  roleTypeRenames: Record<string, string> = {};
  hiddenConversationCount = 0;
  inboxPath = AdminPath.INBOX;
  cloudflareAccountId: string = "";
  cloudflareZoneId: string = "";
  cloudflareOwnsZone: boolean;
  cloudflareZoneName = "";
  private systemConfigInternal: SystemConfig;
  protected editingSiteCatchAll = false;
  protected siteCatchAllMode: InboxCatchAllMode;
  protected siteCatchAllForwardTo = "";
  protected siteCatchAllSaving = false;
  protected siteCatchAllError: string = null;
  protected readonly InboxCatchAllMode = InboxCatchAllMode;
  platformAdminEnabled = false;
  committeeMembersLoaded = false;
  committeeSendersAlertDismissed = false;
  missingCommitteeSenderPlans: CommitteeSenderPlan[] = [];
  creatingMissingSenders = false;
  missingSendersError: string = null;
  sendingDomainReady = false;
  mailSettingsDomainsPath = AdminPath.MAIL_SETTINGS;
  mailSettingsDomainsQueryParams = { [StoredValue.TAB]: toKebabCase(MailSettingsTab.DOMAINS) };

  private readonly onRoleEditEscape = (event: KeyboardEvent) => {
    const target = event.target as HTMLElement;
    if (event.key === "Escape" && this.editingRoleDraft && !target?.closest(".mailbox-rename-input")) {
      event.preventDefault();
      this.cancelRoleEdit();
    }
  };

  ngOnInit() {
    document.addEventListener("keydown", this.onRoleEditEscape, true);
    this.notify = this.notifierService.createAlertInstance(this.notifyTarget);
    this.cloudflareEmailRoutingService.invalidateCache();
    this.committeeConfigService.refreshConfig();
    void this.refreshHiddenConversationCount();
    this.committeeFileService.committeeDocumentsPages()
      .then(pages => this.documentsPages = pages)
      .catch(error => this.logger.error("committee documents pages not available:", error));
    this.webSocketClientService.connect().catch(() => this.logger.info("WebSocket unavailable for live config updates"));
    this.subscriptions.push(this.webSocketClientService.receiveMessages<{key: string}>(MessageType.CONFIG_UPDATED)
      .pipe(filter(event => event?.key === ConfigKey.COMMITTEE))
      .subscribe(() => {
        this.logger.info("committee config updated by another user — refreshing");
        this.cloudflareEmailRoutingService.invalidateCache();
        this.committeeConfigService.refreshConfig();
      }));
    this.subscriptions.push(this.systemConfigService.events().subscribe(config => {
      this.systemConfigInternal = config;
      if (!this.editingSiteCatchAll && !this.editingCatchAll) {
        this.siteCatchAllForwardTo = config?.inbox?.catchAll?.forwardTo || "";
        this.siteCatchAllMode = config?.inbox?.catchAll?.mode ?? InboxCatchAllMode.INBOX;
      }
    }));
    this.committeeQueryService.queryCommitteeMembers()
      .then(() => this.committeeMembersLoaded = true)
      .catch(err => this.logger.error("Committee members not available:", err));
    this.cloudflareEmailRoutingService.queryCloudflareConfig()
      .then(config => {
        if (config?.configured !== false) {
          this.cloudflareEmailRoutingService.queryRules().catch(err => this.logger.error("Email routing rules not available:", err));
          this.cloudflareEmailRoutingService.queryCatchAllRule().catch(err => this.logger.error("Catch-all rule not available:", err));
          this.cloudflareEmailRoutingService.queryWorkers().catch(err => this.logger.error("Cloudflare workers not available:", err));
          this.cloudflareEmailRoutingService.queryDestinationAddresses().catch(err => this.logger.error("Cloudflare destination addresses not available:", err));
        }
      })
      .catch(err => this.logger.error("Cloudflare config not available:", err));
    this.environmentSetupService.status()
      .then(status => this.platformAdminEnabled = status.platformAdminEnabled)
      .catch(err => this.logger.error("Platform admin status not available:", err));
    this.loadConnectedGmailInboxes();
    this.refreshMissingCommitteeSenders();
    this.subscriptions.push(
      this.activatedRoute.queryParams.subscribe(params => {
        const editType = queryValueFrom(params, StoredValue.EDIT, QUERY_SPECS[StoredValue.EDIT]);
        const search = queryValueFrom(params, StoredValue.SEARCH, QUERY_SPECS[StoredValue.SEARCH]);
        const sort = queryValueFrom(params, StoredValue.SORT, QUERY_SPECS[StoredValue.SORT]);
        const sortOrder = queryValueFrom(params, StoredValue.SORT_ORDER, QUERY_SPECS[StoredValue.SORT_ORDER]);
        if (search && !this.searchTerm) {
          this.searchTerm = search;
        }
        if (sort) {
          this.sortField = sort as keyof CommitteeMember | "emailForward";
        }
        if (sortOrder) {
          this.sortDirection = sortDirectionParam(sortDirectionFromParam(sortOrder, ASCENDING));
        }
        const fileTypeSortKey = queryValueFrom(params, StoredValue.COMMITTEE_FILE_TYPE_SORT, QUERY_SPECS[StoredValue.COMMITTEE_FILE_TYPE_SORT]);
        this.fileTypeSortKey = this.fileTypeColumns.some(column => column.sortKey === fileTypeSortKey) ? fileTypeSortKey : CommitteeFileTypeField.DESCRIPTION;
        this.fileTypeSortDirection = sortDirectionFromParam(queryValueFrom(params, StoredValue.COMMITTEE_FILE_TYPE_SORT_ORDER, QUERY_SPECS[StoredValue.COMMITTEE_FILE_TYPE_SORT_ORDER]), ASCENDING);
        const tab = queryValueFrom(params, StoredValue.TAB, QUERY_SPECS[StoredValue.TAB]);
        if (tab) {
          const requested = tab === LEGACY_COMMITTEE_CONFIGURATION_TAB ? CommitteeSettingsTab.FILE_TYPES : tab;
          this.selectedTab = this.knownTabs.includes(requested) ? requested : CommitteeSettingsTab.COMMITTEE_MEMBERS;
        }
        if (editType && this.committeeConfig) {
          this.openEditorForType(editType);
        } else if (editType) {
          this.pendingEditType = editType;
        }
      }),
      this.committeeConfigService.committeeConfigEvents().subscribe(committeeConfig => {
        const incoming = cloneDeep({...committeeConfig, fileTypes: mapCommitteeFileTypeAccessLevels(committeeConfig.fileTypes)});
        this.committeeConfig = this.discardUnsavedChanges ? incoming : committeeConfigWithIncoming(this.committeeConfig, this.savedCommitteeConfig, incoming);
        this.savedCommitteeConfig = cloneDeep(incoming);
        this.discardUnsavedChanges = false;
        this.cancelCombine();
        if (!this.committeeConfig?.expenses) {
          this.committeeConfig.expenses = {costPerMile: DEFAULT_COST_PER_MILE};
        }
        if (!this.committeeConfig.documentsPagePath) {
          this.committeeConfig.documentsPagePath = null;
        }
        if (this.pendingEditType) {
          this.openEditorForType(this.pendingEditType);
          this.pendingEditType = null;
        }
        this.logger.info("retrieved committeeConfig", committeeConfig);
        if (this.editingRoleDraft?.type) {
          const updated = this.committeeConfig.roles?.find(role => role.type === this.editingRoleDraft.type);
          if (updated) {
            this.editingRoleOriginal = updated;
          }
        }
        this.pendingDeleteRole = this.committeeConfig.roles?.find(role => role.type === this.pendingDeleteRole?.type) ?? null;
        this.refreshMissingCommitteeSenders();
      }),
      this.cloudflareEmailRoutingService.rulesNotifications().subscribe(rules => {
        this.emailRoutingRules = rules;
      }),
      this.cloudflareEmailRoutingService.catchAllNotifications().subscribe(rule => {
        this.catchAllRule = rule;
        this.refreshDeployedCatchAllWorkerInfo();
      }),
      this.cloudflareEmailRoutingService.destinationAddressesNotifications().subscribe(addresses => {
        this.destinationAddresses = addresses || [];
      }),
      this.cloudflareEmailRoutingService.workersNotifications().subscribe(workers => {
        this.workerScripts = workers;
      }),
      this.cloudflareEmailRoutingService.cloudflareConfigNotifications().subscribe((config: NonSensitiveCloudflareConfig) => {
        this.baseDomain = config?.baseDomain || "";
        this.cloudflareAccountId = config?.accountId || "";
        this.cloudflareZoneId = config?.zoneId || "";
        this.cloudflareOwnsZone = config?.ownsZone;
        this.cloudflareZoneName = config?.zoneName || "";
        this.refreshMissingCommitteeSenders();
      })
    );
  }

  ngOnDestroy(): void {
    document.removeEventListener("keydown", this.onRoleEditEscape, true);
    this.subscriptions.forEach(subscription => subscription.unsubscribe());
  }

  private refreshMissingCommitteeSenders(): void {
    if (!this.mailMessagingService.brevoAccountConfigured() || !this.committeeConfig || !this.baseDomain) {
      this.missingCommitteeSenderPlans = [];
      this.sendingDomainReady = false;
    } else {
      Promise.all([this.mailService.querySenders(), this.mailService.listDomains()])
        .then(([response, domains]) => {
          const existing = (response?.senders || []).map((sender: Sender) => sender.email);
          this.sendingDomainReady = sendingDomainAuthenticated(this.baseDomain, domains || []);
          this.missingCommitteeSenderPlans = unregisteredCommitteeSenders(this.committeeConfig, this.baseDomain, existing);
        })
        .catch(error => {
          this.logger.error("Committee senders not available:", error);
          this.missingCommitteeSenderPlans = [];
          this.sendingDomainReady = false;
        });
    }
  }

  async createMissingCommitteeSenders(): Promise<void> {
    const toCreate = this.missingCommitteeSenderPlans;
    if (!this.sendingDomainReady || toCreate.length === 0) {
      this.missingSendersError = null;
    } else {
      this.creatingMissingSenders = true;
      this.missingSendersError = null;
      try {
        await toCreate.reduce(async (previous, plan) => {
          await previous;
          if (!this.missingSendersError) {
            try {
              const created = await this.mailService.createSender({ active: true, name: plan.name, email: plan.email });
              if (!created?.id) {
                this.missingSendersError = `Error creating sender ${plan.email}`;
              }
            } catch (error) {
              this.missingSendersError = extractErrorMessage(error);
            }
          }
        }, Promise.resolve());
      } finally {
        this.creatingMissingSenders = false;
        this.refreshMissingCommitteeSenders();
      }
    }
  }

  get filteredRoles(): CommitteeMember[] {
    if (!this.committeeConfig?.roles) return [];
    const term = this.searchTerm?.toLowerCase();
    const filtered = this.committeeConfig.roles.filter(role =>
      !term ||
      role.description?.toLowerCase().includes(term) ||
      role.fullName?.toLowerCase().includes(term) ||
      role.email?.toLowerCase().includes(term) ||
      this.roleMailboxAddresses(role).some(address => address.toLowerCase().includes(term)) ||
      role.roleType?.toLowerCase().includes(term)
    );
    return this.sortRoles(filtered);
  }

  roleMailboxAddresses(role: CommitteeMember): string[] {
    return roleEmailAddresses(role, this.baseDomain);
    }

  get vacantCount(): number {
    return this.committeeConfig?.roles?.filter(r => r.vacant).length || 0;
  }

  get committeeMembersWithoutRole(): Member[] {
    const linkedMemberIds = new Set((this.committeeConfig?.roles ?? []).map(role => role.memberId).filter(Boolean));
    return (this.committeeQueryService.committeeMembers ?? []).filter(member => member.committee && !linkedMemberIds.has(member.id));
  }

  memberFullName(member: Member): string {
    const firstName = member?.firstName || member?.title || "";
    const lastName = member?.lastName || "";
    return `${firstName} ${firstName === lastName ? "" : lastName}`.trim();
  }

  private roleForMember(member: Member): CommitteeMember {
    const fullName = this.memberFullName(member);
    const role = this.committeeConfigService.emptyCommitteeMember();
    role.memberId = member.id;
    role.fullName = fullName;
    role.roleType = RoleType.COMMITTEE_MEMBER;
    role.description = fullName;
    role.emailDerivation = EmailDerivation.FULL_NAME;
    role.vacant = false;
    if (this.baseDomain) {
      role.email = `${toDotCase(fullName)}@${this.baseDomain}`;
    }
    role.type = uniqueCommitteeRoleType(
      toKebabCase(fullName),
      (this.committeeConfig?.roles ?? []).map(existing => existing.type),
      role.email
    );
    role.nameAndDescription = this.committeeConfigService.nameAndDescriptionFrom(role);
    return role;
  }

  ramblersRolesApplied(roles: CommitteeMember[]): void {
    this.committeeConfig.roles = roles.map(role => ({...role, nameAndDescription: this.committeeConfigService.nameAndDescriptionFrom(role)}));
  }

  private visibleRamblersChanges(): CommitteeRoleChange[] {
    return this.ramblersSuggestionsHidden ? [] : this.ramblersChanges;
  }

  ramblersChangesFor(role: CommitteeMember): CommitteeRoleChange[] {
    return this.visibleRamblersChanges().filter(change => change.kind !== CommitteeRoleChangeKind.CREATE && change.roleType === role.type);
  }

  ramblersRolesToAdd(): CommitteeRoleChange[] {
    const term = this.searchTerm?.toLowerCase();
    return this.visibleRamblersChanges()
      .filter(change => change.kind === CommitteeRoleChangeKind.CREATE)
      .filter(change => !term || change.description.toLowerCase().includes(term) || (change.memberName ?? "").toLowerCase().includes(term));
  }

  ramblersChangeSummary(change: CommitteeRoleChange): string {
    return committeeRoleChangeSummary(change);
  }

  ramblersChipText(change: CommitteeRoleChange): string {
    return committeeRoleChangeChipText(change);
  }

  ramblersChangeActionLabel(change: CommitteeRoleChange): string {
    return committeeRoleChangeActionLabel(change);
  }

  applyRamblersChange(change: CommitteeRoleChange): void {
    this.ramblersRolesApplied(committeeRolesWithChange(this.committeeConfig.roles, change, this.baseDomain || null));
  }

  rejectRamblersChange(change: CommitteeRoleChange): void {
    this.committeeConfig.rejectedRamblersRoles = [...(this.committeeConfig.rejectedRamblersRoles ?? []), ...rejectedRamblersRoles(change, this.dateUtils.dateTimeNowAsValue())];
  }

  unlinkedCommitteeMembers(): Member[] {
    const term = this.searchTerm?.toLowerCase();
    const proposedByRamblers = this.ramblersChanges.filter(change => change.kind === CommitteeRoleChangeKind.CREATE).map(change => change.memberId);
    return this.committeeMembersLoaded
      ? this.committeeMembersWithoutRole
        .filter(member => !proposedByRamblers.includes(member.id))
        .filter(member => !term || this.memberFullName(member).toLowerCase().includes(term))
      : [];
  }

  addCommitteeRoleFor(member: Member): void {
    this.committeeConfig.roles = [...this.committeeConfig.roles, this.roleForMember(member)];
  }

  isDuplicateMemberIdRole(role: CommitteeMember): boolean {
    return !this.isContactUsSystemRole(role) && roleSharesMemberByName(role, this.rolesExceptContactUs());
  }

  private rolesExceptContactUs(): CommitteeMember[] {
    return (this.committeeConfig?.roles ?? []).filter(role => !this.isContactUsSystemRole(role));
  }

  private linkedMember(role: CommitteeMember): Member | null {
    return this.members.find(member => member.id === role.memberId) ?? null;
  }

  holderNotMarkedCommittee(role: CommitteeMember): boolean {
    return roleHolderNotMarkedCommittee(role, this.linkedMember(role)) && !this.memberLooksWrong(role);
  }

  async markHolderAsCommittee(role: CommitteeMember): Promise<void> {
    this.markingCommitteeMemberId = role.memberId;
    try {
      const latest = await this.memberService.getById(role.memberId);
      const updated = await this.memberService.update({...latest, committee: true});
      this.members = this.members.map(member => member.id === updated.id ? updated : member);
      await this.committeeQueryService.queryCommitteeMembers();
      this.notify.success({title: "Committee Member", message: `${this.memberFullName(updated)} is now marked as a Committee Member`});
    } catch (error) {
      this.notify.error(error);
    } finally {
      this.markingCommitteeMemberId = null;
    }
  }

  private linkedMemberName(role: CommitteeMember): string | null {
    const linked = this.linkedMember(role);
    return linked ? this.memberFullName(linked) : null;
  }

  memberLooksWrong(role: CommitteeMember): boolean {
    return !this.isContactUsSystemRole(role) && roleMemberLooksWrong(role, this.rolesExceptContactUs(), this.linkedMemberName(role));
  }

  wrongMemberTooltip(role: CommitteeMember): string {
    const linkedName = this.linkedMemberName(role);
    return linkedName
      ? `Linked to ${linkedName}, not ${role.fullName}. Edit the role to choose the right member.`
      : `Linked to the same member as a role held by someone else. Edit the role to check the member is ${role.fullName}.`;
  }

  isDuplicateRoleType(role: CommitteeMember): boolean {
    return Boolean(role.type) && (this.committeeConfig?.roles ?? []).filter(candidate => candidate.type === role.type).length > 1;
  }

  duplicateRoleTypeTooltip(role: CommitteeMember): string {
    const others = (this.committeeConfig?.roles ?? [])
      .filter(candidate => candidate !== role && candidate.type === role.type)
      .map(candidate => candidate.email || candidate.description || candidate.fullName)
      .filter(Boolean);
    return others.length > 0
      ? `Role type ${role.type} is also used by ${others.join(", ")}. Save Committee Settings to give each role its own type.`
      : "";
  }

  duplicateMemberIdTooltip(role: CommitteeMember): string {
    const memberId = assignedMemberId(role.memberId);
    const otherRoles = (this.committeeConfig?.roles ?? [])
      .filter(other => !!memberId && other !== role && assignedMemberId(other.memberId) === memberId)
      .map(other => other.description || other.fullName || roleTypeLabel(other.roleType))
      .filter(Boolean);
    if (otherRoles.length === 0) {
      return "";
    } else {
      return `The same member is also mapped to ${otherRoles.join(", ")}`;
    }
  }

  get workerScriptsSorted(): EmailWorkerScript[] {
    return [...(this.workerScripts || [])].sort(sortBy("id"));
  }

  get orphanedWorkerScripts(): EmailWorkerScript[] {
    return this.workerScriptsSorted.filter(script => !this.workerRuleForScript(script.id));
  }

  readonly addressRuleColumns: SortableTableColumn<DomainRoutingRuleSummary>[] = [
    {key: "address", label: "Address", sortKey: "address", cellGetter: row => row.address},
    {key: "roleLabel", label: "Committee role", sortKey: "roleLabel", cellGetter: row => row.roleLabel || "Not a committee role mailbox"},
    {key: "actionLabel", label: "What Cloudflare does", sortKey: "actionLabel", cellGetter: row => row.actionLabel}
  ];

  readonly trackAddressRule = (_index: number, row: DomainRoutingRuleSummary) => `${row.kind}-${row.address}`;

  get orphanedWorkerRows(): CloudflareWorkerRow[] {
    return this.orphanedWorkerScripts.map(script => ({
      id: script.id,
      mapped: this.workerMappingLabel(script.id)
    }));
  }

  private sortValue(role: CommitteeMember): string | boolean {
    if (this.sortField === "emailForward") {
      return this.emailForwardStatus(role);
    }
    return role[this.sortField as keyof CommitteeMember] as string | boolean;
  }

  private sortRoles(roles: CommitteeMember[]): CommitteeMember[] {
    if (!this.sortField) return roles;
    const direction = this.sortDirection;
    return [...roles].sort((a, b) => {
      const aVal = this.sortValue(a);
      const bVal = this.sortValue(b);
      if (aVal === null || aVal === undefined) return 1;
      if (bVal === null || bVal === undefined) return -1;
      let comparison = 0;
      if (isString(aVal) && isString(bVal)) {
        comparison = aVal.localeCompare(bVal);
      } else if (isBoolean(aVal) && isBoolean(bVal)) {
        comparison = (aVal === bVal) ? 0 : aVal ? 1 : -1;
      }
      return direction === SortDirection.ASC ? comparison : -comparison;
    });
  }

  toggleSort(field: keyof CommitteeMember | "emailForward") {
    if (this.sortField === field) {
      this.sortDirection = this.sortDirection === SortDirection.ASC ? SortDirection.DESC : SortDirection.ASC;
    } else {
      this.sortField = field;
      this.sortDirection = SortDirection.ASC;
    }
  }

  sortIcon(field: keyof CommitteeMember | "emailForward") {
    if (this.sortField !== field) return this.faSort;
    return this.sortDirection === SortDirection.ASC ? this.faSortUp : this.faSortDown;
  }

  memberPersonalEmailFor(role: CommitteeMember): string {
    if (!role.memberId) {
      return null;
    }
    const member = this.committeeQueryService.committeeMembers.find(m => m.id === role.memberId);
    return member?.email || null;
  }

  resolvedForwardEmailFor(role: CommitteeMember): string {
    switch (role.forwardEmailTarget) {
      case ForwardEmailTarget.MEMBER_EMAIL:
        return this.memberPersonalEmailFor(role);
      case ForwardEmailTarget.CUSTOM:
      case ForwardEmailTarget.CATCHALL:
        return role.forwardEmailCustom || null;
      case ForwardEmailTarget.MULTIPLE:
        return role.forwardEmailRecipients?.[0] || null;
      case ForwardEmailTarget.NONE:
        return null;
      default:
        return this.memberPersonalEmailFor(role);
    }
  }

  cloudflareRoutingUrl(): string {
    if (this.cloudflareAccountId && this.cloudflareZoneId) {
      return this.cloudflareUrl.emailRoutingRules(this.cloudflareAccountId, this.cloudflareZoneId);
    }
    return null;
  }

  workerMappingLabel(scriptName: string): string {
    const rule = this.workerRuleForScript(scriptName);
    if (rule) {
      const role = this.workerRoleFromRule(rule);
      return role ? `${role.description} (${role.type})` : "Linked via routing rule";
    }
    const role = this.roleFromScriptName(scriptName);
    if (role) {
      return `${role.description} (${role.type})`;
    }
    return "Not mapped (non-standard name)";
  }

  private workerRuleForScript(scriptName: string): EmailRoutingRule | null {
    if (!scriptName) {
      return null;
    }
    return this.emailRoutingRules.find(rule =>
      rule.actions?.some(a => a.type === EmailRoutingActionType.WORKER && a.value?.includes(scriptName))
    ) || null;
  }

  private workerRoleFromRule(rule: EmailRoutingRule | null): CommitteeMember | null {
    const roleType = this.workerRoleTypeFromRule(rule);
    if (!roleType) {
      return null;
    }
    return this.committeeConfig?.roles?.find(role => role.type === roleType) || null;
  }

  private workerRoleTypeFromRule(rule: EmailRoutingRule | null): string {
    const matcher = rule?.matchers?.find(m => m.type === EmailRoutingMatcherType.LITERAL && m.field === EmailRoutingMatcherField.TO);
    if (!matcher?.value) {
      return null;
    }
    return matcher.value.split("@")[0] || null;
  }

  private roleFromScriptName(scriptName: string): CommitteeMember | null {
    return this.committeeConfig?.roles?.find(role => this.workerScriptNameForRole(role.type) === scriptName) || null;
  }

  private workerScriptNameForRole(roleType: string): string {
    if (!roleType || !this.baseDomain) {
      return "";
    }
    const sanitisedDomain = this.baseDomain.replace(/\./g, "-");
    return `email-fwd-${sanitisedDomain}-${roleType}`;
  }

  routingLinkUnavailableReason(): string {
    if (!this.platformAdminEnabled) {
      return "Cloudflare routing is not configured for this group. Contact the platform administrator.";
    }
    const missing = [];
    if (!this.cloudflareAccountId) {
      missing.push("account ID");
    }
    if (!this.cloudflareZoneId) {
      missing.push("zone ID");
    }
    if (missing.length > 0) {
      return `Missing Cloudflare ${missing.join(" and ")} in environment setup.`;
    }
    return "Cloudflare routing link is not available yet.";
  }

  workerDeleteConfirmPending: string = null;

  requestDeleteWorkerScript(scriptName: string) {
    this.workerDeleteConfirmPending = scriptName;
  }

  cancelDeleteWorkerScript() {
    this.workerDeleteConfirmPending = null;
  }

  async deleteWorkerScript(scriptName: string) {
    if (!this.platformAdminEnabled || !scriptName) {
      return;
    }
    this.workerDeleteConfirmPending = null;
    this.workerDeletePending = scriptName;
    try {
      await this.cloudflareEmailRoutingService.deleteWorker(scriptName);
      await this.cloudflareEmailRoutingService.queryWorkers();
    } catch (error) {
      this.notify.error(error);
    } finally {
      this.workerDeletePending = null;
    }
  }

  protected roleEmailFor(role: CommitteeMember): string {
    if (role.email && this.baseDomain && role.email.endsWith(`@${this.baseDomain}`)) {
      return role.email;
    }
    return `${role.type}@${this.baseDomain}`;
  }

  emailForwardStatus(role: CommitteeMember): EmailForwardStatus {
    if (role.vacant || !this.cloudflareEmailRoutingService.emailForwardingAvailable()) return EmailForwardStatus.NA;
    if (role.forwardEmailTarget === ForwardEmailTarget.CATCHALL) return EmailForwardStatus.CATCH_ALL;
    const forwardEmail = this.resolvedForwardEmailFor(role);
    if (!forwardEmail && role.forwardEmailTarget !== ForwardEmailTarget.MULTIPLE) return EmailForwardStatus.NA;
    if (role.forwardEmailTarget === ForwardEmailTarget.MULTIPLE && !role.forwardEmailRecipients?.length) return EmailForwardStatus.NA;
    const roleEmail = this.roleEmailFor(role);
    const matchingRule = this.emailRoutingRules.find(rule =>
      rule.matchers?.some(m => m.type === EmailRoutingMatcherType.LITERAL && m.field === EmailRoutingMatcherField.TO && m.value === roleEmail)
    );
    if (matchingRule) {
      const workerAction = matchingRule.actions?.find(a => a.type === EmailRoutingActionType.WORKER);
      if (workerAction) {
        return role.forwardEmailTarget === ForwardEmailTarget.MULTIPLE ? EmailForwardStatus.WORKER : EmailForwardStatus.ACTIVE;
      }
      const forwardAction = matchingRule.actions?.find(a => a.type === EmailRoutingActionType.FORWARD);
      const currentDest = forwardAction?.value?.[0];
      return currentDest === forwardEmail ? EmailForwardStatus.ACTIVE : EmailForwardStatus.OUTDATED;
    }
    if (this.catchAllRule?.enabled) return EmailForwardStatus.CATCH_ALL;
    return EmailForwardStatus.MISSING;
  }

  catchAllDestination(): string {
    const forwardAction = this.catchAllRule?.actions?.find(a => a.type === EmailRoutingActionType.FORWARD);
    return forwardAction?.value?.[0] || null;
  }

  catchAllTooltipDestination(): string {
    const forwardAddress = this.catchAllDestination();
    if (forwardAddress) {
      return forwardAddress;
    }
    if (this.catchAllResolvedAction() === CatchAllAction.WORKER) {
      return this.stringUtils.pluraliseWithCount(this.catchAllDeployedRecipientCount(), "recipient");
    }
    return this.catchAllStatusLabel();
  }

  clearForwardsConfirmPending = false;
  clearForwardsPending = false;

  async requestClearAllForwards(): Promise<void> {
    this.clearForwardsPending = true;
    try {
      this.cloudflareEmailRoutingService.invalidateCache();
      await this.cloudflareEmailRoutingService.queryRules();
      this.clearForwardsConfirmPending = true;
    } catch (error) {
      this.notify.error(error);
    } finally {
      this.clearForwardsPending = false;
    }
  }

  cancelClearAllForwards(): void {
    this.clearForwardsConfirmPending = false;
  }

  domainForwardRules(): EmailRoutingRule[] {
    return (this.emailRoutingRules || []).filter(rule => isLiteralDomainAddressRule(rule, this.baseDomain));
  }

  domainRuleSummaries(): DomainRoutingRuleSummary[] {
    return this.domainForwardRules().map(rule => {
      const address = emailRoutingRuleAddress(rule) || rule.name;
      const role = this.roleForRoutingAddress(address);
      const forwardAction = rule.actions?.find(action => action.type === EmailRoutingActionType.FORWARD);
      const workerAction = rule.actions?.find(action => action.type === EmailRoutingActionType.WORKER);
      const roleRecipients = (role?.forwardEmailRecipients || []).filter(addressValue => !!addressValue);
      const forwardDestinations = forwardAction?.value || [];
      const kind = addressRuleKind(rule);
      const actionLabel = kind === AddressRuleKind.INBOX_ROUTER
        ? "Inbox router (this site's Admin Inbox)"
        : workerAction
          ? (roleRecipients.length ? `Re-sends to ${roleRecipients.join(", ")}` : `Worker ${workerAction.value?.[0] || "script"}`)
          : (forwardDestinations.length ? `Forwards to ${forwardDestinations.join(", ")}` : "Drops the message");
      const roleLabel = role
        ? `${role.description || role.type}${role.fullName ? "" : ", no member name on the role"}`
        : null;
      return {address, actionLabel, roleLabel, kind};
    });
  }

  mailboxForwardSummaries(): DomainRoutingRuleSummary[] {
    return this.domainRuleSummaries().filter(rule => rule.kind === AddressRuleKind.MAILBOX_FORWARD);
  }

  inboxRouterSummaries(): DomainRoutingRuleSummary[] {
    return this.domainRuleSummaries().filter(rule => rule.kind === AddressRuleKind.INBOX_ROUTER);
  }

  otherAddressRuleSummaries(): DomainRoutingRuleSummary[] {
    return this.domainRuleSummaries().filter(rule =>
      rule.kind === AddressRuleKind.WORKER || rule.kind === AddressRuleKind.DROP);
  }

  clearForwardsKindLabel(): string {
    const mailbox = this.mailboxForwardSummaries().length;
    const inbox = this.inboxRouterSummaries().length;
    const other = this.otherAddressRuleSummaries().length;
    const parts: string[] = [];
    if (mailbox) {
      parts.push(this.stringUtils.pluraliseWithCount(mailbox, "mailbox forward"));
    }
    if (inbox) {
      parts.push(this.stringUtils.pluraliseWithCount(inbox, "inbox-router rule"));
    }
    if (other) {
      parts.push(this.stringUtils.pluraliseWithCount(other, "other address rule"));
    }
    if (parts.length === 0) {
      return "no per-address Cloudflare rules";
    } else if (parts.length === 1) {
      return parts[0];
    } else if (parts.length === 2) {
      return `${parts[0]} and ${parts[1]}`;
    } else {
      return `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
    }
  }

  private roleForRoutingAddress(address: string): CommitteeMember | null {
    const normalised = (address || "").toLowerCase();
    const domain = (this.baseDomain || "").toLowerCase();
    const matched = (this.committeeConfig?.roles ?? []).find(role => {
      const roleEmail = (role.email || "").toLowerCase();
      const derived = role.type && domain ? `${role.type}@${domain}` : "";
      return roleEmail === normalised || derived === normalised;
    });
    return matched || null;
  }

  async clearAllForwards(): Promise<void> {
    this.clearForwardsPending = true;
    try {
      const result = await this.cloudflareEmailRoutingService.clearAddressRules();
      (this.committeeConfig?.roles ?? []).forEach(role => {
        if (!role.vacant) {
          role.forwardEmailTarget = ForwardEmailTarget.CATCHALL;
          role.forwardEmailCustom = null;
        }
      });
      const saved = await this.save();
      this.clearForwardsConfirmPending = false;
      const cleared = result.deleted.length
        ? `Deleted ${this.stringUtils.pluraliseWithCount(result.deleted.length, "address rule")} for ${this.baseDomain}.`
        : `No per-address rules on Cloudflare for ${this.baseDomain}.`;
      if (saved) {
        this.notify.success({title: "Address rules cleared", message: cleared});
      } else {
        this.notify.warning({title: "Address rules cleared", message: `${cleared} The committee settings are not saved yet: answer the question above the save buttons.`});
      }
    } catch (error) {
      this.notify.error(error);
    } finally {
      this.clearForwardsPending = false;
    }
  }

  catchAllWorkerScriptName(): string {
    const workerAction = this.catchAllRule?.actions?.find(a => a.type === EmailRoutingActionType.WORKER);
    return workerAction?.value?.[0] || null;
  }

  isSharedZoneSubdomain(): boolean {
    return this.cloudflareOwnsZone === false;
  }

  async saveSiteCatchAll(): Promise<void> {
    this.siteCatchAllError = null;
    if (this.siteCatchAllMode === InboxCatchAllMode.FORWARD && !this.siteCatchAllForwardTo.trim()) {
      this.siteCatchAllError = "Enter a forward address for the Forward option.";
      return;
    }
    this.siteCatchAllSaving = true;
    try {
      await this.persistSiteCatchAllPolicy();
    } catch (err) {
      this.logger.error("Failed to save site catch-all policy:", err);
      this.siteCatchAllError = extractErrorMessage(err) || "Failed to save catch-all policy.";
    } finally {
      this.siteCatchAllSaving = false;
    }
  }

  private async persistSiteCatchAllPolicy(): Promise<void> {
    const config = this.systemConfigInternal;
    config.inbox = {
      ...(config.inbox || {provider: InboxReaderProvider.GMAIL_API}),
      catchAll: this.siteCatchAllMode === InboxCatchAllMode.FORWARD
        ? {mode: InboxCatchAllMode.FORWARD, forwardTo: this.siteCatchAllForwardTo.trim()}
        : {mode: this.siteCatchAllMode}
    };
    await this.systemConfigService.saveConfig(config);
    this.editingSiteCatchAll = false;
  }

  parentZoneName(): string {
    return this.cloudflareZoneName || "the parent domain";
  }

  catchAllResolvedAction(): CatchAllAction {
    if (!this.catchAllRule || !this.catchAllRule.enabled) {
      return CatchAllAction.DISABLED;
    } else if (this.catchAllRule.actions?.[0]?.type === EmailRoutingActionType.FORWARD) {
      return CatchAllAction.FORWARD;
    } else if (this.catchAllRule.actions?.[0]?.type === EmailRoutingActionType.WORKER) {
      return isInboxRouterWorkerName(this.catchAllRule.actions[0].value?.[0]) ? CatchAllAction.SHARED_ROUTER : CatchAllAction.WORKER;
    } else {
      return CatchAllAction.DROP;
    }
  }

  catchAllStatusLabel(): string {
    const resolved = this.catchAllResolvedAction();
    switch (resolved) {
      case CatchAllAction.FORWARD:
        return `Forward -> ${this.catchAllDestination() || "?"}`;
      case CatchAllAction.WORKER:
        return this.catchAllWorkerScriptName() || "Worker";
      case CatchAllAction.SHARED_ROUTER:
        return "Delivers to this site's inbox";
      case CatchAllAction.DROP:
        return "Drop";
      case CatchAllAction.DISABLED:
      default:
        return "Disabled";
    }
  }

  catchAllStatusBadgeClass(): string {
    const resolved = this.catchAllResolvedAction();
    if (resolved === CatchAllAction.FORWARD || resolved === CatchAllAction.WORKER || resolved === CatchAllAction.SHARED_ROUTER) {
      return "text-style-sunset";
    }
    if (resolved === CatchAllAction.DROP) {
      return "bg-warning";
    }
    return "bg-secondary";
  }

  inboxFilesLocally(): boolean {
    return this.systemConfigInternal?.inbox?.provider === InboxReaderProvider.CLOUDFLARE_INGRESS;
  }

  catchAllActionChoices(): { action: CatchAllAction; label: string }[] {
    const direct = this.inboxFilesLocally();
    const matching = direct
      ? [
        {action: CatchAllAction.SHARED_ROUTER, label: "Deliver unmatched mail to this site's inbox"},
        {action: CatchAllAction.DROP, label: "Refuse unmatched mail"},
        {action: CatchAllAction.DISABLED, label: "No catch-all"}
      ]
      : [
        {action: CatchAllAction.FORWARD, label: "Forward unmatched mail to one address"},
        {action: CatchAllAction.DROP, label: "Refuse unmatched mail"},
        {action: CatchAllAction.DISABLED, label: "No catch-all"}
      ];
    const current = this.catchAllDraftAction;
    const alreadyListed = matching.some(choice => choice.action === current);
    if (alreadyListed || !current) {
      return matching;
    } else {
      const mismatch = current === CatchAllAction.SHARED_ROUTER
        ? "Deliver to this site's inbox (this site reads Gmail, so change this)"
        : current === CatchAllAction.FORWARD
          ? "Forward to one address (this site keeps its own inbox, so change this)"
          : current === CatchAllAction.WORKER
            ? (this.catchAllWorkerScriptName() || "Custom worker")
            : "Current catch-all";
      return [{action: current, label: mismatch}, ...matching];
    }
  }

  catchAllActionHelp(): string {
    const action = this.catchAllDraftAction;
    if (action === CatchAllAction.FORWARD) {
      return "Every unmatched message is sent to the address you choose. This is the catch-all for a Gmail-connected inbox.";
    } else if (action === CatchAllAction.SHARED_ROUTER) {
      return "Every unmatched message is filed in the Admin Inbox. This is the catch-all for Direct to inbox.";
    } else if (action === CatchAllAction.DROP) {
      return "The sender is told the address does not exist.";
    } else if (action === CatchAllAction.DISABLED) {
      return "Cloudflare has no catch-all, so unmatched mail is left to the domain's default.";
    } else {
      return "This catch-all uses a custom worker. Pick one of the other choices to leave it.";
    }
  }

  catchAllDraftActionChanged(action: CatchAllAction): void {
    this.catchAllDraftAction = action;
    if (action === CatchAllAction.SHARED_ROUTER && this.inboxFilesLocally()) {
      this.siteCatchAllMode = InboxCatchAllMode.INBOX;
    }
  }

  async startEditCatchAll(): Promise<void> {
    this.editingCatchAll = true;
    this.catchAllError = null;
    this.catchAllVerificationMessage = null;
    this.cloudflareEmailRoutingService.queryDestinationAddresses().catch(err => this.logger.error("Cloudflare destination addresses not available:", err));
    this.catchAllDraftAction = this.catchAllResolvedAction();
    const action = this.catchAllRule?.actions?.[0];
    const isForward = action?.type === EmailRoutingActionType.FORWARD;
    if (this.catchAllDraftAction === CatchAllAction.SHARED_ROUTER) {
      this.catchAllDraftSingleDestination = this.sharedRouterFallbackFromRuleName();
      this.catchAllDraftMultipleDestinations = [""];
    } else if (this.catchAllDraftAction === CatchAllAction.WORKER) {
      this.catchAllDraftSingleDestination = "";
      this.catchAllDraftMultipleDestinations = await this.recipientsForExistingCatchAllWorker();
    } else {
      this.catchAllDraftSingleDestination = isForward ? (action?.value?.[0] || "") : "";
      this.catchAllDraftMultipleDestinations = [""];
    }
  }

  private sharedRouterFallbackFromRuleName(): string {
    return inboxRouterFallbackAddress(this.catchAllRule);
  }

  cancelEditCatchAll(): void {
    this.editingCatchAll = false;
    this.catchAllError = null;
    this.catchAllVerificationMessage = null;
    this.catchAllDraftSingleDestination = "";
    this.catchAllDraftMultipleDestinations = [];
    this.editingSiteCatchAll = false;
    this.siteCatchAllForwardTo = this.systemConfigInternal?.inbox?.catchAll?.forwardTo || "";
    this.siteCatchAllMode = this.systemConfigInternal?.inbox?.catchAll?.mode ?? InboxCatchAllMode.INBOX;
  }

  catchAllDestinationVerificationStatus(): DestinationVerificationStatus | null {
    return destinationVerificationStatusFor(this.catchAllDraftSingleDestination, this.destinationAddresses);
  }

  catchAllForwardDestinationUnverified(): boolean {
    return this.catchAllDraftAction === CatchAllAction.FORWARD
      && !!(this.catchAllDraftSingleDestination || "").trim()
      && this.catchAllDestinationVerificationStatus() !== DestinationVerificationStatus.VERIFIED;
  }

  catchAllVerifyButtonTitle(): string {
    return this.catchAllDestinationVerificationStatus() === DestinationVerificationStatus.NOT_REGISTERED
      ? "Register & Verify"
      : "Resend Verification";
  }

  async registerOrResendCatchAllDestination(): Promise<void> {
    const email = (this.catchAllDraftSingleDestination || "").trim();
    if (!email || this.catchAllVerifying) {
      return;
    }
    this.catchAllVerifying = true;
    this.catchAllError = null;
    this.catchAllVerificationMessage = null;
    try {
      if (this.catchAllDestinationVerificationStatus() === DestinationVerificationStatus.NOT_REGISTERED) {
        await this.cloudflareEmailRoutingService.createDestinationAddress(email);
      } else {
        await this.cloudflareEmailRoutingService.resendDestinationVerification(email);
      }
      await this.cloudflareEmailRoutingService.queryDestinationAddresses();
      this.catchAllVerificationMessage = `Verification email sent to ${email}. Open that inbox, click the Cloudflare link, then Save catch-all.`;
    } catch (err) {
      this.logger.error("Failed to register or resend catch-all destination verification:", err);
      this.catchAllError = extractErrorMessage(err) || "Could not send the verification email.";
    } finally {
      this.catchAllVerifying = false;
    }
  }

  private async loadConnectedGmailInboxes(): Promise<void> {
    try {
      const connections = await this.inboxService.mailboxConnections();
      this.connectedGmailInboxes = (connections || [])
        .filter(connection => connection.connectionStatus === InboxAliasConnectionStatus.CONNECTED)
        .map(connection => connection.gmailAccountEmail)
        .filter((email): email is string => !!email);
    } catch (err) {
      this.logger.error("Failed to load connected Gmail inboxes:", err);
      this.connectedGmailInboxes = [];
    }
  }

  catchAllDestinationOptions(): { token: string; label: string }[] {
    const inboxOptions = this.connectedGmailInboxes.map(email => ({token: email, label: `Gmail inbox (${email})`}));
    return [...inboxOptions, {token: this.CATCH_ALL_OTHER_DESTINATION, label: "Other address…"}];
  }

  catchAllDestinationToken(): string {
    return this.connectedGmailInboxes.includes(this.catchAllDraftSingleDestination)
      ? this.catchAllDraftSingleDestination
      : this.CATCH_ALL_OTHER_DESTINATION;
  }

  catchAllDestinationChanged(token: string): void {
    if (token === this.CATCH_ALL_OTHER_DESTINATION) {
      if (this.connectedGmailInboxes.includes(this.catchAllDraftSingleDestination)) {
        this.catchAllDraftSingleDestination = "";
      }
    } else {
      this.catchAllDraftSingleDestination = token;
    }
  }

  async saveCatchAll(): Promise<void> {
    this.catchAllError = null;
    this.catchAllSaving = true;
    try {
      const singleDestinationActions = [CatchAllAction.FORWARD, CatchAllAction.SHARED_ROUTER];
      const destinations = singleDestinationActions.includes(this.catchAllDraftAction)
        ? [this.catchAllDraftSingleDestination]
        : this.catchAllDraftMultipleDestinations;
      const cleaned = destinations.map(d => (d || "").trim()).filter(Boolean);
      if (this.catchAllDraftAction === CatchAllAction.FORWARD && cleaned.length !== 1) {
        this.catchAllError = "Enter a single destination email for the Forward action.";
        return;
      }
      if (this.catchAllDraftAction === CatchAllAction.WORKER && cleaned.length === 0) {
        this.catchAllError = "Add at least one destination email for the Multiple action.";
        return;
      }
      if (this.catchAllDraftAction === CatchAllAction.SHARED_ROUTER
        && this.siteCatchAllMode === InboxCatchAllMode.FORWARD && !this.siteCatchAllForwardTo.trim()) {
        this.catchAllError = "Enter a forward address for this site's 'Forward to an address' option.";
        return;
      }
      await this.cloudflareEmailRoutingService.updateCatchAllRule({
        action: this.catchAllDraftAction,
        destinations: cleaned
      });
      if (this.catchAllDraftAction === CatchAllAction.SHARED_ROUTER) {
        await this.persistSiteCatchAllPolicy();
      }
      this.editingCatchAll = false;
      await this.refreshDeployedCatchAllWorkerInfo();
    } catch (err) {
      this.logger.error("Failed to save catch-all rule:", err);
      this.catchAllError = extractErrorMessage(err) || "Failed to save catch-all rule.";
    } finally {
      this.catchAllSaving = false;
    }
  }

  private async recipientsForExistingCatchAllWorker(): Promise<string[]> {
    const action = this.catchAllRule?.actions?.find(a => a.type === EmailRoutingActionType.WORKER);
    const scriptName = action?.value?.[0];
    if (!scriptName) {
      return [""];
    }
    try {
      const recipients = await this.cloudflareEmailRoutingService.queryWorkerRecipients(scriptName);
      return recipients?.length ? [...recipients] : [""];
    } catch (err) {
      this.logger.error("Failed to load catch-all worker recipients for", scriptName, err);
      return [""];
    }
  }

  private async refreshDeployedCatchAllWorkerInfo(): Promise<void> {
    const scriptName = this.catchAllWorkerScriptName();
    if (!scriptName || !this.baseDomain) {
      this.catchAllDeployedRecipients = [];
      this.catchAllDeployedScriptOutOfDate = false;
      this.catchAllRouterNeedsRefresh = false;
    } else {
    try {
      const [info, health] = await Promise.all([
        this.cloudflareEmailRoutingService.queryWorkerInfo(scriptName, {
          roleEmail: `*@${this.baseDomain}`,
          roleName: "catch-all"
        }),
        this.cloudflareEmailRoutingService.queryInboxRouterHealth()
      ]);
      this.catchAllDeployedRecipients = info.recipients || [];
      this.catchAllDeployedScriptOutOfDate = info.upToDate === false;
      this.catchAllRouterNeedsRefresh = health?.needsRefresh === true;
    } catch (err) {
      this.logger.error("Failed to load catch-all worker info for", scriptName, err);
      this.catchAllDeployedRecipients = [];
      this.catchAllDeployedScriptOutOfDate = false;
      this.catchAllRouterNeedsRefresh = false;
    }
    }
  }

  catchAllDeployedRecipientCount(): number {
    return this.catchAllDeployedRecipients?.length || 0;
  }

  showCatchAllRedeploy(): boolean {
    return !!this.catchAllWorkerScriptName()
      && (this.catchAllDeployedScriptOutOfDate || this.catchAllRouterNeedsRefresh);
  }

  catchAllRedeployReason(): string {
    if (this.catchAllDeployedScriptOutOfDate) {
      return "Worker code is out of date - click to redeploy.";
    } else {
      return "The last delivery failed signature verification - click to refresh the worker signing secret.";
    }
  }

  catchAllDraftRecipientsChanged(): boolean {
    if (!this.editingCatchAll || this.catchAllDraftAction !== CatchAllAction.WORKER) {
      return false;
    }
    const draft = (this.catchAllDraftMultipleDestinations || [])
      .map(d => (d || "").trim())
      .filter(Boolean)
      .map(d => d.toLowerCase())
      .sort();
    const deployed = (this.catchAllDeployedRecipients || [])
      .map(d => (d || "").trim())
      .filter(Boolean)
      .map(d => d.toLowerCase())
      .sort();
    if (draft.length !== deployed.length) {
      return true;
    }
    return draft.some((email, index) => email !== deployed[index]);
  }

  async redeployCatchAllWorker(): Promise<void> {
    const scriptName = this.catchAllWorkerScriptName();
    if (!scriptName || this.catchAllRedeploying) {
      return;
    }
    this.catchAllRedeploying = true;
    this.catchAllError = null;
    try {
      if (this.catchAllResolvedAction() === CatchAllAction.SHARED_ROUTER) {
        await this.cloudflareEmailRoutingService.redeployRouterWorker();
      } else {
        const recipients = this.catchAllDeployedRecipients?.length
          ? this.catchAllDeployedRecipients
          : await this.cloudflareEmailRoutingService.queryWorkerRecipients(scriptName);
        await this.cloudflareEmailRoutingService.updateCatchAllRule({
          action: CatchAllAction.WORKER,
          destinations: recipients
        });
      }
      this.catchAllRule = await this.cloudflareEmailRoutingService.queryCatchAllRule();
      await this.refreshDeployedCatchAllWorkerInfo();
    } catch (err) {
      this.logger.error("Failed to redeploy catch-all worker:", err);
      this.catchAllError = extractErrorMessage(err) || "Failed to redeploy catch-all worker.";
    } finally {
      this.catchAllRedeploying = false;
    }
  }

  toggleEditRole(role: CommitteeMember) {
    this.cancelCombine();
    if (this.editingRoleOriginal === role) {
      this.cancelRoleEdit();
      return;
    }
    this.startRoleEdit(role);
  }

  editRole(role: CommitteeMember) {
    this.startRoleEdit(role);
  }

  cancelRoleEdit() {
    this.pendingDeleteRole = null;
    this.editingRoleOriginal = null;
    this.editingRoleDraft = null;
    this.updateQueryParams();
  }

  saveRoleEdit() {
    this.roleEditor?.commitMailboxAddresses();
    if (this.editingRoleDraft) {
      const takenTypes = (this.committeeConfig.roles ?? [])
        .filter(role => role !== this.editingRoleOriginal)
        .map(role => role.type);
      this.editingRoleDraft.type = uniqueCommitteeRoleType(
        preferredCommitteeRoleType(this.editingRoleDraft),
        takenTypes,
        this.editingRoleDraft.email
      );
      this.editingRoleDraft.additionalEmails = roleMailboxExtras(this.editingRoleDraft, this.baseDomain);
      if (this.editingRoleOriginal) {
        const index = this.committeeConfig.roles.indexOf(this.editingRoleOriginal);
        if (index >= 0) {
          const previousType = this.editingRoleOriginal.type;
          const replaced = [
            ...this.committeeConfig.roles.slice(0, index),
            this.editingRoleDraft,
            ...this.committeeConfig.roles.slice(index + 1)
          ];
          this.committeeConfig.roles = rolesFollowingRename(replaced, previousType, this.editingRoleDraft.type);
          this.roleTypeRenames = roleTypeRenamesWith(this.roleTypeRenames, previousType, this.editingRoleDraft.type);
        }
      } else {
        this.committeeConfig.roles = [this.editingRoleDraft, ...this.committeeConfig.roles];
      }
      this.pendingDeleteRole = null;
      this.editingRoleOriginal = null;
      this.editingRoleDraft = null;
      this.updateQueryParams();
    }
  }

  saveRoleEditAndPersist() {
    this.saveRoleEdit();
    return this.save();
  }

  editingRoleHeading(): string {
    if (!this.editingRoleDraft) {
      return "New Role";
    } else if (this.isContactUsSystemRole(this.editingRoleDraft)) {
      return `${this.editingRoleDraft.description || "Contact Us"} system role`;
    } else if (this.editingRoleDraft.fullName && this.editingRoleDraft.roleType) {
      return `${this.editingRoleDraft.fullName}'s ${roleTypeLabel(this.editingRoleDraft.roleType)} role`;
    } else if (this.editingRoleOriginal && this.editingRoleDraft.description) {
      return `${this.editingRoleDraft.description} (${roleTypeLabel(this.editingRoleDraft.roleType)})`;
    } else {
      return this.editingRoleDraft.fullName || "New Role";
    }
  }

  editingRoleIndex(): number {
    if (!this.editingRoleOriginal) {
      return -1;
    }
    return this.committeeConfig.roles.indexOf(this.editingRoleOriginal);
  }

  private openEditorForType(type: string) {
    const roleType = valueForKebab(type, (this.committeeConfig?.roles || []).map(role => role.type));
    const alreadyEditing = this.editingRoleDraft?.type === roleType || this.editingRoleOriginal?.type === roleType;
    const role = this.committeeConfig?.roles?.find(r => r.type === roleType);
    if (role && !alreadyEditing) {
      this.startRoleEdit(role);
    }
  }

  private startRoleEdit(role: CommitteeMember) {
    this.pendingDeleteRole = null;
    this.editingRoleOriginal = role;
    this.editingRoleDraft = cloneDeep(role);
    this.updateQueryParams();
  }

  updateQueryParams() {
    const queryParams = encodedQueryParams({
      [StoredValue.EDIT]: this.editingRoleDraft?.type || null,
      [StoredValue.SEARCH]: this.searchTerm || null,
      [StoredValue.SORT]: this.sortField,
      [StoredValue.SORT_ORDER]: this.sortDirection
    }, QUERY_SPECS);
    this.router.navigate([], {
      relativeTo: this.activatedRoute,
      queryParams,
      queryParamsHandling: "merge"
    });
  }

  createNewRole() {
    this.pendingDeleteRole = null;
    this.editingRoleOriginal = null;
    this.editingRoleDraft = this.committeeConfigService.emptyCommitteeMember();
    this.updateQueryParams();
  }

  isContactUsSystemRole(role: CommitteeMember): boolean {
    return role?.roleType === RoleType.SYSTEM_ROLE && roleHasBuiltInRole(role, BuiltInRole.CONTACT_US);
  }

  combinableRoles(role: CommitteeMember): CommitteeMember[] {
    return rolesCombinableWith(role, this.committeeConfig?.roles ?? []);
  }

  startCombine(role: CommitteeMember): void {
    this.pendingCombineRole = role;
    this.rolesToCombine = this.combinableRoles(role);
  }

  toggleRoleToCombine(role: CommitteeMember): void {
    this.rolesToCombine = this.combinableRoles(this.pendingCombineRole)
      .filter(candidate => candidate === role ? !this.rolesToCombine.includes(candidate) : this.rolesToCombine.includes(candidate));
  }

  cancelCombine(): void {
    this.pendingCombineRole = null;
    this.rolesToCombine = [];
  }

  combineRoles(): void {
    const kept = this.pendingCombineRole;
    const others = this.rolesToCombine;
    if (kept && others.length > 0) {
      this.roleTypeRenames = roleTypeRenamesCombining(this.roleTypeRenames, others.map(role => role.type), kept.type);
      this.ramblersRolesApplied(rolesWithCombined(this.committeeConfig.roles, kept, others, this.baseDomain || null));
    }
    this.cancelCombine();
  }

  confirmDeleteRole(role: CommitteeMember) {
    if (this.isContactUsSystemRole(role)) {
      return;
    }
    this.pendingDeleteRole = role;
  }

  cancelDeleteRole() {
    this.pendingDeleteRole = null;
  }

  editedRoleDeletable(): boolean {
    return !!this.editingRoleOriginal && !this.isContactUsSystemRole(this.editingRoleOriginal);
  }

  deleteRoleConsequences(): string[] {
    return roleDeletionConsequences(this.pendingDeleteRole, this.committeeConfig?.roles, this.baseDomain);
  }

  async executeDeleteRole(): Promise<void> {
    const role = this.pendingDeleteRole;
    if (role && !this.isContactUsSystemRole(role)) {
      const deletingFromEditor = !!this.editingRoleDraft && this.editingRoleOriginal === role;
      this.committeeConfig.roles = this.committeeConfig.roles.filter(existing => existing !== role);
      this.cancelRoleEdit();
      if (deletingFromEditor) {
        await this.save();
      }
    }
  }

  hasUnsavedRole(): boolean {
    const emptyRole = this.committeeConfigService.emptyCommitteeMember();
    const draftEmpty = this.editingRoleDraft ? isEqual(emptyRole, this.editingRoleDraft) : false;
    const existingEmpty = this.committeeConfig?.roles?.some(role => isEqual(emptyRole, role));
    return draftEmpty || existingEmpty;
  }

  saveAndExit() {
    return this.save()
      .then(saved => {
        if (saved) {
          this.urlService.navigateTo(["admin"]);
        } else {
          this.exitAfterConfirmedSave = true;
        }
      });
  }

  tabActive(tab: string): boolean {
    return this.selectedTab === tab;
  }

  selectTab(tab: string): void {
    this.roleEditor?.commitMailboxAddresses();
    this.selectedTab = tab;
    void this.router.navigate([], {relativeTo: this.activatedRoute, queryParams: encodedQueryParams({[StoredValue.TAB]: tab}, QUERY_SPECS), queryParamsHandling: "merge"});
  }

  async save(confirmedHiding = false): Promise<boolean> {
    this.saveRoleEdit();
    const roles = uniqueCommitteeRoleTypes(this.committeeConfig.roles).map(role => ({
      ...role,
      additionalEmails: roleMailboxExtras(role, this.baseDomain)
    }));
    const hidden = confirmedHiding ? [] : await this.mailboxesHiddenBySaving(roles);
    if (hidden.length > 0) {
      this.pendingHiddenMailboxes = hidden;
      return false;
    } else {
      this.pendingHiddenMailboxes = [];
      this.committeeConfig.roles = roles;
      this.committeeConfig.fileTypes = [...this.committeeConfig.fileTypes].sort(sortBy("description"));
      this.logger.info("saving config", this.committeeConfig);
      this.notify.setBusy();
      try {
        await this.committeeConfigService.saveConfig(this.committeeConfig);
        this.savedCommitteeConfig = cloneDeep(this.committeeConfig);
        await this.moveRenamedRoleConversations();
        this.notify.success({title: "Committee settings", message: "Settings saved"});
        void this.refreshHiddenConversationCount();
        return true;
      } catch (error) {
        this.notify.error(error);
        return Promise.reject(error);
      } finally {
        this.notify.clearBusy();
      }
    }
  }

  private async mailboxesHiddenBySaving(roles: CommitteeMember[]): Promise<HiddenCommitteeMailbox[]> {
    try {
      const conversationsByRoleType = await this.inboxService.threadCountsByRole();
      return mailboxesHiddenBy(this.savedCommitteeConfig?.roles ?? [], roles, conversationsByRoleType, this.roleTypeRenames);
    } catch (error) {
      this.logger.info("inbox conversation count check skipped:", error);
      return [];
    }
  }

  private async moveRenamedRoleConversations(): Promise<void> {
    const renames = roleTypeMoves(this.roleTypeRenames, this.committeeConfig.roles);
    this.roleTypeRenames = {};
    if (renames.length > 0) {
      try {
        await this.inboxService.renameRoleTypes(renames);
      } catch (error) {
        this.logger.error("moving renamed role conversations failed:", error);
        this.notify.warning({
          title: "Conversations not moved",
          message: `The conversations for ${renames.map(rename => `${rename.fromRoleType} to ${rename.toRoleType}`).join(", ")} could not be moved to the renamed roles. Open the Email inbox to remap them.`
        });
      }
    }
  }

  async saveHidingMailboxes(): Promise<void> {
    const exitAfterSave = this.exitAfterConfirmedSave;
    this.exitAfterConfirmedSave = false;
    const saved = await this.save(true);
    if (saved && exitAfterSave) {
      this.urlService.navigateTo(["admin"]);
    }
  }

  cancelHidingMailboxes(): void {
    this.pendingHiddenMailboxes = [];
    this.exitAfterConfirmedSave = false;
  }

  hiddenMailboxReasonText(mailbox: HiddenCommitteeMailbox): string {
    if (mailbox.reason === HiddenMailboxReason.DELETED) {
      return "the role is being deleted or renamed";
    } else if (mailbox.reason === HiddenMailboxReason.VACANT) {
      return "the role is being marked vacant";
    } else {
      return "the role will have no email address";
    }
  }

  private async refreshHiddenConversationCount(): Promise<void> {
    try {
      const response = await this.inboxService.orphanedThreads();
      this.hiddenConversationCount = response.totalCount;
    } catch (error) {
      this.logger.info("orphaned inbox-thread check skipped:", error);
    }
  }

  cancel() {
    this.undoChanges();
    this.urlService.navigateTo(["admin"]);
  }

  notReady() {
    return !this.committeeConfig;
  }

  deleteFileType(fileType: CommitteeFileType) {
    this.committeeConfig.fileTypes = this.committeeConfig.fileTypes.filter(item => item !== fileType);
  }

  fileTypeSortChanged(state: SortableTableSortState): void {
    this.router.navigate([], {relativeTo: this.activatedRoute, queryParamsHandling: "merge", queryParams: encodedQueryParams({
      [StoredValue.COMMITTEE_FILE_TYPE_SORT]: state.key,
      [StoredValue.COMMITTEE_FILE_TYPE_SORT_ORDER]: sortDirectionParam(state.direction)
    }, QUERY_SPECS), replaceUrl: true});
  }

  hasIncompleteFileType(): boolean {
    return (this.committeeConfig?.fileTypes || []).some(fileType => !committeeFileTypeComplete(fileType));
  }

  addFileType(): void {
    if (!this.hasIncompleteFileType()) {
      this.committeeConfig.fileTypes = [...this.committeeConfig.fileTypes, {description: "", accessLevel: AccessLevel.COMMITTEE, meetingRole: null, meetingCategory: null}];
    }
  }

  undoChanges() {
    this.editingRoleOriginal = null;
    this.editingRoleDraft = null;
    this.pendingDeleteRole = null;
    this.pendingHiddenMailboxes = [];
    this.roleTypeRenames = {};
    this.ramblersSuggestionsHidden = true;
    this.discardUnsavedChanges = true;
    this.committeeConfigService.refreshConfig();
  }
}
