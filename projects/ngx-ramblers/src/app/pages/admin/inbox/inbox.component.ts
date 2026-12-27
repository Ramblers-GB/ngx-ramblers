import { ButtonDropdownItem, ButtonDropdownItemType, ButtonDropdownPlacement } from "../../../models/button-dropdown.model";
import { compareInboxFolderNames, inboxFolderAncestorIds, inboxFolderDescendantIds, inboxFolderPath, inboxFolderTreeRows } from "../../../functions/inbox-folder-tree";
import { ButtonDropdownComponent } from "../../../modules/common/button-dropdown/button-dropdown";
import {EmailCompositionListComponent} from "../../../modules/common/email-compositions/email-composition-list.component";
import {InboxMessageComponent} from "./inbox-message.component";
import {InboxLayoutService} from "../../../services/inbox/inbox-layout.service";
import {InboxMessageRenderingService} from "../../../services/inbox/inbox-message-rendering.service";
import {InboxConversationsService} from "../../../services/inbox/inbox-conversations.service";
import { AfterViewInit, Component, ElementRef, HostBinding, HostListener, inject, NgZone, OnDestroy, OnInit, ViewChild } from "@angular/core";
import { NgxLoggerLevel } from "ngx-logger";
import { Subscription } from "rxjs";
import { CommonModule, DatePipe } from "@angular/common";
import { FormsModule } from "@angular/forms";
import { FontAwesomeModule } from "@fortawesome/angular-fontawesome";
import { faArrowDownWideShort, faArrowLeft, faArrowUpWideShort, faBan, faBars, faBell, faBellSlash, faChevronDown, faChevronLeft, faChevronRight, faCircleCheck, faCircleExclamation, faCompress, faEnvelope, faEnvelopeOpen, faExpand, faFileImport, faFilter, faFolder, faGripLines, faIdBadge, faInbox, faLayerGroup, faListCheck, faPaperPlane, faPenToSquare, faFileLines, faPlus, faReply, faReplyAll, faRotateRight, faSearch, faShare, faSliders, faSpinner, faTableColumns, faTableList, faTrash, faTriangleExclamation, faUndo, faUpDownLeftRight, faUser, faXmark } from "@fortawesome/free-solid-svg-icons";
import { AdminSettingsPath, AdminPath } from "../../../models/admin-route-paths.model";
import { ActivatedRoute, Router, RouterLink } from "@angular/router";
import { isArray, isString, isUndefined, sumBy, uniq, uniqBy, values } from "es-toolkit/compat";
import { SectionToggle } from "../../../shared/components/section-toggle";
import { SectionToggleTab } from "../../../models/section-toggle.model";
import { Logger, LoggerFactory } from "../../../services/logger-factory.service";
import { InboxService } from "../../../services/inbox/inbox.service";
import { ViewAsService } from "../../../services/member/view-as.service";
import { InboxReplyHandoffService } from "../../../services/inbox/inbox-reply-handoff.service";
import { addressLabel, aliasMailboxAddresses, aliasMailboxLabel, collapseInboxSends, formatInboxAddress, inboxDisplayedAddressLine, inboxFolderMovedToTrash, inboxFolderViewParamKey, inboxUserFolderKeyFromView, inboxJunkReasonLabels, inboxJunkSweepSenderSummary, inboxMessageIdsEqual, inboxMessageMatchingId, inboxMessageRecipientLine, inboxAddressSearchTerm, inboxEmailSearch, inboxFindablePeople, inboxPersonName, inboxPersonSearch, inboxMessageCcAddresses, inboxMessageToAddresses, inboxSendWasSeparateCopies, inboxThreadHeaderFrom, inboxThreadHeaderTo, inboxThreadId, inboxThreadLocationLabel, inboxThreadRoleLine, inboxThreadRowFrom, inboxThreadRowPreview, inboxThreadRowTo, inboxThreadUrlSlug, inboxUserFolderIdFromView, inboxUserFolderView, isInboxUserFolderView, newestInboxMessage, replyAllRecipients, validatedInboxColumnShare } from "../../../functions/inbox-thread";
import { InboxPushSubscriptionService } from "../../../services/inbox/inbox-push-subscription.service";
import { InboxNotificationService } from "../../../services/inbox/inbox-notification.service";
import { WebSocketClientService } from "../../../services/websockets/websocket-client.service";
import { MessageType } from "../../../models/websocket.model";
import {
  InboxAddress,
  InboxAttachment,
  InboxMessage,
  InboxMessageDirection,
  InboxNewMessageEvent,
  InboxPendingDelete,
  InboxAliasConfigView,
  InboxReplyComposeResponse,
  InboxThread,
  InboxThreadMessagesResponse,
  InboxSelectionAction,
  InboxThreadRoleChangeTarget,
  InboxJunkSweepPreview,
  InboxJunkSweepResult,
  InboxSenderRuleTarget,
  INBOX_SELECTION_FOLDER_PREFIX,
  InboxAddressSearchField,
  InboxAddressSearchScope,
  InboxSenderContextMenu,
  InboxSenderRuleScope,
  InboxThreadFolder,
  InboxViewScope,
  INBOX_USER_FOLDER_VIEW_PREFIX,
  InboxKeyboardRegion,
  InboxMailboxLabelMode,
  InboxGroupingMode,
  InboxReadFilter,
  InboxReaderProvider,
  InboxColumnResizeEdge,
  hiddenInboxFolders,
  InboxFolderAction,
  InboxFolderDeleteContents,
  InboxFolderFailure,
  InboxThreadMove,
  InboxUserFolderQuery,
  InboxFolderTreeRow,
  InboxUserFolderView,
  isInboxGeneralRoleType
} from "../../../models/inbox.model";
import { BrandingMode, MailSettingsTab } from "../../../models/mail.model";
import { EmailComposerStepKey, EmailCompositionStatus, EmailCompositionSummary } from "../../../models/email-composer.model";
import { EmailCompositionsService } from "../../../services/email-composer/email-compositions.service";
import { MemberLoginService } from "../../../services/member/member-login.service";
import { StoredValue } from "../../../models/ui-actions.model";
import { UiActionsService } from "../../../services/ui-actions.service";
import { encodedQueryParams, QUERY_BOOLEAN, QUERY_ID, QUERY_KEBAB, QUERY_TEXT, queryEnum, QueryParamSpecs, queryValueFrom } from "../../../functions/query-params";
import { kebabValue } from "../../../functions/query-value-codec";
import { DeviceSize } from "../../../models/page.model";
import { UrlService } from "../../../services/url.service";
import { AlertTarget } from "../../../models/alert-target.model";
import { AlertInstance, NotifierService } from "../../../services/notifier.service";
import { StringUtilsService } from "../../../services/string-utils.service";
import { SystemConfigService } from "../../../services/system/system-config.service";
import { PageComponent } from "../../../page/page.component";
import { TooltipDirective } from "ngx-bootstrap/tooltip";
import { InboxOrphanedThreadsComponent } from "./inbox-orphaned-threads.component";
import { InboxThreadRoleChangeComponent } from "./inbox-thread-role-change.component";
import { CommitteeUnassignedRolesComponent } from "../system-settings/committee/committee-unassigned-roles";
import { ResizerComponent, ResizerOrientation, ResizerVariant } from "../../../modules/common/resizer/resizer";
import { MaximisablePanelComponent } from "../../../modules/common/maximisable-panel/maximisable-panel";
import { UIDateFormat } from "../../../models/date-format.model";
import { CommitteeConfigService } from "../../../services/committee/commitee-config.service";
import { CommitteeReferenceData } from "../../../services/committee/committee-reference-data";
import { ThumbnailHeadingFrameComponent } from "../../../modules/common/thumbnail-heading-frame/thumbnail-heading-frame";
import { SearchInputComponent } from "../../../modules/common/search-input/search-input";
import { emailDomain, extractErrorMessage } from "../../../functions/strings";
import { DELAYED_TOOLTIP_PROVIDERS } from "../../../modules/common/tooltip-config";

const MAILBOX_VIEW_FOLDER_QUERY_PREFIX = "folder-";
const FOLDER_TOP_LEVEL = "top-level";

const QUERY_SPECS: QueryParamSpecs = {
  [StoredValue.DRAFT_ID]: QUERY_ID,
  [StoredValue.FORWARD]: QUERY_BOOLEAN,
  [StoredValue.INBOX_FILTER]: queryEnum(InboxReadFilter),
  [StoredValue.JUNK_SWEEP]: QUERY_ID,
  [StoredValue.MAILBOX_VIEW]: QUERY_KEBAB,
  [StoredValue.MAXIMISE]: QUERY_BOOLEAN,
  [StoredValue.MESSAGE]: QUERY_ID,
  [StoredValue.REPLY_ALL]: QUERY_BOOLEAN,
  [StoredValue.SEARCH]: QUERY_TEXT,
  [StoredValue.THREAD]: QUERY_ID
};

const EMAIL_COMPOSER_LINK_QUERY_SPECS: QueryParamSpecs = {
  ...QUERY_SPECS,
  [StoredValue.BRANDING]: queryEnum(BrandingMode),
  [StoredValue.TAB]: queryEnum(EmailComposerStepKey)
};

const MAIL_SETTINGS_LINK_QUERY_SPECS: QueryParamSpecs = {
  [StoredValue.TAB]: queryEnum(MailSettingsTab)
};

@Component({
  selector: "app-inbox",
  providers: [InboxLayoutService, InboxMessageRenderingService, InboxConversationsService, ...DELAYED_TOOLTIP_PROVIDERS],
  imports: [EmailCompositionListComponent, InboxMessageComponent, CommonModule, FormsModule, FontAwesomeModule, PageComponent, DatePipe, TooltipDirective, ButtonDropdownComponent, ResizerComponent, RouterLink, MaximisablePanelComponent, InboxOrphanedThreadsComponent, InboxThreadRoleChangeComponent, CommitteeUnassignedRolesComponent, SectionToggle, ThumbnailHeadingFrameComponent, SearchInputComponent],
  styleUrls: ["./inbox.component.sass"],
  template: `
    <app-page pageTitle="Mail" [showTitle]="false" [showBreadcrumb]="!layout.mobile">
      <app-maximisable-panel #panel="maximisablePanel" class="inbox-scroll-contained"
                             [showHeader]="!readingOnMobile"
                             [showToggleButton]="false">
      <div panelControls class="d-flex gap-2 align-items-center flex-grow-1 inbox-toolbar">
          @if (!readingOnMobile) {
            <div class="d-flex align-items-center gap-2 flex-shrink-0 inbox-toolbar-brand">
              @if (layout.mobile) {
                <button class="inbox-nav-toggle flex-shrink-0" type="button" aria-label="Show folders" (click)="layout.mobileNavOpen = true">
                  <fa-icon [icon]="faBars"/>
                </button>
              }
              <fa-icon [icon]="faInbox" class="ramblers" size="lg"></fa-icon>
              @if (!layout.mobile) {
                <span class="inbox-toolbar-title">Mail</span>
              }
              @if (!layout.mobile) {
                <button class="inbox-nav-toggle flex-shrink-0" type="button" (click)="layout.toggleNavCollapsed()"
                        [class.active]="!layout.navCollapsed" [attr.aria-pressed]="!layout.navCollapsed"
                        [tooltip]="layout.navCollapsed ? 'Show folders' : 'Hide folders'">
                  <fa-icon [icon]="layout.navCollapsed ? faBars : faTableColumns"/>
                </button>
              }
            </div>
          }
          @if (aliases.length > 0 && !readingOnMobile) {
            <label class="visually-hidden" for="inbox-role">Inbox view</label>
            <select id="inbox-role" class="form-select inbox-role-select"
                    aria-label="Mailbox or folder"
                    [ngModel]="selectedMailboxView"
                    (ngModelChange)="selectMailboxView($event)">
              @if (aliases.length > 1) {
                <option [ngValue]="InboxViewScope.ALL_ACCESSIBLE">Show all inbox messages</option>
                <option [ngValue]="InboxViewScope.ASSIGNED_ROLES">Show my inbox messages</option>
              }
              @for (alias of aliases; track alias.id || alias.roleEmail) {
                <option [ngValue]="alias.roleType">{{ aliasDisplayLabel(alias) }}</option>
              }
              <option [ngValue]="InboxThreadFolder.SENT">Sent</option>
              <option [ngValue]="InboxThreadFolder.DRAFTS">Drafts</option>
              @if (canReadJunk) {
                <option [ngValue]="InboxThreadFolder.JUNK">Junk mail</option>
              }
              <option [ngValue]="InboxThreadFolder.DELETED">Deleted</option>
              @if (userFolders.length > 0) {
                <optgroup label="Folders">
                  <option [ngValue]="InboxViewScope.FOLDERS">All folders</option>
                  @for (folder of mailboxMenuFolders; track folder.id) {
                    <option [ngValue]="inboxUserFolderView(folder)">{{ userFolderPathLabel(folder) }}</option>
                  }
                </optgroup>
              }
            </select>
          }
          <div class="ms-auto inbox-toolbar-actions" [class.row]="layout.mobile" [class.g-2]="layout.mobile" [class.mx-0]="layout.mobile"
               [class.d-flex]="!layout.mobile" [class.align-items-center]="!layout.mobile" [class.gap-2]="!layout.mobile">
          @if (!readingOnMobile) {
            @if (layout.mobile) {
              <div class="col-6">
                <button class="btn btn-quiet w-100 d-flex align-items-center justify-content-center gap-1 text-nowrap" type="button" (click)="openComposer()" tooltip="Start a new email in the Email Composer">
                  <fa-icon [icon]="faPenToSquare"/>Compose
                </button>
              </div>
              <div class="col-6">
                <button class="btn btn-quiet w-100 d-flex align-items-center justify-content-center gap-1 text-nowrap" type="button" (click)="layout.mobileFiltersOpen = !layout.mobileFiltersOpen">
                  <fa-icon [icon]="faSliders"/>Filter and sort
                </button>
              </div>
              @if (layout.mobileFiltersOpen) {
                <div class="col-6">
                  <button type="button" class="btn btn-quiet w-100 inbox-filter-toggle" [class.active]="readFilter === InboxReadFilter.UNREAD" (click)="toggleUnreadFilter()">
                    <fa-icon [icon]="faFilter" class="me-1"/>{{readFilter === InboxReadFilter.UNREAD ? threadListUnreadCount + ' unread' : 'All'}}
                  </button>
                </div>
                <div class="col-6">
                  <button type="button" class="btn btn-quiet w-100" (click)="toggleMessageSort()">
                    <fa-icon [icon]="messageSortDescending ? faArrowDownWideShort : faArrowUpWideShort" class="me-1"/>{{messageSortDescending ? 'Newest' : 'Oldest'}}
                  </button>
                </div>
                <div class="col-6">
                  <button type="button" class="btn btn-quiet w-100" (click)="layout.toggleDensity()">
                    <fa-icon [icon]="layout.compactList ? faTableList : faGripLines" class="me-1"/>{{ layout.compactList ? 'Roomy' : 'Compact' }}
                  </button>
                </div>
                <div class="col-6">
                  <button type="button" class="btn btn-quiet w-100" (click)="syncAndRefresh()" [disabled]="busy">
                    <fa-icon [icon]="faRotateRight" class="me-1"/>Refresh
                  </button>
                </div>
                @if ((pushStatus$ | async); as pushStatus) {
                  @if (pushStatus.supported && pushStatus.subscribed) {
                    <div class="col-12">
                      <button type="button" class="btn btn-quiet w-100" (click)="disableBrowserNotifications()" [disabled]="busy">
                        <fa-icon [icon]="faBellSlash" class="me-1"/>Disable notifications
                      </button>
                    </div>
                  } @else if (pushStatus.supported && pushStatus.permission !== 'denied') {
                    <div class="col-12">
                      <button type="button" class="btn btn-quiet w-100" (click)="enableBrowserNotifications()" [disabled]="busy">
                        <fa-icon [icon]="faBell" class="me-1"/>Enable notifications
                      </button>
                    </div>
                  }
                }
              }
            } @else {
              <button class="btn btn-quiet d-flex align-items-center justify-content-center gap-1 text-nowrap flex-shrink-0" type="button" (click)="openComposer()" tooltip="Start a new email in the Email Composer">
                <fa-icon [icon]="faPenToSquare"/>Compose
              </button>
            }
          }
          @if (threadListTotalCount > 0 && !layout.mobile) {
            <button type="button" class="btn btn-quiet inbox-filter-toggle d-flex align-items-center justify-content-center gap-1 text-nowrap flex-shrink-0" [class.active]="readFilter === InboxReadFilter.UNREAD"
                    (click)="toggleUnreadFilter()"
                    [tooltip]="readFilter === InboxReadFilter.UNREAD ? 'Showing unread only — click to show all' : 'Show unread only'">
              <fa-icon [icon]="faFilter"/>{{ readFilter === InboxReadFilter.UNREAD ? threadListUnreadCount + ' unread' : 'All' }}
            </button>
          }
          @if (threads.length > 0 && !layout.mobile) {
            <button class="btn btn-quiet d-flex align-items-center justify-content-center gap-1 text-nowrap flex-shrink-0" type="button" (click)="toggleMessageSort()"
                    [tooltip]="messageSortDescending ? 'Showing newest first — click for oldest first' : 'Showing oldest first — click for newest first'">
              <fa-icon [icon]="messageSortDescending ? faArrowDownWideShort : faArrowUpWideShort"/>{{ messageSortDescending ? 'Newest' : 'Oldest' }}
            </button>
          }
          @if (!layout.mobile) {
            <button class="btn btn-quiet d-flex align-items-center justify-content-center gap-1 text-nowrap flex-shrink-0" type="button" (click)="layout.toggleLayout()" [tooltip]="layout.stackedLayout ? 'Switch to side-by-side view' : 'Switch to stacked view'">
              <fa-icon [icon]="layout.stackedLayout ? faTableColumns : faTableList"/>
              {{ layout.stackedLayout ? 'Split' : 'Stacked' }}
            </button>
            <button class="btn btn-quiet d-flex align-items-center justify-content-center gap-1 text-nowrap flex-shrink-0" type="button" (click)="layout.toggleDensity()" [tooltip]="layout.compactList ? 'Switch to comfortable rows with subject and preview lines' : 'Switch to compact single-line rows'">
              <fa-icon [icon]="layout.compactList ? faTableList : faGripLines"/>
              {{ layout.compactList ? 'Roomy' : 'Compact' }}
            </button>
          }
          @if ((pushStatus$ | async); as pushStatus) {
            @if (pushStatus.supported && !layout.mobile) {
              @if (pushStatus.subscribed) {
                <button class="btn btn-quiet d-flex align-items-center justify-content-center gap-1 text-nowrap flex-shrink-0" type="button" (click)="disableBrowserNotifications()" [disabled]="busy" tooltip="Stop showing browser notifications for new inbox messages">
                  <fa-icon [icon]="faBellSlash"/>Alerts
                </button>
              } @else if (pushStatus.permission !== 'denied') {
                <button class="btn btn-quiet d-flex align-items-center justify-content-center gap-1 text-nowrap flex-shrink-0" type="button" (click)="enableBrowserNotifications()" [disabled]="busy" tooltip="Get a desktop or phone notification when new inbox mail arrives">
                  <fa-icon [icon]="faBell"/>Alerts
                </button>
              }
            }
          }
          @if (!layout.mobile) {
            <button class="btn btn-quiet d-flex align-items-center justify-content-center gap-1 text-nowrap flex-shrink-0" type="button" (click)="syncAndRefresh()" [disabled]="busy" tooltip="Reload conversations and the open message, and fetch any new mail from connected mailboxes">
              <fa-icon [icon]="faRotateRight"/>Refresh
            </button>
          }
          @if (!layout.mobile) {
            <button class="btn btn-quiet d-flex align-items-center justify-content-center gap-1 text-nowrap flex-shrink-0" type="button" (click)="panel.toggle()" [tooltip]="panel.maximised ? panel.restoreTooltip : panel.maximiseTooltip">
              <fa-icon [icon]="panel.maximised ? faCompress : faExpand"/>{{ panel.maximised ? 'Restore' : 'Maximise' }}
            </button>
          }
          </div>
      </div>
      <app-committee-unassigned-roles (reassigned)="refresh()"/>
      @if (!loadedOnce) {
        <div class="alert alert-warning inbox-alert d-flex align-items-center">
          <fa-icon [icon]="faRotateRight" [animation]="'spin'"/>
          <strong class="ms-2">Loading your inbox&hellip;</strong>
        </div>
      } @else if (aliases.length === 0) {
        <div class="alert alert-warning inbox-alert">
          <fa-icon [icon]="faTriangleExclamation"/>
          @if (configuredAliasCount > 0) {
            <strong class="ms-2">No mailboxes shared with you -</strong>
            <span class="ms-1">This site has {{ configuredAliasCount === 1 ? "a mailbox" : configuredAliasCount + " mailboxes" }} set up, but none is visible to you. You need to hold a committee role that receives mail, or have a mailbox shared with you under <a [routerLink]="['/' + committeeSettingsPath]">Committee Settings</a>. A role still pointing at a member who has since been deleted counts as unassigned.</span>
          } @else if (internalInbox) {
            <strong class="ms-2">No committee roles with addresses -</strong>
            <span class="ms-1">This site delivers mail straight to the inbox. Add committee roles with email addresses in <a [routerLink]="['/' + committeeSettingsPath]">Committee Settings</a> and they'll appear here automatically.</span>
          } @else {
            <strong class="ms-2">No role mailboxes connected -</strong>
            <span class="ms-1">An administrator can connect a mailbox in <a [routerLink]="['/' + mailSettingsPath]" [queryParams]="mailSettingsInboxQueryParams">Mail Settings &rarr; Inbox</a>, then point each committee role's Inbound Forwarding at it. Roles forwarding to a connected mailbox appear here automatically.</span>
          }
        </div>
      }
      <app-inbox-orphaned-threads (remapped)="refresh()"/>
      @if (roleChangeTarget) {
        <app-inbox-thread-role-change [target]="roleChangeTarget" (changed)="onThreadRoleChanged()" (closed)="roleChangeTarget = null"/>
      } @else if (lastMove; as move) {
        <div class="alert alert-success py-2 inbox-alert d-flex flex-wrap align-items-center gap-2" role="status">
          <fa-icon [icon]="faCircleCheck"/>
          <div class="flex-grow-1">
            <strong class="d-block">{{ move.title }}</strong>
            Now in {{ move.destination }}
          </div>
          @if (move.folder; as folder) {
            <button type="button" class="btn btn-sm btn-quiet d-inline-flex align-items-center gap-2" [disabled]="busy" (click)="openUserFolder(folder)">
              <fa-icon [icon]="faFolder"/>Open folder
            </button>
          }
          @if (move.previous.length > 0) {
            <button type="button" class="btn btn-sm btn-primary d-inline-flex align-items-center gap-2" [disabled]="busy" (click)="undoLastMove()">
              <fa-icon [icon]="faUndo"/>Undo
            </button>
          }
          <button type="button" class="btn btn-sm btn-quiet d-inline-flex align-items-center gap-2" (click)="showLastMove(null)">
            <fa-icon [icon]="faXmark"/>Close
          </button>
        </div>
      } @else if (loadedOnce && selectedMailboxNotConnected) {
        <div class="alert alert-warning py-2 inbox-alert d-flex align-items-start">
          <fa-icon [icon]="faTriangleExclamation" class="me-2 mt-1"/>
          <div>
            <strong class="d-block">This mailbox is not connected yet</strong>
            New mail won't appear here until it is connected.
          </div>
        </div>
      }
      <div #inboxShell class="inbox-shell">
        @if (!layout.mobile && !layout.navCollapsed && aliases.length > 0) {
          <app-thumbnail-heading-frame class="inbox-pane inbox-nav" heading="Folders" [fill]="true" [compact]="true" [style.flex]="'0 0 ' + layout.navSize + 'px'">
            <div class="inbox-nav-body">
            <ng-container [ngTemplateOutlet]="folderNavContent"/>
            </div>
          </app-thumbnail-heading-frame>
          <app-resizer [variant]="ResizerVariant.BAR"
                       [orientation]="ResizerOrientation.HORIZONTAL"
                       [size]="layout.navSize"
                       [minSize]="layout.minNavSize"
                       [maxSize]="layout.maxNavSize"
                       (sizeChange)="layout.onNavSizeChange($event)"
                       (resizeEnd)="layout.persistNavSize()"/>
        }
        @if (layout.mobile && layout.mobileNavOpen) {
          <div class="inbox-drawer-backdrop" (click)="layout.mobileNavOpen = false"></div>
          <div class="inbox-drawer" role="dialog" aria-label="Mail folders">
            <div class="inbox-drawer-header">
              <span class="inbox-toolbar-title">Mail</span>
              <button class="inbox-nav-toggle" type="button" aria-label="Close folders" (click)="layout.mobileNavOpen = false">
                <fa-icon [icon]="faXmark"/>
              </button>
            </div>
            <ng-container [ngTemplateOutlet]="folderNavContent"/>
          </div>
        }
        <ng-template #folderNavContent>
            <div class="inbox-nav-mode">
              <app-section-toggle small
                [tabs]="mailboxLabelTabs"
                [selectedTab]="mailboxLabelMode"
                [queryParamKey]="StoredValue.MAILBOX_LABELS"
                (selectedTabChange)="onMailboxLabelModeChange($event)"/>
            </div>
            <div class="inbox-nav-tree">
              <div class="inbox-nav-group">
                <div class="inbox-nav-row">
                  <button class="inbox-nav-twisty" type="button" (click)="inboxNodeExpanded = !inboxNodeExpanded"
                          [attr.aria-expanded]="inboxNodeExpanded" aria-label="Expand inboxes">
                    <fa-icon [icon]="inboxNodeExpanded ? faChevronDown : faChevronRight"/>
                  </button>
                  <button class="inbox-nav-node" type="button" [class.active]="inboxNodeActive"
                          [class.inbox-nav-drop-target]="dropTargetView === InboxViewScope.ALL_ACCESSIBLE"
                          data-drop-folder="inbox"
                          [attr.data-mailbox-view]="InboxViewScope.ALL_ACCESSIBLE"
                          (click)="selectMailboxView(InboxViewScope.ALL_ACCESSIBLE)"
                          (dragover)="onFolderDragOver($event, InboxViewScope.ALL_ACCESSIBLE)"
                          (dragleave)="onFolderDragLeave($event, InboxViewScope.ALL_ACCESSIBLE)"
                          (drop)="onFolderDrop($event, null)">
                    <fa-icon [icon]="faInbox" class="me-2"/><span class="inbox-nav-label">Inboxes</span>
                    @if (unreadTotal > 0) {
                      <span class="inbox-nav-count">{{ unreadTotal }}</span>
                    }
                  </button>
                </div>
                @if (inboxNodeExpanded) {
                  @if (aliases.length > 1) {
                    <button class="inbox-nav-node inbox-nav-child" type="button"
                            [class.active]="selectedMailboxView === InboxViewScope.ASSIGNED_ROLES"
                            [attr.data-mailbox-view]="InboxViewScope.ASSIGNED_ROLES"
                            (click)="selectMailboxView(InboxViewScope.ASSIGNED_ROLES)">
                      <fa-icon [icon]="faUser" class="inbox-nav-node-icon"/>
                      <span class="inbox-nav-label">My mailboxes</span>
                    </button>
                  }
                  @for (alias of aliases; track alias.id || alias.roleEmail) {
                    <button class="inbox-nav-node inbox-nav-child" type="button"
                            [class.active]="selectedMailboxView === alias.roleType"
                            [attr.data-mailbox-view]="alias.roleType"
                            [tooltip]="aliasLabel(alias)"
                            [placement]="inboxNavTooltipPlacement" container="body" [adaptivePosition]="false"
                            (click)="selectMailboxView(alias.roleType)">
                      <fa-icon [icon]="faEnvelope" class="inbox-nav-node-icon"/>
                      <span class="inbox-nav-label">{{ aliasDisplayLabel(alias) }}</span>
                      @if (unreadForRole(alias.roleType) > 0) {
                        <span class="inbox-nav-count">{{ unreadForRole(alias.roleType) }}</span>
                      }
                    </button>
                  }
                }
              </div>
              <div class="inbox-nav-group">
                <div class="inbox-nav-row">
                  <button class="inbox-nav-twisty" type="button" (click)="foldersNodeExpanded = !foldersNodeExpanded"
                          [attr.aria-expanded]="foldersNodeExpanded" aria-label="Expand folders">
                    <fa-icon [icon]="foldersNodeExpanded ? faChevronDown : faChevronRight"/>
                  </button>
                  <button class="inbox-nav-node" type="button"
                          [class.active]="foldersNodeActive"
                          [attr.data-mailbox-view]="InboxViewScope.FOLDERS"
                          (click)="selectAllFoldersView()"
                          (dragover)="onFoldersParentDragOver($event)">
                    <fa-icon [icon]="faFolder" class="me-2"/><span class="inbox-nav-label">Folders</span>
                    @if (foldersUnreadCount > 0) {
                      <span class="inbox-nav-count">{{ foldersUnreadCount }}</span>
                    }
                  </button>
                </div>
                @if (foldersNodeExpanded) {
                  @for (row of userFolderRows; track row.folder.id) {
                    @let folder = row.folder;
                    <div class="inbox-nav-folder-row" [style.--folder-depth]="row.depth" [class.active]="selectedMailboxView === inboxUserFolderView(folder)" [class.inbox-nav-folder-row-confirming]="folderPendingDeleteId === folder.id" [class.inbox-nav-drop-target]="dropTargetView === inboxUserFolderView(folder)" [attr.data-drop-folder]="folder.id">
                      @if (renamingFolderId === folder.id) {
                        <form class="inbox-nav-node inbox-nav-child inbox-nav-folder-node inbox-nav-rename-folder" (submit)="$event.preventDefault(); saveRenameFolder()">
                          <fa-icon [icon]="faFolder" class="inbox-nav-node-icon"/>
                          <input #renameFolderInput class="form-control form-control-sm" name="inbox-user-folder-rename"
                                 [(ngModel)]="renameFolderName"
                                 autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"
                                 (keydown.escape)="cancelRenameFolder(); $event.preventDefault()"
                                 (blur)="saveRenameFolder()">
                        </form>
                      } @else if (folderPendingMoveId === folder.id) {
                        <div class="inbox-nav-folder-confirm">
                          <span class="inbox-nav-folder-confirm-copy">Move {{ folder.name }} into</span>
                          <div class="inbox-nav-folder-move-actions">
                            <select class="form-select form-select-sm" aria-label="Folder to move into" [disabled]="busy"
                                    (change)="moveUserFolder(folder, $any($event.target).value)">
                              <option value="" disabled selected>Choose a folder</option>
                              @if (folder.parentId) {
                                <option [value]="FOLDER_TOP_LEVEL">Top level</option>
                              }
                              @for (target of moveTargetRows(folder); track target.folder.id) {
                                <option [value]="target.folder.id">{{ moveTargetLabel(target) }}</option>
                              }
                            </select>
                            <button class="inbox-nav-folder-confirm-cancel" type="button" aria-label="Cancel"
                                    tooltip="Cancel"
                                    [placement]="inboxNavTooltipPlacement" container="body" [adaptivePosition]="false"
                                    (click)="cancelMoveUserFolder()">
                              <fa-icon [icon]="faXmark"/>
                            </button>
                          </div>
                        </div>
                      } @else if (folderPendingDeleteId === folder.id) {
                        <div class="inbox-nav-folder-confirm">
                          <span class="inbox-nav-folder-confirm-copy">Keep mail or delete it?</span>
                          <div class="inbox-nav-folder-confirm-actions">
                            <button class="inbox-nav-folder-confirm-keep" type="button"
                                    tooltip="Keep mail in Inbox"
                                    [placement]="inboxNavTooltipPlacement" container="body" [adaptivePosition]="false"
                                    (click)="confirmDeleteUserFolder(folder, InboxFolderDeleteContents.INBOX)">
                              <fa-icon [icon]="faInbox"/>
                            </button>
                            <button class="inbox-nav-folder-confirm-delete" type="button"
                                    tooltip="Delete mail with the folder"
                                    [placement]="inboxNavTooltipPlacement" container="body" [adaptivePosition]="false"
                                    (click)="confirmDeleteUserFolder(folder, InboxFolderDeleteContents.DELETED)">
                              <fa-icon [icon]="faTrash"/>
                            </button>
                            <button class="inbox-nav-folder-confirm-cancel" type="button" aria-label="Cancel"
                                    tooltip="Cancel"
                                    [placement]="inboxNavTooltipPlacement" container="body" [adaptivePosition]="false"
                                    (click)="cancelDeleteUserFolder()">
                              <fa-icon [icon]="faXmark"/>
                            </button>
                          </div>
                        </div>
                      } @else {
                        @if (row.hasChildren) {
                          <button class="inbox-nav-folder-twisty" type="button"
                                  [attr.aria-expanded]="row.expanded"
                                  [attr.aria-label]="(row.expanded ? 'Collapse ' : 'Expand ') + folder.name"
                                  (click)="toggleUserFolderExpanded(folder.id); $event.stopPropagation()">
                            <fa-icon [icon]="row.expanded ? faChevronDown : faChevronRight"/>
                          </button>
                        }
                        <button class="inbox-nav-node inbox-nav-child inbox-nav-folder-node" type="button"
                                [class.active]="selectedMailboxView === inboxUserFolderView(folder)"
                                [attr.data-mailbox-view]="inboxUserFolderView(folder)"
                                [attr.data-drop-folder]="folder.id"
                                (click)="onFolderClick($event, folder, folderMenu)"
                                (dragover)="onFolderDragOver($event, inboxUserFolderView(folder))"
                                (dragleave)="onFolderDragLeave($event, inboxUserFolderView(folder))"
                                (drop)="onFolderDrop($event, folder.id)">
                          <fa-icon [icon]="faFolder" class="inbox-nav-node-icon"/>
                          <span class="inbox-nav-label">{{ folder.name }}</span>
                          @if (folder.unreadCount > 0) {
                            <span class="inbox-nav-count">{{ folder.unreadCount }}</span>
                          }
                        </button>
                        <app-button-dropdown #folderMenu class="inbox-nav-folder-menu" plain compact
                                             buttonClass="btn btn-sm" container="body" [placement]="ButtonDropdownPlacement.BOTTOM_RIGHT"
                                             [ariaLabel]="'Actions for ' + folder.name"
                                             [items]="readOnly ? readOnlyFolderItems() : folderActionItems(folder)"
                                             (itemSelect)="runFolderAction($event, folder)"/>
                      }
                    </div>
                    @if (folderFailure?.folderId === folder.id) {
                      <div class="inbox-nav-folder-failure" role="alert" [style.--folder-depth]="row.depth">
                        <fa-icon [icon]="faTriangleExclamation" class="inbox-nav-folder-failure-icon"/>
                        <div class="inbox-nav-folder-failure-text">
                          <strong>{{ folderFailure.title }}</strong>
                          <div>{{ folderFailure.message }}</div>
                        </div>
                        <button class="inbox-nav-folder-confirm-cancel" type="button" aria-label="Dismiss" (click)="folderFailure = null">
                          <fa-icon [icon]="faXmark"/>
                        </button>
                      </div>
                    }
                    @if (newFolderAnchorId === folder.id) {
                      <ng-container [ngTemplateOutlet]="newFolderControl" [ngTemplateOutletContext]="{depth: newFolderDepth}"/>
                    }
                  }
                  @if (!newFolderAnchorId && !readOnly) {
                    <ng-container [ngTemplateOutlet]="newFolderControl" [ngTemplateOutletContext]="{depth: 0}"/>
                  }
                  <ng-template #newFolderControl let-depth="depth">
                    @if (creatingFolder) {
                      <form class="inbox-nav-new-folder" [style.--folder-depth]="depth" autocomplete="off" (submit)="$event.preventDefault(); createUserFolder()">
                        <input #newFolderNameInput class="form-control form-control-sm" name="inbox-user-folder-create"
                               [(ngModel)]="newFolderName" placeholder="Folder name"
                               autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"
                               (keydown.escape)="cancelCreateFolder()">
                        <button class="inbox-nav-folder-add" type="submit" [disabled]="!newFolderName.trim() || busy"
                                aria-label="Add folder" tooltip="Add folder"
                                [placement]="inboxNavTooltipPlacement" container="body" [adaptivePosition]="false">
                          <fa-icon [icon]="faPlus"/>
                        </button>
                      </form>
                    } @else {
                      <button class="inbox-nav-node inbox-nav-child inbox-nav-new-folder-trigger" type="button" [style.--folder-depth]="depth" (click)="startCreateFolder()">
                        <fa-icon [icon]="faPlus" class="inbox-nav-node-icon"/>
                        <span class="inbox-nav-label">New folder</span>
                      </button>
                    }
                  </ng-template>
                  @if (!readOnly) {
                    <a class="inbox-nav-node inbox-nav-child" [routerLink]="['/' + mailboxImportPath]">
                      <fa-icon [icon]="faFileImport" class="inbox-nav-node-icon"/>
                      <span class="inbox-nav-label">Import a mailbox</span>
                    </a>
                  }
                }
              </div>
              <div class="inbox-nav-roots">
                <button class="inbox-nav-node" type="button" [class.active]="viewingSent"
                        [attr.data-mailbox-view]="InboxThreadFolder.SENT"
                        (click)="selectMailboxView(InboxThreadFolder.SENT)">
                  <fa-icon [icon]="faPaperPlane" class="me-2"/><span class="inbox-nav-label">Sent</span>
                </button>
                <button class="inbox-nav-node" type="button" [class.active]="viewingDrafts"
                        [attr.data-mailbox-view]="InboxThreadFolder.DRAFTS"
                        (click)="selectMailboxView(InboxThreadFolder.DRAFTS)">
                  <fa-icon [icon]="faFileLines" class="me-2"/><span class="inbox-nav-label">Drafts</span>
                  @if (drafts.length > 0) {
                    <span class="inbox-nav-count">{{ drafts.length }}</span>
                  }
                </button>
                @if (canReadJunk) {
                  <button class="inbox-nav-node" type="button" [class.active]="viewingJunk"
                          [class.inbox-nav-drop-target]="dropTargetView === InboxThreadFolder.JUNK"
                          [attr.data-drop-folder]="InboxThreadFolder.JUNK"
                          [attr.data-mailbox-view]="InboxThreadFolder.JUNK"
                          (click)="selectMailboxView(InboxThreadFolder.JUNK)"
                          (dragover)="onFolderDragOver($event, InboxThreadFolder.JUNK)"
                          (dragleave)="onFolderDragLeave($event, InboxThreadFolder.JUNK)"
                          (drop)="onJunkDrop($event)">
                    <fa-icon [icon]="faBan" class="me-2"/><span class="inbox-nav-label">Junk</span>
                    @if (junkUnreadCount > 0) {
                      <span class="inbox-nav-count">{{ junkUnreadCount }}</span>
                    }
                  </button>
                }
                <button class="inbox-nav-node" type="button" [class.active]="viewingDeleted"
                        [class.inbox-nav-drop-target]="dropTargetView === InboxThreadFolder.DELETED"
                        [attr.data-drop-folder]="InboxThreadFolder.DELETED"
                        [attr.data-mailbox-view]="InboxThreadFolder.DELETED"
                        (click)="selectMailboxView(InboxThreadFolder.DELETED)"
                        (dragover)="onFolderDragOver($event, InboxThreadFolder.DELETED)"
                        (dragleave)="onFolderDragLeave($event, InboxThreadFolder.DELETED)"
                        (drop)="onDeletedDrop($event)">
                  <fa-icon [icon]="faTrash" class="me-2"/><span class="inbox-nav-label">Deleted</span>
                </button>
              </div>
            </div>
        </ng-template>
      <div #inboxLayout class="inbox-layout" [class.stacked]="layout.stackedLayout"
           [style.grid-template-columns]="viewingDrafts ? 'minmax(0, 1fr)' : layout.gridTemplateColumns"
           [style.grid-template-rows]="viewingDrafts ? 'minmax(0, 1fr)' : layout.gridTemplateRows">
        @if (!readingOnMobile) {
        <app-thumbnail-heading-frame class="inbox-pane" [heading]="conversationCountCaption" [fill]="true" [compact]="true" [class.inbox-list-flush]="layout.mobile">
          <div class="inbox-pane-body">
          <div class="p-2">
            <div class="d-flex align-items-center gap-2" [class.flex-wrap]="layout.mobile">
              <app-section-toggle small class="inbox-grouping-mode flex-shrink-0"
                [tabs]="groupingTabs"
                [selectedTab]="layout.groupingMode"
                [queryParamKey]="StoredValue.MAIL_GROUPING"
                (selectedTabChange)="onGroupingModeChange($event)"/>
              @if (!viewingDrafts && !readOnly && selectedConversationCount > 0) {
                <app-button-dropdown class="flex-shrink-0" compact buttonClass="btn btn-sm btn-primary text-nowrap"
                                     container="body" [placement]="ButtonDropdownPlacement.BOTTOM_RIGHT"
                                     [label]="deletingSelected ? 'Deleting ' + selectedConversationCount + '…' : selectedConversationCount + ' selected'"
                                     [icon]="deletingSelected ? faSpinner : faListCheck" [iconSpin]="deletingSelected"
                                     [items]="selectionActionItems" [disabled]="busy"
                                     (menuShown)="resetMoveMenuFolders()"
                                     (itemToggle)="toggleMoveMenuFolder($event)"
                                     (itemOpen)="openMoveMenuFolder($event)"
                                     (itemSelect)="runSelectionAction($event)"/>
              }
              @if (threadListTotalCount > 0 || conversationSearchTerm) {
                <app-search-input class="flex-grow-1 min-w-0" [class.w-100]="layout.mobile" [small]="true"
                                  [value]="conversationSearchTerm"
                                  (valueChange)="onConversationSearchChange($event)"
                                  [disabled]="selectingAllConversations"
                                  placeholder="Search conversations..."/>
              }
              @if (viewingJunk && canReadJunk && !readOnly && !junkSweepPreview && !junkSweepId) {
                <button type="button" class="btn btn-sm btn-quiet text-nowrap flex-shrink-0 ms-auto" [disabled]="busy || junkSweepRunning" (click)="applyJunkRules()"
                        tooltip="Apply your Junk rules to existing mail: moves conversations from senders and domains you have marked as Junk. Private mailboxes are left alone.">
                  <fa-icon [icon]="junkSweepRunning ? faSpinner : faFilter" [animation]="junkSweepRunning ? 'spin' : undefined" class="me-1"/>Apply rules
                </button>
              }
            </div>
            @if (viewingJunk && junkSweepReport && !junkSweepId) {
              <div class="alert alert-success py-2 mt-2 mb-0 d-flex align-items-center">
                <fa-icon [icon]="faFilter" class="me-2"/>
                <div class="flex-grow-1">
                  <strong>Junk rules applied</strong>
                  <span class="ms-1">{{ junkSweepReportDetail }}</span>
                  @if (junkSweepReport.sweepId) {
                    <a href="" class="ms-2 fw-bold" (click)="$event.preventDefault(); showJunkSweep(junkSweepReport)">Show them</a>
                    <a href="" class="ms-2 fw-bold" (click)="$event.preventDefault(); undoJunkSweep(junkSweepReport.sweepId)">Undo</a>
                  }
                </div>
                <button class="inbox-nav-toggle flex-shrink-0 ms-2" type="button" aria-label="Dismiss" (click)="junkSweepReport = null">
                  <fa-icon [icon]="faXmark"/>
                </button>
              </div>
            }
          </div>
          @if (!viewingDrafts && threads.length > 0 && !layout.compactList) {
            <div class="d-flex align-items-center gap-2 pe-2 pb-2 inbox-list-toolbar">
              <input type="checkbox" class="form-check-input mt-0"
                     aria-label="Select all visible conversations"
                     tooltip="Select all"
                     placement="top"
                     container="body"
                     [adaptivePosition]="false"
                     [checked]="allSelected()"
                     [indeterminate]="selectedConversationCount > 0 && !allSelected()"
                     (change)="toggleSelectAll()">
            </div>
          }
          @if ((allSelected() || selectingAllConversations) && (canLoadMoreConversations || selectingAllConversations)) {
            <div class="alert alert-warning d-flex align-items-start gap-2 mx-2 mb-2 px-2 py-2">
              <fa-icon [icon]="faTriangleExclamation" class="mt-1"/>
              <div class="flex-grow-1">
                <strong class="d-block">{{selectedConversationCount}} visible {{conversationSearchTerm.trim() ? (selectedConversationCount === 1 ? "match" : "matches") : (selectedConversationCount === 1 ? "conversation" : "conversations")}} selected</strong>
                @if (conversationSearchTerm.trim()) {
                  More conversations have not been loaded yet and may also match this search.
                } @else {
                  {{threadListTotalCount - selectedConversationCount}} more conversations are available in this view.
                }
                <button type="button" class="btn btn-link p-0 align-baseline" [disabled]="selectingAllConversations" (click)="selectAllAvailableConversations()">
                  @if (selectingAllConversations) {
                    <fa-icon [icon]="faSpinner" animation="spin" class="me-1"/>Finding conversations…
                  } @else {
                    {{conversationSearchTerm.trim() ? "Select all matches" : "Select all " + threadListTotalCount}}
                  }
                </button>
              </div>
            </div>
          }
          @if (allAvailableSelected) {
            <div class="alert alert-success d-flex align-items-start gap-2 mx-2 mb-2 px-2 py-2">
              <fa-icon [icon]="faCircleCheck" class="mt-1"/>
              @if (conversationSearchTerm.trim()) {
                <div><strong class="d-block">All matching conversations selected</strong>{{selectedConversationCount}} {{selectedConversationCount === 1 ? "conversation matches" : "conversations match"}} “{{conversationSearchTerm.trim()}}”.</div>
              } @else {
                <div><strong class="d-block">All conversations selected</strong>{{selectedConversationCount}} conversations in this view are selected.</div>
              }
            </div>
          }
          @if (junkSweepPreview) {
            <div class="alert alert-warning d-flex align-items-start gap-2 mx-2 mb-2 px-2 py-2">
              <fa-icon [icon]="faBan" class="mt-1"/>
              <div class="flex-grow-1">
                <strong class="d-block">Move earlier mail from them to Junk too?</strong>
                {{ junkSweepPreviewDetail }}
                <div class="d-flex flex-wrap gap-2 mt-2">
                  <button type="button" class="btn btn-sm btn-primary" [disabled]="busy || junkSweepRunning" (click)="runJunkSweep()">
                    <fa-icon [icon]="junkSweepRunning ? faSpinner : faBan" [animation]="junkSweepRunning ? 'spin' : undefined" class="me-1"/>Move {{ junkSweepPreview.total }} to Junk
                  </button>
                  <button type="button" class="btn btn-sm btn-secondary" [disabled]="junkSweepRunning" (click)="dismissJunkSweepPreview()">
                    <fa-icon [icon]="faXmark" class="me-1"/>Not now
                  </button>
                </div>
              </div>
            </div>
          }
          @if (viewingJunk && junkSweepId) {
            <div class="alert alert-warning d-flex align-items-start gap-2 mx-2 mb-2 px-2 py-2">
              <fa-icon [icon]="faFilter" class="mt-1"/>
              <div class="flex-grow-1">
                <strong class="d-block">Moved to Junk by your sweep{{ junkSweepViewSweptAt ? " on " + (junkSweepViewSweptAt | date: UIDateFormat.DAY_MONTH_YEAR_ABBREVIATED) : "" }}</strong>
                {{ junkSweepViewDetail }}
                <div class="d-flex flex-wrap gap-2 mt-2">
                  @if (threadListTotalCount > 0) {
                    <button type="button" class="btn btn-sm btn-primary" [disabled]="busy || junkSweepRunning" (click)="undoJunkSweep()">
                      <fa-icon [icon]="junkSweepRunning ? faSpinner : faUndo" [animation]="junkSweepRunning ? 'spin' : undefined" class="me-1"/>Move all back
                    </button>
                  }
                  <button type="button" class="btn btn-sm btn-secondary" [disabled]="junkSweepRunning" (click)="showAllJunk()">
                    <fa-icon [icon]="faBan" class="me-1"/>Show all Junk
                  </button>
                </div>
              </div>
            </div>
          }
          <div class="inbox-thread-list" [class.inbox-list-compact]="layout.compactList" [class.inbox-list-has-location]="panel.maximised && !layout.mobile && !viewingDrafts" [class.inbox-list-range-selecting]="rangeSelectActive" tabindex="0" (scroll)="rememberListPosition($event)"
               [style.--inbox-from]="layout.columnShare.from + 'fr'"
               [style.--inbox-to]="layout.columnShare.to + 'fr'"
               [style.--inbox-location]="layout.columnShare.location + 'fr'"
               [style.--inbox-subject]="layout.columnShare.subject + 'fr'"
               [style.--inbox-date]="layout.columnShare.date + 'fr'">
          @if (layout.compactList && !viewingDrafts) {
            <div class="inbox-column-head inbox-column-tracks">
              <input type="checkbox" class="form-check-input m-0"
                     aria-label="Select all visible conversations"
                     tooltip="Select all"
                     placement="top"
                     container="body"
                     [adaptivePosition]="false"
                     [checked]="allSelected()"
                     [indeterminate]="selectedConversationCount > 0 && !allSelected()"
                     (change)="toggleSelectAll()">
              <span class="inbox-column-label"><span class="inbox-column-text">From</span><button type="button" class="inbox-col-resize" aria-label="Resize From" (pointerdown)="layout.startColumnResize($event, InboxColumnResizeEdge.FROM)"></button></span>
              <span class="inbox-column-label"><span class="inbox-column-text">To</span><button type="button" class="inbox-col-resize" aria-label="Resize To" (pointerdown)="layout.startColumnResize($event, InboxColumnResizeEdge.TO)"></button></span>
              @if (panel.maximised && !layout.mobile && !viewingDrafts) {
                <span class="inbox-column-label inbox-column-location"><span class="inbox-column-text">Folder or role</span><button type="button" class="inbox-col-resize" aria-label="Resize Folder or role" (pointerdown)="layout.startColumnResize($event, InboxColumnResizeEdge.LOCATION)"></button></span>
              }
              <span class="inbox-column-label"><span class="inbox-column-text">Subject</span><button type="button" class="inbox-col-resize" aria-label="Resize Subject" (pointerdown)="layout.startColumnResize($event, InboxColumnResizeEdge.SUBJECT)"></button></span>
              <span class="inbox-column-label">Date</span>
            </div>
          }
          @if (viewingDrafts) {
            <app-email-composition-list [showActions]="false" [embedded]="true" [records]="drafts" [searchTerm]="conversationSearchTerm" [busy]="busy"
                                        (open)="openDraft($event)" (deleted)="loadDrafts()"/>
          } @else if (searching && filteredThreads.length === 0) {
            <div class="p-3 text-muted">
              @if (busy) {
                Searching...
              } @else {
                <div>{{ noSearchMatchesText }}</div>
                @if (!viewingAllFolders && userFolders.length > 0) {
                  <button type="button" class="btn btn-sm btn-quiet mt-2" (click)="searchAllFolders()">
                    <fa-icon [icon]="faSearch" class="me-1"/>Search all folders
                  </button>
                }
              }
            </div>
          } @else if (threadListTotalCount === 0 && selectedUserFolderId) {
            @if (selectedUserFolderChildren.length === 0) {
              <div class="p-3 text-muted">This folder is empty.</div>
            }
          } @else if (threadListTotalCount === 0) {
            <div class="p-3 text-muted">No conversations yet. Once an alias is connected and synced, threads will appear here.</div>
          } @else if (filteredThreads.length === 0) {
            @if (readFilter === InboxReadFilter.UNREAD) {
              <div class="p-3 text-muted">
                Nothing unread here. {{stringUtils.pluraliseWithCount(threadListTotalCount, "conversation")}} in this mailbox —
                <button type="button" class="btn btn-link p-0 align-baseline" (click)="toggleUnreadFilter()">show all</button>.
              </div>
            } @else {
              <div class="p-3 text-muted">No conversations.</div>
            }
          }
          @for (thread of filteredThreads; track threadRowKey(thread); let threadIndex = $index) {
            <div class="inbox-thread-row"
                 [class.inbox-column-tracks]="layout.compactList"
                 [class.d-flex]="!layout.compactList"
                 [class.align-items-center]="!layout.compactList"
                 [class.gap-2]="!layout.compactList"
                 [class.active]="threadRowActive(thread)"
                 [class.unread]="conversationUnread(thread)"
                 [attr.data-thread-id]="threadRowKey(thread)"
                 [attr.data-thread-index]="threadIndex"
                 [class.inbox-thread-draggable]="canDragThreads"
                 (pointerdown)="onThreadRowPointerDown($event, thread)"
                 (touchstart)="startThreadSwipe($event)"
                 (touchend)="finishThreadSwipe($event, thread)"
                 (contextmenu)="openSenderContextMenu($event, thread)"
                 (click)="selectThread(thread, $event)">
              @if (layout.compactList) {
                <input type="checkbox" class="form-check-input m-0"
                       [checked]="conversationSelected(thread)"
                       (pointerdown)="onThreadCheckboxPointerDown($event, thread)"
                       (click)="$event.stopPropagation(); onThreadCheckboxClick($event, thread)">
                <div class="inbox-thread-from text-truncate">{{ viewingSent ? sentPartyLabel(thread, true) : (threadRowFrom(thread) || 'No external address') }}</div>
                <div class="inbox-thread-recipient text-truncate">{{ viewingSent ? sentPartyLabel(thread, false) : (threadRowTo(thread) || '') }}</div>
                @if (panel.maximised && !layout.mobile && !viewingDrafts) {
                  <div class="inbox-thread-location text-truncate">{{ threadLocationLabel(thread) }}</div>
                }
                <div class="inbox-thread-subject text-truncate">{{thread.subject || thread.normalisedSubject || "(no subject)"}}</div>
                <div class="inbox-thread-time">{{(viewingSent ? thread.lastOutboundAt || thread.lastSeenAt : thread.lastSeenAt) | date: UIDateFormat.MONTH_DAY_YEAR_ABBREVIATED_TIME_WITH_SECONDS}}</div>
              } @else {
                <input type="checkbox" class="form-check-input flex-shrink-0 m-0"
                       [checked]="conversationSelected(thread)"
                       (pointerdown)="onThreadCheckboxPointerDown($event, thread)"
                       (click)="$event.stopPropagation(); onThreadCheckboxClick($event, thread)">
                <div class="flex-grow-1 min-w-0">
                  <div class="d-flex align-items-center gap-2">
                    @if (conversationUnread(thread)) {
                      <span class="inbox-unread-dot flex-shrink-0" aria-label="Unread"></span>
                    }
                    <div class="inbox-thread-from flex-grow-1 text-truncate">{{ viewingSent ? sentPartyLabel(thread, true) : (threadRowFrom(thread) || 'No external address') }}</div>
                    @if (panel.maximised && !layout.mobile && !viewingDrafts) {
                      <div class="inbox-thread-location flex-shrink-0 text-truncate">{{ threadLocationLabel(thread) }}</div>
                    }
                    <div class="inbox-thread-time flex-shrink-0">{{(viewingSent ? thread.lastOutboundAt || thread.lastSeenAt : thread.lastSeenAt) | date: UIDateFormat.MONTH_DAY_YEAR_ABBREVIATED_TIME_WITH_SECONDS}}</div>
                  </div>
                  <div class="inbox-thread-subject">{{thread.subject || thread.normalisedSubject || "(no subject)"}}</div>
                  <div class="inbox-thread-preview">{{inboxThreadRowPreview(thread)}} · Swipe right to {{conversationUnread(thread) ? 'mark read' : 'mark unread'}}, left to delete</div>
                  @if (viewingSent ? sentPartyLabel(thread, false) : threadRowTo(thread); as toLabel) {
                    <div class="inbox-thread-recipient text-truncate">to {{ toLabel }}</div>
                  }
                </div>
              }
            </div>
          }
          @if (canLoadMoreConversations && !conversationSearchTerm.trim()) {
            <div class="d-flex justify-content-center p-2">
              <button type="button" class="btn btn-quiet" [disabled]="busy" (click)="loadMoreConversations()">
                Show next {{nextConversationPageSize}}
              </button>
            </div>
          }
          @if (showSubfolders) {
            <div class="px-3 py-2" [class.border-top]="filteredThreads.length > 0" [class.mt-2]="filteredThreads.length > 0">
              <div class="inbox-subfolder-list" role="group" aria-label="Folders inside this one">
                @for (child of selectedUserFolderChildren; track child.id) {
                  <button type="button" class="inbox-subfolder-link" (click)="openUserFolder(child)">
                    <fa-icon [icon]="faFolder" class="inbox-nav-node-icon"/><span>{{ child.name }}</span>
                    @if (child.unreadCount > 0) {
                      <span class="inbox-nav-count ms-2">{{ child.unreadCount }}</span>
                    }
                  </button>
                }
              </div>
            </div>
          }
          </div>
          </div>
        </app-thumbnail-heading-frame>
        }
        @if (!readingOnMobile && !layout.mobile && !viewingDrafts) {
          <app-resizer [variant]="ResizerVariant.BAR"
                       [orientation]="layout.stackedLayout ? ResizerOrientation.VERTICAL : ResizerOrientation.HORIZONTAL"
                       [size]="layout.listSize"
                       [minSize]="layout.minListSize"
                       [maxSize]="layout.maxListSize"
                       (sizeChange)="layout.onListSizeChange($event)"
                       (resizeEnd)="layout.persistListSize()"/>
        }
        @if (!viewingDrafts && (!layout.mobile || layout.mobileShowDetail)) {
        <app-maximisable-panel #conversationPanel="maximisablePanel" class="inbox-conversation-panel inbox-scroll-contained"
                               [maximiseQueryParam]="StoredValue.CONVERSATION_MAXIMISE"
                               [showHeader]="conversationPanel.maximised"
                               maximiseTooltip="Maximise this conversation to fill the screen"
                               restoreTooltip="Restore conversation to the inbox layout">
        <div class="thumbnail-heading-frame-compact inbox-pane inbox-pane-messages">
          @if (readingOnMobile) {
            <div class="row g-2 inbox-reader-toolbar">
              <div class="col-6">
                <button class="btn btn-quiet w-100" type="button" (click)="backToList()" tooltip="Back to inbox">
                  <fa-icon [icon]="faArrowLeft"/>Inbox
                </button>
              </div>
              @if (!readOnly) {
                <div class="col-6">
                  <button class="btn btn-grey-danger w-100" type="button" (click)="deleteCurrentThread()" [disabled]="busy" tooltip="Delete this conversation and show the next one">
                    <fa-icon [icon]="faTrash"/>Delete
                  </button>
                </div>
              }
              <div class="col-6">
                <button class="btn btn-quiet w-100" type="button" (click)="openAdjacentConversation(-1)" [disabled]="!hasAdjacentConversation(-1)" tooltip="Previous conversation">
                  <fa-icon [icon]="faChevronLeft"/>Previous
                </button>
              </div>
              <div class="col-6">
                <button class="btn btn-quiet w-100" type="button" (click)="openAdjacentConversation(1)" [disabled]="!hasAdjacentConversation(1)" tooltip="Next conversation">
                  Next<fa-icon [icon]="faChevronRight"/>
                </button>
              </div>
            </div>
          }
          @if (selectedThread) {
            <div class="d-flex align-items-start gap-2 mb-3 inbox-detail-header" (dblclick)="maximiseConversationFromHeader($event, conversationPanel)">
              @if (!layout.mobile && !conversationPanel.maximised) {
                <div class="inbox-detail-header-backdrop" delay="500" tooltip="Double-click to maximise this conversation"></div>
              }
              <div class="me-auto inbox-detail-header-text">
                <h5 class="mb-1">{{selectedThread.subject || selectedThread.normalisedSubject || "(no subject)"}}</h5>
                @if (threadFromLabel(); as fromLabel) {
                  <small class="text-muted d-block">From {{ fromLabel }}
                    @if (threadFromPerson(); as fromPerson) {
                      <button type="button" class="btn btn-link btn-sm p-0 ms-1 align-baseline" (click)="findSearch(personSearchTerm(fromPerson, InboxAddressSearchField.ANY))"
                              tooltip="Find all messages with {{ personLabel(fromPerson) }}, from any of their addresses">
                        <fa-icon [icon]="faSearch" class="me-1"/>Find all
                      </button>
                    }
                  </small>
                }
                @if (threadToLabel(); as toLabel) {
                  <small class="text-muted d-block">{{ threadToPrefix() }}{{ toLabel }}
                    @if (threadCcLabel(); as ccLabel) {
                      <span class="d-block">Cc {{ ccLabel }}</span>
                    }
                    @if (threadToPeople(); as toPeople) {
                      @if (toPeople.length === 1) {
                        <button type="button" class="btn btn-link btn-sm p-0 ms-1 align-baseline" (click)="findSearch(personSearchTerm(toPeople[0], InboxAddressSearchField.ANY))"
                                tooltip="Find all messages with {{ personLabel(toPeople[0]) }}, from any of their addresses">
                          <fa-icon [icon]="faSearch" class="me-1"/>Find all
                        </button>
                      } @else if (toPeople.length > 1) {
                        <app-button-dropdown class="d-inline-block ms-1 align-baseline" compact plain buttonClass="btn btn-link btn-sm p-0"
                                             container="body" [placement]="ButtonDropdownPlacement.BOTTOM_RIGHT"
                                             label="Find all" [icon]="faSearch" [items]="threadToFindItems(toPeople)"
                                             (itemSelect)="findSearch($event)"/>
                      }
                    }
                  </small>
                }
              </div>
              @if (!layout.mobile && !conversationPanel.maximised) {
                <button class="btn btn-quiet text-nowrap flex-shrink-0" type="button" (click)="conversationPanel.toggle()"
                        tooltip="Maximise this conversation to fill the screen">
                  <fa-icon [icon]="faExpand" class="me-1"/>Maximise
                </button>
              }
              @if (canMarkSelectedThreadJunk) {
                <button class="btn btn-quiet text-nowrap flex-shrink-0" type="button" [disabled]="busy" (click)="markCurrentThreadJunk()"
                        tooltip="Move this conversation to Junk, and send later mail from this sender straight to Junk">
                  <fa-icon [icon]="faBan" class="me-1"/>Junk
                </button>
              }
              @if (!readOnly && selectedThread.folder === InboxThreadFolder.JUNK) {
                <button class="btn btn-primary text-nowrap flex-shrink-0" type="button" [disabled]="busy" (click)="moveSelectedToInbox()">
                  <fa-icon [icon]="faInbox" class="me-1"></fa-icon>
                  Not junk
                </button>
                <button class="btn btn-grey-danger text-nowrap flex-shrink-0" type="button" [disabled]="busy" (click)="deleteCurrentThread()">
                  <fa-icon [icon]="faTrash" class="me-1"></fa-icon>
                  Delete
                </button>
              }
              @if (!readOnly && selectedThread.folder === InboxThreadFolder.DELETED) {
                <button class="btn btn-primary text-nowrap flex-shrink-0" type="button" [disabled]="busy" (click)="moveSelectedToInbox()">
                  <fa-icon [icon]="faInbox" class="me-1"></fa-icon>
                  Restore
                </button>
                <button class="btn btn-grey-danger text-nowrap flex-shrink-0" type="button" [disabled]="busy" (click)="deleteCurrentThread()">
                  <fa-icon [icon]="faTrash" class="me-1"></fa-icon>
                  Delete forever
                </button>
              }
            </div>
            @if (selectedThreadJunkReasons.length > 0 || selectedThreadSweptAt) {
              <div class="alert alert-warning d-flex align-items-start mb-3">
                <fa-icon [icon]="faCircleExclamation" class="me-2 mt-1"/>
                <div>
                  <strong class="d-block">Filed as junk</strong>
                  @if (selectedThreadSweptAt) {
                    Moved here on {{ selectedThreadSweptAt | date: UIDateFormat.DAY_MONTH_YEAR_ABBREVIATED }} when Junk rules were applied to existing mail.
                  }
                  @if (selectedThreadJunkReasons.length > 0) {
                    {{ selectedThreadJunkReasons.join(", ") }}.
                  }
                  If this is wrong, choose Not junk and later mail from this sender will go to the inbox.
                </div>
              </div>
            }
          }
          <div class="inbox-detail" [attr.tabindex]="readingOnMobile ? 0 : null" role="region" aria-label="Conversation messages">
          @if (viewingDrafts) {
            <div class="text-muted">Drafts open in the email composer. Choose one on the left to carry on where you left off.</div>
          } @else if (!selectedThread) {
            <div class="text-muted">Select a conversation to read it.</div>
          } @else if (loadingThread && displayMessages.length === 0) {
            <div class="text-muted"><fa-icon [icon]="faSpinner" animation="spin" class="me-2"/>Loading conversation...</div>
          } @else {
            @for (message of displayMessages; track message.messageId) {
              <app-inbox-message [message]="message" [busy]="busy" [fitToWidth]="readingOnMobile" [initiallyExpanded]="message.messageId === initiallyExpandedMessageId"
                                 (reply)="prepareReply($event)" (replyAll)="prepareReplyAll($event)" (forward)="prepareForward($event)"/>
            }
          }
          </div>
        </div>
        </app-maximisable-panel>
        }
      </div>
      </div>
      </app-maximisable-panel>
      @if (pendingDelete) {
        <div class="inbox-undo-bar" role="status">
          <span>Conversation deleted</span>
          <button class="btn btn-sm btn-primary" type="button" (click)="undoPendingDelete()"><fa-icon [icon]="faUndo" class="me-1"/>Undo</button>
        </div>
      }
      @if (notifyTarget.showAlert) {
        <div class="row mt-3">
          <div class="col-sm-12">
            <div class="alert" [ngClass]="notifyTarget.alertClass">
              <fa-icon [icon]="notifyTarget.alert.icon"/>
              @if (notifyTarget.alertTitle) {
                <strong class="ms-2">{{notifyTarget.alertTitle}}:</strong>
              }
              <span class="ms-1">{{notifyTarget.alertMessage}}</span>
            </div>
          </div>
        </div>
      }
      @if (senderContextMenu; as menu) {
        <div class="dropdown-menu show inbox-sender-menu" role="menu" [style.left.px]="menu.x" [style.top.px]="menu.y"
             (click)="$event.stopPropagation()" (contextmenu)="$event.preventDefault()">
          <h6 class="dropdown-header text-truncate">{{ personLabel(menu.address) }}
            @if (personNamed(menu.address)) {
              <small class="d-block fw-normal">{{ menu.address.email }}</small>
            }
          </h6>
          <button type="button" class="dropdown-item" role="menuitem" (click)="findSearch(personSearchTerm(menu.address, InboxAddressSearchField.ANY))">
            <fa-icon [icon]="faUser" class="me-2"/>All messages with them
          </button>
          <button type="button" class="dropdown-item" role="menuitem" (click)="findSearch(personSearchTerm(menu.address, InboxAddressSearchField.FROM))">
            <fa-icon [icon]="faInbox" class="me-2"/>Messages from them
          </button>
          <button type="button" class="dropdown-item" role="menuitem" (click)="findSearch(personSearchTerm(menu.address, InboxAddressSearchField.TO))">
            <fa-icon [icon]="faPaperPlane" class="me-2"/>Messages to them
          </button>
          @if (personNamed(menu.address)) {
            <button type="button" class="dropdown-item" role="menuitem" (click)="findSearch(emailSearchTerm(menu.address.email, InboxAddressSearchScope.ADDRESS))">
              <fa-icon [icon]="faEnvelope" class="me-2"/>Only this address
            </button>
          }
          @if (menu.domain) {
            <button type="button" class="dropdown-item" role="menuitem" (click)="findSearch(emailSearchTerm(menu.address.email, InboxAddressSearchScope.DOMAIN))">
              <fa-icon [icon]="faSearch" class="me-2"/>Anyone at {{ menu.domain }}
            </button>
          }
        </div>
      }
    </app-page>
  `
})
export class InboxComponent implements OnInit, AfterViewInit, OnDestroy {
  protected readonly UIDateFormat = UIDateFormat;

  private logger: Logger = inject(LoggerFactory).createLogger("InboxComponent", NgxLoggerLevel.ERROR);
  private ngZone = inject(NgZone);
  protected layout = inject(InboxLayoutService);
  private inboxService = inject(InboxService);
  private messageRendering = inject(InboxMessageRenderingService);
  private conversations = inject(InboxConversationsService);
  private inboxReplyHandoff = inject(InboxReplyHandoffService);
  private pushSubscriptionService = inject(InboxPushSubscriptionService);
  private inboxNotificationService = inject(InboxNotificationService);
  protected readonly mailSettingsPath = AdminPath.MAIL_SETTINGS;
  protected readonly mailboxImportPath = AdminPath.MAILBOX_IMPORT;
  protected readonly committeeSettingsPath = AdminSettingsPath.COMMITTEE_SETTINGS;
  protected readonly mailSettingsInboxQueryParams = encodedQueryParams({[StoredValue.TAB]: MailSettingsTab.GMAIL_INBOX}, MAIL_SETTINGS_LINK_QUERY_SPECS);
  protected configuredAliasCount = 0;
  protected readonly pushStatus$ = this.pushSubscriptionService.status$;
  protected readonly faBell = faBell;
  protected readonly faBellSlash = faBellSlash;
  private webSocketClientService = inject(WebSocketClientService);
  private systemConfigService = inject(SystemConfigService);
  private committeeConfigService = inject(CommitteeConfigService);
  private committeeReferenceData: CommitteeReferenceData | null = null;
  protected internalInbox = false;
  private notifierService = inject(NotifierService);
  protected stringUtils = inject(StringUtilsService);
  private router = inject(Router);
  private viewAsService = inject(ViewAsService);
  protected readonly readOnly = !!this.viewAsService.activeMemberSlug();
  private uiActions = inject(UiActionsService);
  private route = inject(ActivatedRoute);
  private urlService = inject(UrlService);
  protected readonly faInbox = faInbox;
  protected readonly faFolder = faFolder;
  protected readonly faPlus = faPlus;
  protected readonly faFileImport = faFileImport;
  protected readonly faBars = faBars;
  protected readonly faBan = faBan;
  protected readonly faPaperPlane = faPaperPlane;
  protected readonly faFileLines = faFileLines;
  protected readonly faPenToSquare = faPenToSquare;
  protected readonly faUpDownLeftRight = faUpDownLeftRight;
  protected readonly faReply = faReply;
  protected readonly faRotateRight = faRotateRight;
  protected readonly faEnvelope = faEnvelope;
  protected readonly faUser = faUser;
  protected readonly faXmark = faXmark;
  protected readonly faGripLines = faGripLines;
  protected readonly faEnvelopeOpen = faEnvelopeOpen;
  protected readonly faTriangleExclamation = faTriangleExclamation;
  protected readonly faTableColumns = faTableColumns;
  protected readonly faTableList = faTableList;
  protected readonly faTrash = faTrash;
  protected readonly faSearch = faSearch;
  protected readonly faFilter = faFilter;
  protected readonly faListCheck = faListCheck;
  protected readonly faCircleCheck = faCircleCheck;
  protected readonly faCircleExclamation = faCircleExclamation;
  protected readonly faSpinner = faSpinner;
  protected readonly faChevronDown = faChevronDown;
  protected readonly faChevronLeft = faChevronLeft;
  protected readonly faChevronRight = faChevronRight;
  protected readonly faReplyAll = faReplyAll;
  protected readonly faShare = faShare;
  protected readonly faArrowDownWideShort = faArrowDownWideShort;
  protected readonly faArrowUpWideShort = faArrowUpWideShort;
  protected readonly faArrowLeft = faArrowLeft;
  protected readonly faExpand = faExpand;
  protected readonly faCompress = faCompress;
  protected readonly faSliders = faSliders;
  protected readonly faUndo = faUndo;
  public messageSortDescending = true;
  protected readonly InboxMessageDirection = InboxMessageDirection;
  protected readonly InboxViewScope = InboxViewScope;
  protected readonly InboxMailboxLabelMode = InboxMailboxLabelMode;
  protected readonly InboxGroupingMode = InboxGroupingMode;
  protected readonly InboxColumnResizeEdge = InboxColumnResizeEdge;
  protected readonly StoredValue = StoredValue;
  protected readonly mailboxLabelTabs: SectionToggleTab[] = [
    {value: InboxMailboxLabelMode.ROLE, label: "Role", icon: faIdBadge},
    {value: InboxMailboxLabelMode.PERSON, label: "Person", icon: faUser}
  ];
  protected readonly groupingTabs: SectionToggleTab[] = [
    {value: InboxGroupingMode.MESSAGES, label: "Messages", icon: faTableList},
    {value: InboxGroupingMode.CONVERSATIONS, label: "Conversations", icon: faLayerGroup}
  ];
  protected readonly InboxReadFilter = InboxReadFilter;
  protected readonly InboxThreadFolder = InboxThreadFolder;
  protected readonly InboxSenderRuleScope = InboxSenderRuleScope;
  protected readonly InboxAddressSearchField = InboxAddressSearchField;
  protected readonly InboxAddressSearchScope = InboxAddressSearchScope;
  protected readonly ButtonDropdownPlacement = ButtonDropdownPlacement;
  protected readonly ResizerOrientation = ResizerOrientation;
  protected readonly ResizerVariant = ResizerVariant;
  protected readonly isInboxGeneralRoleType = isInboxGeneralRoleType;
  public displayMessages: InboxMessage[] = [];
  private cachedFilteredThreads: InboxThread[] = [];
  private filteredThreadsDirty = true;

  private clearSelectedMessages(): void {
    this.selectedMessages = [];
    this.initiallyExpandedMessageId = null;
    this.rebuildDisplayMessages();
  }

  private rebuildDisplayMessages(): void {
    this.displayMessages = [...this.selectedMessages].sort((left, right) => {
      const leftAt = left.receivedAt ?? left.sentAt ?? 0;
      const rightAt = right.receivedAt ?? right.sentAt ?? 0;
      return this.messageSortDescending ? rightAt - leftAt : leftAt - rightAt;
    });
    this.messageRendering.prepare(this.displayMessages);
  }

  toggleMessageSort(): void {
    this.messageSortDescending = !this.messageSortDescending;
    this.rebuildDisplayMessages();
    this.invalidateFilteredThreads();
  }

  onConversationSearchChange(term: string): void {
    this.conversationSearchTerm = term;
    this.selectedThreadIds.clear();
    this.allAvailableSelected = false;
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: encodedQueryParams({[StoredValue.SEARCH]: term.trim() || null}, QUERY_SPECS),
      queryParamsHandling: "merge",
      replaceUrl: true
    });
    if (this.searchDebounceTimer) {
      clearTimeout(this.searchDebounceTimer);
    }
    this.searchDebounceTimer = setTimeout(() => {
      this.searchDebounceTimer = null;
      void this.refresh(false);
    }, 300);
  }

  @HostBinding("class.inbox-filing") get inboxFiling(): boolean {
    return this.fileDragActive;
  }

  @HostBinding("class.inbox-reading")
  get readingOnMobile(): boolean {
    return this.layout.mobile && this.layout.mobileShowDetail;
  }

  private matchingThread(threads: InboxThread[], slugOrId: string, messageId: string | null = null): InboxThread | null {
    return threads.find(thread => (this.threadSlug(thread) === slugOrId || this.threadIdOf(thread) === slugOrId)
      && (!messageId || inboxMessageIdsEqual(thread.sentMessageId, messageId))) ?? null;
  }

  private async sentThreadRequestedInUrl(thread: InboxThread, messages: InboxMessage[], messageId: string | null, offset = 0): Promise<InboxThread | null> {
    const message = inboxMessageMatchingId(messages, messageId);
    if (messageId && (!message || message.direction !== InboxMessageDirection.OUTBOUND || message.autoReply)) {
      return null;
    } else {
      const response = await this.inboxService.listThreads(null, InboxViewScope.ALL_ACCESSIBLE, false, 200, InboxThreadFolder.SENT, offset, message?.subject || thread.subject);
      const requested = this.matchingThread(response.threads, this.threadIdOf(thread), messageId);
      const nextOffset = offset + response.threads.length;
      if (requested) {
        return requested;
      } else if (response.threads.length > 0 && nextOffset < response.totalCount) {
        return this.sentThreadRequestedInUrl(thread, messages, messageId, nextOffset);
      } else {
        return null;
      }
    }
  }

  private queryValue(key: StoredValue): string | null {
    return queryValueFrom(this.route.snapshot.queryParams, key, QUERY_SPECS[key]);
  }

  private async threadRequestedInUrl(): Promise<InboxThread | null> {
    const requestedSlug = this.queryValue(StoredValue.THREAD);
    if (!requestedSlug) {
      return null;
    } else {
      const requestedMessageId = this.viewingSent ? this.queryValue(StoredValue.MESSAGE) : null;
      const alreadyLoaded = this.matchingThread(this.threads, requestedSlug, requestedMessageId);
      if (alreadyLoaded) {
        return alreadyLoaded;
      } else if (this.searching) {
        return null;
      } else {
        try {
          const response = await this.inboxService.getThread(requestedSlug, this.aliases.find(alias => alias.roleType === this.selectedMailboxView)?.roleType ?? null);
          const requested = this.viewingSent
            ? await this.sentThreadRequestedInUrl(response.thread, response.messages, requestedMessageId)
            : response.thread;
          if (!requested) {
            return null;
          } else if (!this.threadBelongsToCurrentView(requested) && this.queryValue(StoredValue.MAILBOX_VIEW)) {
            return null;
          } else {
            if (!this.threadBelongsToCurrentView(requested)) {
              this.selectedMailboxView = this.viewForThread(requested);
              this.filteredThreadsDirty = true;
            }
            if (this.threadBelongsToCurrentView(requested) && !this.matchingThread(this.threads, this.threadIdOf(requested), requestedMessageId)) {
              this.threads = [requested, ...this.threads];
            }
            return this.threadBelongsToCurrentView(requested) ? requested : null;
          }
        } catch (error) {
          this.logger.error("Failed to open thread from URL:", error);
          return null;
        }
      }
    }
  }

  hasMultipleRecipients(message: InboxMessage): boolean {
    return !inboxSendWasSeparateCopies(message)
      && ((message.to?.length ?? 0) + (message.cc?.length ?? 0)) > 1;
  }

  get viewingJunk(): boolean {
    return this.selectedMailboxView === InboxThreadFolder.JUNK;
  }

  get viewingDeleted(): boolean {
    return this.selectedMailboxView === InboxThreadFolder.DELETED;
  }

  private viewForThread(thread: InboxThread): string {
    const folder = thread?.folder;
    if (folder === InboxThreadFolder.DELETED || folder === InboxThreadFolder.JUNK || folder === InboxThreadFolder.SENT || folder === InboxThreadFolder.DRAFTS) {
      return folder;
    } else if (thread.userFolderId) {
      const filed = this.userFolders.find(folder => folder.id === thread.userFolderId);
      return filed ? inboxUserFolderView(filed) : InboxViewScope.FOLDERS;
    } else {
      const alias = this.aliases.find(candidate => candidate.roleType === thread.roleType);
      return alias ? alias.roleType : InboxViewScope.ALL_ACCESSIBLE;
    }
  }

  private threadBelongsToCurrentView(thread: InboxThread): boolean {
    const folder = thread?.folder;
    if (folder === InboxThreadFolder.DELETED) {
      return this.viewingDeleted;
    } else if (folder === InboxThreadFolder.JUNK) {
      return this.viewingJunk;
    } else if (folder === InboxThreadFolder.SENT) {
      return this.viewingSent;
    } else if (folder === InboxThreadFolder.DRAFTS) {
      return this.viewingDrafts;
    } else if (this.viewingSent) {
      return !!thread.sentMessageId;
    } else if (this.viewingDeleted || this.viewingJunk || this.viewingDrafts) {
      return false;
    } else if (this.viewingAllFolders) {
      return !!thread.userFolderId;
    } else if (this.viewingUserFolder) {
      return thread.userFolderId === this.selectedUserFolderId;
    } else if (thread.userFolderId) {
      return false;
    } else {
      const roleType = this.selectedRoleType();
      if (roleType) {
        return thread.roleType === roleType;
      } else if (this.selectedMailboxView === InboxViewScope.ASSIGNED_ROLES) {
        return this.aliases.some(alias => alias.roleType === thread.roleType && !isInboxGeneralRoleType(alias.roleType));
      } else {
        return true;
      }
    }
  }

  get viewingSent(): boolean {
    return this.selectedMailboxView === InboxThreadFolder.SENT;
  }

  get viewingDrafts(): boolean {
    return this.selectedMailboxView === InboxThreadFolder.DRAFTS;
  }

  get selectedUserFolderId(): string | null {
    return inboxUserFolderIdFromView(this.selectedMailboxView, this.userFolders);
  }

  get viewingUserFolder(): boolean {
    return !!this.selectedUserFolderId;
  }

  get viewingAllFolders(): boolean {
    return this.selectedMailboxView === InboxViewScope.FOLDERS;
  }

  get foldersNodeActive(): boolean {
    return this.viewingAllFolders;
  }

  get foldersUnreadCount(): number {
    return this.userFolders.reduce((total, folder) => total + (folder.unreadCount || 0), 0);
  }

  get inboxNavTooltipPlacement(): ButtonDropdownPlacement {
    if (this.layout.panel?.maximised || this.queryValue(StoredValue.MAXIMISE) === "true") {
      return ButtonDropdownPlacement.RIGHT;
    } else {
      return ButtonDropdownPlacement.LEFT;
    }
  }

  get listMailboxUserFolderId(): string | null {
    if (this.viewingAllFolders) {
      return InboxUserFolderQuery.ALL;
    } else {
      return this.selectedUserFolderId;
    }
  }

  threadLocationLabel(thread: InboxThread): string {
    const folderName = thread.userFolderId
      ? this.userFolders.find(folder => folder.id === thread.userFolderId)?.name ?? null
      : null;
    const alias = this.aliases.find(candidate => candidate.roleType === thread.roleType);
    const roleName = alias ? this.aliasDisplayLabel(alias) : this.roleLabel(thread.roleType);
    return inboxThreadLocationLabel(folderName, roleName);
  }

  get canDragThreads(): boolean {
    return !this.readOnly && !this.viewingSent && !this.viewingJunk && !this.viewingDeleted && !this.viewingDrafts;
  }

  get canFileSelectedConversations(): boolean {
    return this.canDragThreads && this.userFolders.length > 0;
  }

  get canMarkSelectedJunk(): boolean {
    return this.canDragThreads && this.canReadJunk;
  }

  get selectionActionItems(): ButtonDropdownItem[] {
    const showFolders = this.canFileSelectedConversations && this.userFolders.some(folder => folder.id !== this.selectedUserFolderId);
    return [
      {id: InboxSelectionAction.MARK_READ, label: "Mark as read", icon: faEnvelopeOpen},
      {id: InboxSelectionAction.MARK_UNREAD, label: "Mark as unread", icon: faEnvelope},
      {id: InboxSelectionAction.NOT_JUNK, label: "Not junk — move to inbox", icon: faInbox, hidden: !this.viewingJunk},
      {id: InboxSelectionAction.JUNK_SENDER, label: "Junk", extraLabel: "and the sender's later mail", icon: faBan, hidden: !this.canMarkSelectedJunk},
      {id: InboxSelectionAction.JUNK_DOMAIN, label: "Junk", extraLabel: "and anything from the sender's domain", icon: faBan, hidden: !this.canMarkSelectedJunk},
      {id: InboxSelectionAction.RESTORE, label: "Restore to inbox", icon: faInbox, hidden: !this.viewingDeleted},
      {id: InboxSelectionAction.MOVE_TO_INBOX, label: "Move to inbox", icon: faInbox, hidden: !(this.viewingUserFolder || this.viewingAllFolders)},
      {id: InboxSelectionAction.CHANGE_ROLE, label: "Change who these belong to", icon: faIdBadge, hidden: !this.memberAdmin},
      {id: InboxSelectionAction.DELETE_DIVIDER, type: ButtonDropdownItemType.DIVIDER},
      {id: InboxSelectionAction.DELETE, label: "Delete", icon: faTrash, danger: true},
      {id: InboxSelectionAction.FOLDER_DIVIDER, type: ButtonDropdownItemType.DIVIDER, hidden: !showFolders},
      {id: InboxSelectionAction.MOVE_TO_FOLDER_HEADER, label: "Move to folder", type: ButtonDropdownItemType.HEADER, hidden: !showFolders},
      ...(showFolders ? this.moveMenuFolderItems() : [])
    ];
  }

  async runSelectionAction(id: string): Promise<void> {
    if (id.startsWith(INBOX_SELECTION_FOLDER_PREFIX)) {
      await this.moveSelectedToUserFolder(id.slice(INBOX_SELECTION_FOLDER_PREFIX.length));
    } else if (id === InboxSelectionAction.MARK_READ) {
      await this.markSelected(false);
    } else if (id === InboxSelectionAction.MARK_UNREAD) {
      await this.markSelected(true);
    } else if (id === InboxSelectionAction.NOT_JUNK) {
      await this.moveSelectedJunk();
    } else if (id === InboxSelectionAction.JUNK_SENDER) {
      await this.markSelectedJunk(InboxSenderRuleScope.ADDRESS);
    } else if (id === InboxSelectionAction.JUNK_DOMAIN) {
      await this.markSelectedJunk(InboxSenderRuleScope.DOMAIN);
    } else if (id === InboxSelectionAction.RESTORE) {
      await this.restoreSelectedDeleted();
    } else if (id === InboxSelectionAction.MOVE_TO_INBOX) {
      await this.moveSelectedToUserFolder(null);
    } else if (id === InboxSelectionAction.CHANGE_ROLE) {
      this.roleChangeTarget = {selection: {threadIds: this.selectedActionIds()}, folderName: null};
    } else if (id === InboxSelectionAction.DELETE) {
      await this.deleteSelected();
    }
  }

  readOnlyFolderItems(): ButtonDropdownItem[] {
    const viewed = this.viewAsService.viewedCookie();
    const name = viewed ? `${viewed.firstName} ${viewed.lastName}` : "another member";
    return [
      {id: InboxFolderAction.READ_ONLY_HEADER, label: `Read-only while viewing as ${name}`, type: ButtonDropdownItemType.HEADER},
      {id: InboxFolderAction.RETURN_TO_PROFILE, label: "Return to my profile", icon: faUser}
    ];
  }

  folderActionItems(folder: InboxUserFolderView): ButtonDropdownItem[] {
    const moveBlocked = folder.holdsHiddenFolders ? "holds folders you can't see" : null;
    const deleteBlocked = moveBlocked ?? (folder.holdsUnreadableMail ? "holds emails you can't read" : null);
    return [
      {id: InboxFolderAction.RENAME, label: "Rename", icon: faPenToSquare},
      {id: InboxFolderAction.NEW_INSIDE, label: "New folder inside", icon: faPlus},
      {id: InboxFolderAction.MOVE, label: "Move folder", icon: faUpDownLeftRight, disabled: !!moveBlocked, extraLabel: moveBlocked},
      {id: InboxFolderAction.CHANGE_ROLE, label: "Change who these emails belong to", icon: faIdBadge, hidden: !this.memberAdmin || !!folder.parentId},
      {id: InboxFolderAction.DELETE_DIVIDER, type: ButtonDropdownItemType.DIVIDER},
      {id: InboxFolderAction.DELETE, label: "Delete folder", icon: faTrash, danger: !deleteBlocked, disabled: !!deleteBlocked, extraLabel: deleteBlocked}
    ];
  }

  onFolderClick(event: Event, folder: InboxUserFolderView, menu: ButtonDropdownComponent): void {
    const view = inboxUserFolderView(folder);
    if (this.selectedMailboxView === view) {
      event.stopPropagation();
      menu.toggleMenu();
    } else {
      this.selectMailboxView(view);
    }
  }

  runFolderAction(action: string, folder: InboxUserFolderView): void {
    if (action === InboxFolderAction.RETURN_TO_PROFILE) {
      this.viewAsService.clear();
    } else if (action === InboxFolderAction.RENAME) {
      this.startRenameFolder(folder);
    } else if (action === InboxFolderAction.NEW_INSIDE) {
      this.startCreateFolder(folder.id);
    } else if (action === InboxFolderAction.MOVE) {
      this.startMoveUserFolder(folder);
    } else if (action === InboxFolderAction.CHANGE_ROLE) {
      this.startFolderRoleChange(folder);
    } else if (action === InboxFolderAction.DELETE) {
      this.startDeleteUserFolder(folder);
    }
  }

  get memberAdmin(): boolean {
    return Boolean(this.memberLoginService.allowMemberAdminEdits());
  }

  startFolderRoleChange(folder: InboxUserFolderView): void {
    this.layout.mobileNavOpen = false;
    this.roleChangeTarget = {selection: {folderId: folder.id}, folderName: folder.name};
  }

  async onThreadRoleChanged(): Promise<void> {
    this.clearThreadSelection();
    await this.refresh(false);
  }

  get canMarkSelectedThreadJunk(): boolean {
    const folder = this.selectedThread?.folder;
    return Boolean(this.selectedThread)
      && !this.readOnly
      && this.canReadJunk
      && folder !== InboxThreadFolder.JUNK
      && folder !== InboxThreadFolder.DELETED
      && folder !== InboxThreadFolder.SENT
      && folder !== InboxThreadFolder.DRAFTS
      && this.selectedThread.lastDirection === InboxMessageDirection.INBOUND;
  }

  get selectedThreadJunkReasons(): string[] {
    return this.selectedThread?.folder === InboxThreadFolder.JUNK ? inboxJunkReasonLabels(this.displayMessages) : [];
  }

  async markSelectedJunk(scope: InboxSenderRuleScope): Promise<void> {
    await this.markThreadIdsJunk(this.selectedActionIds(), scope);
  }

  maximiseConversationFromHeader(event: MouseEvent, panel: MaximisablePanelComponent): void {
    if (!this.layout.mobile && !panel.maximised && (event.target as HTMLElement).classList.contains("inbox-detail-header-backdrop")) {
      panel.toggle();
    }
  }

  async markCurrentThreadJunk(): Promise<void> {
    const ids = this.selectedThread ? [...new Set(this.conversationActionThreads(this.selectedThread).map(thread => this.threadIdOf(thread)))] : [];
    await this.markThreadIdsJunk(ids, InboxSenderRuleScope.ADDRESS);
  }

  private async markThreadIdsJunk(ids: string[], scope: InboxSenderRuleScope): Promise<void> {
    if (ids.length > 0) {
      this.busy = true;
      try {
        const result = await this.inboxService.markThreadsJunk(ids, scope);
        if (this.selectedThreadId && ids.includes(this.selectedThreadId)) {
          this.selectedThread = null;
          this.selectedThreadId = null;
          this.clearSelectedMessages();
          this.syncThreadToUrl(null);
        }
        this.clearThreadSelection();
        await this.refresh(false);
        const remembered = result.remembered.length > 0 ? ` Later mail from ${result.remembered.join(", ")} will go straight to Junk.` : "";
        const refused = result.refused.length > 0 ? ` Not remembered: ${result.refused.join("; ")}.` : "";
        this.notify.success({title: "Junk", message: `${this.stringUtils.pluraliseWithCount(result.moved, "conversation")} moved to Junk.${remembered}${refused}`});
        if (result.remembered.length > 0) {
          await this.offerJunkSweep(result.remembered.map(value => ({scope, value})));
        }
      } catch (error) {
        this.notify.error({title: "Junk", message: (error as Error).message});
        this.logger.error("Failed to mark conversations as junk:", error);
      } finally {
        this.busy = false;
      }
    }
  }

  private async offerJunkSweep(targets: InboxSenderRuleTarget[]): Promise<void> {
    const preview = await this.inboxService.previewJunkSweep(targets);
    if (preview.total > 0) {
      this.junkSweepPreview = preview;
      this.junkSweepPreviewTargets = targets;
    }
  }

  async applyJunkRules(): Promise<void> {
    this.junkSweepRunning = true;
    this.junkSweepReport = null;
    try {
      this.junkSweepReport = await this.inboxService.runJunkSweep(null);
      await this.refresh(false);
    } catch (error) {
      this.notify.error({title: "Junk", message: (error as Error).message});
      this.logger.error("Failed to apply the junk rules:", error);
    } finally {
      this.junkSweepRunning = false;
    }
  }

  get junkSweepReportDetail(): string {
    const report = this.junkSweepReport;
    if (!report) {
      return "";
    } else {
      return report.total > 0
        ? `Moved ${this.stringUtils.pluraliseWithCount(report.total, "conversation")} to Junk (${inboxJunkSweepSenderSummary(report.senders)})`
        : "Nothing in your mailboxes matched";
    }
  }

  showJunkSweep(result: InboxJunkSweepResult): void {
    this.junkSweepResult = result;
    this.junkSweepId = result.sweepId;
    void this.roleMailboxChanged();
  }

  dismissJunkSweepPreview(): void {
    this.junkSweepPreview = null;
    this.junkSweepPreviewTargets = null;
  }
  get junkSweepPreviewDetail(): string {
    const preview = this.junkSweepPreview;
    if (!preview) {
      return "";
    } else {
      return `${this.stringUtils.pluraliseWithCount(preview.total, "conversation")} in your mailboxes ${preview.total === 1 ? "matches" : "match"}: ${inboxJunkSweepSenderSummary(preview.senders)}.`;
    }
  }

  async runJunkSweep(): Promise<void> {
    this.junkSweepRunning = true;
    try {
      const result = await this.inboxService.runJunkSweep(this.junkSweepPreviewTargets);
      this.dismissJunkSweepPreview();
      this.notify.success({title: "Junk", message: `${this.stringUtils.pluraliseWithCount(result.total, "conversation")} moved to Junk: ${inboxJunkSweepSenderSummary(result.senders)}.`});
      if (result.sweepId) {
        this.junkSweepResult = result;
        this.junkSweepId = result.sweepId;
        this.selectMailboxView(InboxThreadFolder.JUNK);
      } else {
        await this.refresh(false);
      }
    } catch (error) {
      this.notify.error({title: "Junk", message: (error as Error).message});
      this.logger.error("Failed to run the junk sweep:", error);
    } finally {
      this.junkSweepRunning = false;
    }
  }

  get junkSweepViewSweptAt(): number | null {
    return this.junkSweepResult?.sweepId === this.junkSweepId ? this.junkSweepResult.sweptAt : (this.threads.find(thread => thread.junkSweep?.id === this.junkSweepId)?.junkSweep?.sweptAt ?? null);
  }

  get junkSweepViewDetail(): string {
    const senders = this.junkSweepResult?.sweepId === this.junkSweepId ? `: ${inboxJunkSweepSenderSummary(this.junkSweepResult.senders)}` : "";
    return this.threadListTotalCount > 0
      ? `Showing the ${this.stringUtils.pluraliseWithCount(this.threadListTotalCount, "conversation")} this sweep moved and that are still in Junk${senders}. Move all back returns each one to where it was.`
      : "Nothing from this sweep is still in Junk.";
  }

  async undoJunkSweep(sweepId: string | null = this.junkSweepId): Promise<void> {
    if (sweepId) {
      this.junkSweepRunning = true;
      try {
        const result = await this.inboxService.undoJunkSweep(sweepId);
        this.junkSweepReport = null;
        this.notify.success({title: "Junk", message: `${this.stringUtils.pluraliseWithCount(result.restored, "conversation")} moved back to where ${result.restored === 1 ? "it was" : "they were"}. Your Junk rules are unchanged.`});
        this.showAllJunk();
      } catch (error) {
        this.notify.error({title: "Junk", message: (error as Error).message});
        this.logger.error("Failed to undo the junk sweep:", error);
      } finally {
        this.junkSweepRunning = false;
      }
    }
  }

  showAllJunk(): void {
    this.junkSweepId = null;
    this.junkSweepResult = null;
    void this.roleMailboxChanged();
  }

  get selectedThreadSweptAt(): number | null {
    return this.selectedThread?.folder === InboxThreadFolder.JUNK ? (this.selectedThread.junkSweep?.sweptAt ?? null) : null;
  }

  private moveMenuFolderItems(): ButtonDropdownItem[] {
    return inboxFolderTreeRows(this.userFolders, this.moveMenuExpandedIds).map(row => {
      const current = row.folder.id === this.selectedUserFolderId;
      return {
        id: `${INBOX_SELECTION_FOLDER_PREFIX}${row.folder.id}`,
        label: row.folder.name,
        icon: faFolder,
        depth: row.depth,
        expandable: row.hasChildren,
        expanded: row.expanded,
        selected: current,
        highlighted: row.folder.id === this.moveMenuFolderId,
        action: row.folder.id === this.moveMenuFolderId && !current ? {label: "Move here", icon: faFileImport} : null
      };
    });
  }

  resetMoveMenuFolders(): void {
    const topLevel = inboxFolderTreeRows(this.userFolders, new Set<string>()).map(row => row.folder.id);
    const current = this.selectedUserFolderId;
    this.moveMenuFolderId = null;
    this.moveMenuExpandedIds = new Set([...(topLevel.length === 1 ? topLevel : []), ...(current ? inboxFolderAncestorIds(current, this.userFolders) : [])]);
  }

  toggleMoveMenuFolder(itemId: string): void {
    this.moveMenuExpandedIds = this.withToggled(this.moveMenuExpandedIds, itemId.slice(INBOX_SELECTION_FOLDER_PREFIX.length));
  }

  openMoveMenuFolder(itemId: string): void {
    const folderId = itemId.slice(INBOX_SELECTION_FOLDER_PREFIX.length);
    this.moveMenuExpandedIds = folderId === this.moveMenuFolderId
      ? this.withToggled(this.moveMenuExpandedIds, folderId)
      : new Set([...this.moveMenuExpandedIds, folderId]);
    this.moveMenuFolderId = folderId;
  }

  private withToggled(ids: Set<string>, id: string): Set<string> {
    return new Set(ids.has(id) ? [...ids].filter(item => item !== id) : [...ids, id]);
  }

  get selectedUserFolderChildren(): InboxUserFolderView[] {
    const parentId = this.selectedUserFolderId;
    return this.userFolders.filter(folder => (folder.parentId ?? null) === parentId).sort(compareInboxFolderNames);
  }

  get mailboxMenuFolders(): InboxUserFolderView[] {
    const current = this.selectedUserFolderId;
    const open = current ? [current, ...inboxFolderAncestorIds(current, this.userFolders)] : [];
    return inboxFolderTreeRows(this.userFolders, new Set(open)).map(row => row.folder);
  }

  userFolderPathLabel(folder: InboxUserFolderView): string {
    return inboxFolderPath(folder, this.userFolders, " / ");
  }

  get showSubfolders(): boolean {
    return !!this.selectedUserFolderId && !this.searching && this.selectedUserFolderChildren.length > 0;
  }

  openUserFolder(folder: InboxUserFolderView): void {
    this.expandUserFolderAncestors(folder.id);
    this.selectMailboxView(inboxUserFolderView(folder));
  }

  get userFolderRows(): InboxFolderTreeRow[] {
    return inboxFolderTreeRows(this.userFolders, this.expandedFolderIds);
  }

  private get newFolderParent(): InboxUserFolderView | null {
    return this.creatingFolder ? this.userFolders.find(folder => folder.id === this.newFolderParentId) || null : null;
  }

  get newFolderAnchorId(): string | null {
    const parent = this.newFolderParent;
    const rows = this.userFolderRows;
    const parentIndex = parent ? rows.findIndex(row => row.folder.id === parent.id) : -1;
    if (parentIndex < 0) {
      return null;
    } else {
      const parentDepth = rows[parentIndex].depth;
      const subtreeLength = rows.slice(parentIndex + 1).findIndex(row => row.depth <= parentDepth);
      const lastIndex = subtreeLength < 0 ? rows.length - 1 : parentIndex + subtreeLength;
      return rows[lastIndex].folder.id;
    }
  }

  get newFolderDepth(): number {
    const parent = this.newFolderParent;
    const parentRow = parent ? this.userFolderRows.find(row => row.folder.id === parent.id) : null;
    return parentRow ? parentRow.depth + 1 : 0;
  }

  toggleUserFolderExpanded(folderId: string): void {
    this.expandedFolderIds = this.withToggled(this.expandedFolderIds, folderId);
  }

  private expandUserFolderAncestors(folderId: string | null): void {
    if (folderId) {
      this.expandedFolderIds = new Set([...this.expandedFolderIds, ...inboxFolderAncestorIds(folderId, this.userFolders)]);
    }
  }

  private expandSelectedUserFolder(): void {
    const folderId = this.selectedUserFolderId;
    if (folderId) {
      this.expandUserFolderAncestors(folderId);
      this.expandedFolderIds = new Set([...this.expandedFolderIds, folderId]);
    }
  }

  openDraft(draft: EmailCompositionSummary): void {
    void this.router.navigate(["/" + AdminPath.EMAIL_COMPOSER], {queryParams: encodedQueryParams({[StoredValue.DRAFT_ID]: draft.id}, QUERY_SPECS)});
  }

  protected async loadDrafts(): Promise<void> {
    try {
      this.drafts = (await this.emailCompositionsService.listSummaries(EmailCompositionStatus.Draft)).sort((first, second) => second.savedAt - first.savedAt);
    } catch (error) {
      this.logger.warn("loadDrafts failed", error);
      this.drafts = [];
    }
  }

  private async loadUserFolders(): Promise<void> {
    const firstLoad = this.userFolders.length === 0;
    try {
      this.userFolders = (await this.inboxService.listFolders()).folders.filter(folder => !inboxFolderMovedToTrash(folder.name));
      if (firstLoad) {
        this.expandSelectedUserFolder();
      } else {
        this.expandUserFolderAncestors(this.selectedUserFolderId);
      }
    } catch (error) {
      this.logger.warn("loadUserFolders failed", error);
      this.userFolders = [];
    }
  }

  startCreateFolder(parentId: string | null = null): void {
    this.creatingFolder = true;
    this.newFolderParentId = parentId;
    this.newFolderName = "";
    this.foldersNodeExpanded = true;
    if (parentId) {
      this.expandedFolderIds = new Set([...this.expandedFolderIds, parentId]);
    }
  }

  cancelCreateFolder(): void {
    this.creatingFolder = false;
    this.newFolderName = "";
  }

  async createUserFolder(): Promise<void> {
    const name = this.newFolderName.trim();
    if (name && !this.busy) {
      this.busy = true;
      try {
        const parentId = this.newFolderParent?.id ?? null;
        const created = await this.inboxService.createFolder(name, parentId);
        this.userFolders = [...this.userFolders, created];
        this.expandUserFolderAncestors(created.id);
        this.cancelCreateFolder();
        this.selectMailboxView(inboxUserFolderView(created));
      } catch (error) {
        this.notify.error({title: "Create folder", message: (error as Error).message});
      } finally {
        this.busy = false;
      }
    }
  }

  startMoveUserFolder(folder: InboxUserFolderView): void {
    this.cancelRenameFolder();
    this.folderPendingDeleteId = null;
    this.folderFailure = null;
    this.folderPendingMoveId = folder.id;
  }

  cancelMoveUserFolder(): void {
    this.folderPendingMoveId = null;
  }

  moveTargetRows(folder: InboxUserFolderView): InboxFolderTreeRow[] {
    const excluded = [folder.id, folder.parentId, ...inboxFolderDescendantIds(folder.id, this.userFolders)];
    return inboxFolderTreeRows(this.userFolders, new Set(this.userFolders.map(item => item.id)))
      .filter(row => !excluded.includes(row.folder.id));
  }

  moveTargetLabel(row: InboxFolderTreeRow): string {
    return "\u00a0\u00a0".repeat(row.depth) + row.folder.name;
  }

  async moveUserFolder(folder: InboxUserFolderView, target: string): Promise<void> {
    this.busy = true;
    try {
      await this.inboxService.moveFolder(folder.id, target === FOLDER_TOP_LEVEL ? null : target);
      this.folderPendingMoveId = null;
      await this.loadUserFolders();
      this.expandUserFolderAncestors(folder.id);
    } catch (error) {
      this.folderPendingMoveId = null;
      this.folderFailure = {folderId: folder.id, title: `${folder.name} was not moved`, message: extractErrorMessage(error)};
    } finally {
      this.busy = false;
    }
  }

  startDeleteUserFolder(folder: InboxUserFolderView): void {
    this.cancelRenameFolder();
    this.folderPendingMoveId = null;
    this.folderFailure = null;
    this.folderPendingDeleteId = folder.id;
  }

  cancelDeleteUserFolder(): void {
    this.folderPendingDeleteId = null;
  }

  async confirmDeleteUserFolder(folder: InboxUserFolderView, contents: InboxFolderDeleteContents): Promise<void> {
    this.busy = true;
    try {
      await this.inboxService.deleteFolder(folder.id, contents);
      const removedIds = [folder.id, ...inboxFolderDescendantIds(folder.id, this.userFolders)];
      this.userFolders = this.userFolders.filter(item => !removedIds.includes(item.id));
      this.folderPendingDeleteId = null;
      if (removedIds.includes(this.selectedUserFolderId)) {
        this.selectMailboxView(contents === InboxFolderDeleteContents.DELETED ? InboxThreadFolder.DELETED : InboxViewScope.ALL_ACCESSIBLE);
      } else {
        await this.refresh(false);
      }
    } catch (error) {
      this.folderPendingDeleteId = null;
      this.folderFailure = {folderId: folder.id, title: `${folder.name} was not deleted`, message: extractErrorMessage(error)};
    } finally {
      this.busy = false;
    }
  }

  startRenameFolder(folder: InboxUserFolderView): void {
    this.renamingFolderId = folder.id;
    this.renameFolderName = folder.name;
    this.creatingFolder = false;
    this.folderPendingDeleteId = null;
  }

  cancelRenameFolder(): void {
    this.renamingFolderId = null;
    this.renameFolderName = "";
  }

  async saveRenameFolder(): Promise<void> {
    const folderId = this.renamingFolderId;
    const name = this.renameFolderName.trim();
    if (!folderId) {
      this.cancelRenameFolder();
    } else if (!name) {
      this.cancelRenameFolder();
    } else {
      const current = this.userFolders.find(folder => folder.id === folderId);
      if (current && current.name === name) {
        this.cancelRenameFolder();
      } else {
        this.busy = true;
        try {
          const updated = await this.inboxService.renameFolder(folderId, name);
          this.userFolders = this.userFolders.map(folder => folder.id === folderId ? {...folder, name: updated.name, slug: updated.slug} : folder);
          if (this.selectedUserFolderId === folderId) {
            this.selectedMailboxView = inboxUserFolderView(updated);
          }
          this.cancelRenameFolder();
        } catch (error) {
          this.notify.error({title: "Rename folder", message: (error as Error).message});
        } finally {
          this.busy = false;
        }
      }
    }
  }

  onFoldersParentDragOver(event: DragEvent): void {
    event.preventDefault();
    this.foldersNodeExpanded = true;
  }

  onFolderDragOver(event: DragEvent, view: string): void {
    event.preventDefault();
    if (event.dataTransfer) {
      event.dataTransfer.dropEffect = "move";
    }
    this.dropTargetView = view;
  }

  onFolderDragLeave(event: DragEvent, view: string): void {
    const current = event.currentTarget instanceof Node ? event.currentTarget : null;
    const related = event.relatedTarget instanceof Node ? event.relatedTarget : null;
    if (!(current && related && current.contains(related)) && this.dropTargetView === view) {
      this.dropTargetView = null;
    }
  }

  async onFolderDrop(event: DragEvent, userFolderId: string | null): Promise<void> {
    event.preventDefault();
    this.dropTargetView = null;
    const threadIds = this.droppedThreadIds(event);
    if (threadIds) {
      await this.fileThreadsToFolder(threadIds, userFolderId);
    }
  }

  async onDeletedDrop(event: DragEvent): Promise<void> {
    event.preventDefault();
    this.dropTargetView = null;
    const threadIds = this.droppedThreadIds(event);
    if (threadIds) {
      await this.moveDroppedThreadsToDeleted(threadIds);
    }
  }

  async onJunkDrop(event: DragEvent): Promise<void> {
    event.preventDefault();
    this.dropTargetView = null;
    const threadIds = this.droppedThreadIds(event);
    if (threadIds) {
      await this.markThreadIdsJunk(this.expandThreadIdsForAction(threadIds), InboxSenderRuleScope.ADDRESS);
    }
  }

  private droppedThreadIds(event: DragEvent): string[] | null {
    const raw = event.dataTransfer?.getData("text/plain") || "[]";
    try {
      const parsed = JSON.parse(raw);
      return isArray(parsed) ? parsed.filter(id => isString(id)) : [];
    } catch (error) {
      this.logger.warn("Folder drop ignored", error);
      return null;
    }
  }

  private async fileThreadsToFolder(threadIds: string[], userFolderId: string | null): Promise<void> {
    await this.moveToUserFolder(this.expandThreadIdsForAction(threadIds), userFolderId);
  }

  private async moveToUserFolder(ids: string[], userFolderId: string | null): Promise<void> {
    if (ids.length > 0) {
      this.busy = true;
      this.showLastMove(null);
      const known = this.threads.filter(thread => ids.includes(this.threadIdOf(thread)))
        .map(thread => ({threadId: this.threadIdOf(thread), userFolderId: thread.userFolderId ?? null}));
      try {
        await this.inboxService.moveThreadsToFolder(ids, userFolderId);
        this.clearThreadSelection();
        await this.refresh(false);
        const folder = this.userFolders.find(item => item.id === userFolderId) ?? null;
        this.showLastMove({
          title: `${this.stringUtils.pluraliseWithCount(ids.length, "conversation")} moved`,
          destination: folder ? this.userFolderPathLabel(folder) : "Inbox",
          folder,
          previous: ids.every(id => known.some(item => item.threadId === id)) ? known : []
        });
      } catch (error) {
        this.notify.error({title: "Move to folder", message: (error as Error).message});
        this.logger.error("Failed to move conversations to a folder:", error);
      } finally {
        this.busy = false;
      }
    }
  }

  async undoLastMove(): Promise<void> {
    const previous = this.lastMove?.previous ?? [];
    this.busy = true;
    try {
      const results = await Promise.all(uniq(previous.map(item => item.userFolderId)).map(userFolderId =>
        this.inboxService.moveThreadsToFolder(previous.filter(item => item.userFolderId === userFolderId).map(item => item.threadId), userFolderId)));
      const notPutBack = previous.length - sumBy(results, result => result.matched);
      this.showLastMove(null);
      this.clearThreadSelection();
      await this.refresh(false);
      if (notPutBack > 0) {
        throw new Error(`${this.stringUtils.pluraliseWithCount(notPutBack, "conversation")} could not be put back`);
      }
      this.notify.success({title: "Inbox", message: `${this.stringUtils.pluraliseWithCount(previous.length, "conversation")} put back`});
    } catch (error) {
      this.notify.error({title: "Undo move", message: (error as Error).message});
    } finally {
      this.busy = false;
    }
  }

  private async moveDroppedThreadsToDeleted(threadIds: string[]): Promise<void> {
    const ids = this.expandThreadIdsForAction(threadIds);
    if (ids.length > 0) {
      this.busy = true;
      try {
        const {failed} = await this.deleteThreadIds(ids);
        if (failed.length > 0) {
          throw new Error("Could not move every conversation to Deleted");
        }
        this.clearThreadSelection();
        await this.refresh(false);
        this.notify.success({title: "Inbox", message: `${this.stringUtils.pluraliseWithCount(ids.length, "conversation")} moved to Deleted`});
      } catch (error) {
        await this.refresh(false);
        this.notify.error({title: "Delete", message: (error as Error).message});
      } finally {
        this.busy = false;
      }
    }
  }

  get inboxNodeActive(): boolean {
    return this.selectedMailboxView === InboxViewScope.ALL_ACCESSIBLE;
  }

  selectAllFoldersView(): void {
    this.foldersNodeExpanded = true;
    this.selectMailboxView(InboxViewScope.FOLDERS);
  }

  selectMailboxView(view: string, selectFirstThread = false): void {
    if (view !== InboxThreadFolder.JUNK) {
      this.junkSweepId = null;
      this.junkSweepResult = null;
      this.junkSweepReport = null;
    }
    const changed = view !== this.selectedMailboxView;
    if (changed) {
      this.clearThreadSelection();
      this.folderPendingDeleteId = null;
      this.cancelRenameFolder();
    }
    this.selectedMailboxView = view;
    if (changed) {
      this.expandSelectedUserFolder();
    }
    this.keyboardRegion = InboxKeyboardRegion.FOLDERS;
    if (this.viewingAllFolders || this.viewingUserFolder) {
      this.foldersNodeExpanded = true;
    }
    this.layout.mobileNavOpen = false;
    if (this.layout.mobile) {
      this.layout.mobileShowDetail = false;
    }
    void this.roleMailboxChanged().then(() => {
      if (selectFirstThread) {
        this.openFirstThreadInList();
      }
    });
  }

  showLastMove(move: InboxThreadMove | null): void {
    this.lastMove = move;
    this.layout.scheduleFitShellToWindow();
  }

  get selectedMailboxNotConnected(): boolean {
    const alias = this.selectedAlias();
    return !!alias && !this.internalInbox && !alias.mailboxConnection?.hasRefreshToken;
  }

  public aliases: InboxAliasConfigView[] = [];
  public canReadJunk = false;
  public junkUnreadCount = 0;
  public junkSweepPreview: InboxJunkSweepPreview | null = null;
  private junkSweepPreviewTargets: InboxSenderRuleTarget[] | null = null;
  public junkSweepId: string | null = null;
  public junkSweepResult: InboxJunkSweepResult | null = null;
  public junkSweepReport: InboxJunkSweepResult | null = null;
  public senderContextMenu: InboxSenderContextMenu | null = null;
  private toFindItemsKey = "";
  private toFindItems: ButtonDropdownItem[] = [];
  public junkSweepRunning = false;
  private _threads: InboxThread[] = [];
  public get threads(): InboxThread[] {
    return this._threads;
  }
  public set threads(value: InboxThread[]) {
    this._threads = value ?? [];
    this.conversations.index(this._threads);
    this.invalidateFilteredThreads();
  }
  public conversationSearchTerm = "";
  public readFilter: InboxReadFilter = InboxReadFilter.ALL;
  public selectedThreadIds = new Set<string>();
  private keyboardSelectionAnchorIndex: number | null = null;
  public threadListUnreadCount = 0;
  public threadListTotalCount = 0;
  public drafts: EmailCompositionSummary[] = [];
  private emailCompositionsService = inject(EmailCompositionsService);
  private memberLoginService = inject(MemberLoginService);
  public selectedThread: InboxThread | null = null;
  public selectedThreadId: string | null = null;
  protected initiallyExpandedMessageId: string | null = null;
  public selectedMessages: InboxMessage[] = [];
  public loadingThread = false;
  public selectedMailboxView: string = InboxViewScope.ALL_ACCESSIBLE;
  private keyboardRegion: InboxKeyboardRegion = InboxKeyboardRegion.MESSAGES;
  public userFolders: InboxUserFolderView[] = [];
  public expandedFolderIds = new Set<string>();
  private moveMenuExpandedIds = new Set<string>();
  private moveMenuFolderId: string | null = null;
  public foldersNodeExpanded = true;
  public creatingFolder = false;
  public newFolderName = "";
  public renamingFolderId: string | null = null;
  public folderPendingMoveId: string | null = null;
  public newFolderParentId: string | null = null;
  protected readonly FOLDER_TOP_LEVEL = FOLDER_TOP_LEVEL;
  public renameFolderName = "";
  public folderPendingDeleteId: string | null = null;
  public folderFailure: InboxFolderFailure | null = null;
  public lastMove: InboxThreadMove | null = null;
  public roleChangeTarget: InboxThreadRoleChangeTarget | null = null;
  public dropTargetView: string | null = null;
  protected readonly inboxUserFolderView = inboxUserFolderView;
  protected readonly InboxFolderDeleteContents = InboxFolderDeleteContents;
  public busy = false;
  public deletingSelected = false;
  public selectingAllConversations = false;
  public allAvailableSelected = false;
  public loadedOnce = false;
  public notify: AlertInstance;
  public notifyTarget: AlertTarget = {};
  public pendingDelete: InboxPendingDelete | null = null;
  public mailboxLabelMode: InboxMailboxLabelMode = InboxMailboxLabelMode.ROLE;
  private searchDebounceTimer: ReturnType<typeof setTimeout> | null = null;
  public sentFocusMessageId: string | null = null;
  public unreadTotal = 0;
  public unreadByRole = new Map<string, number>();
  public inboxNodeExpanded = true;
  @ViewChild("inboxLayout") set inboxLayout(ref: ElementRef<HTMLElement> | null) {
    this.layout.attachLayout(ref);
    this.layout.observeLayoutSize();
  }

  @ViewChild("newFolderNameInput") set newFolderNameInput(ref: ElementRef<HTMLInputElement> | null) {
    if (ref) {
      ref.nativeElement.focus();
    }
  }

  @ViewChild("renameFolderInput") set renameFolderInput(ref: ElementRef<HTMLInputElement> | null) {
    if (ref) {
      ref.nativeElement.focus();
      ref.nativeElement.select();
    }
  }

  @ViewChild("inboxShell") set inboxShell(ref: ElementRef<HTMLElement> | null) {
    this.layout.attachShell(ref);
    this.layout.observeLayoutSize();
    this.layout.scheduleFitShellToWindow();
  }

  @ViewChild("panel") set panel(ref: MaximisablePanelComponent | null) {
    this.layout.panel = ref;
  }
  private static readonly DELETE_UNDO_MS = 6000;
  private static readonly THREAD_PAGE_SIZE = 50;
  private static readonly SENDER_MENU_WIDTH = 300;
  private static readonly SENDER_MENU_HEIGHT = 260;
  private static readonly SWIPE_THRESHOLD_PX = 72;
  private readingMaximisedPanel = false;
  private listScrollTop = 0;
  private touchStartX = 0;
  private touchStartY = 0;
  private suppressThreadClick = false;
  private suppressCheckboxClick = false;
  protected rangeSelectActive = false;
  private rangeSelectAnchorIndex: number | null = null;
  private rangeSelectAdditive = false;
  private rangeSelectStartX = 0;
  private rangeSelectStartY = 0;
  private rangeSelectLastIndex: number | null = null;
  private rangeSelectCleanup: (() => void) | null = null;
  private rangeSelectPointerId: number | null = null;
  private rangeSelectAllowFile = false;
  private rangeSelectPreferFile = false;
  private rangeSelectFileIds: string[] = [];
  private fileDragActive = false;
  private fileDropOverFolder = false;
  private fileDropFolderId: string | null = null;
  private fileDragGhost: HTMLElement | null = null;
  private static readonly RANGE_SELECT_THRESHOLD_PX = 6;
  private static readonly FILE_DRAG_THRESHOLD_PX = 8;

  private subscriptions: Subscription[] = [];
  private openThreadRequestId = 0;
  private refreshRequestId = 0;
  private mailboxViewInitialised = false;

  @HostListener("window:resize")
  onResize(): void {
    this.layout.updateMobile();
    this.layout.fitShellToWindow();
  }

  @HostListener("window:keydown", ["$event"])
  onWindowKeydown(event: KeyboardEvent): void {
    if (event.key === "Escape" && this.senderContextMenu) {
      event.preventDefault();
      this.closeSenderContextMenu();
    } else if (event.key === "Escape" && this.renamingFolderId) {
      event.preventDefault();
      this.cancelRenameFolder();
    } else if (event.key === "Escape" && this.folderPendingDeleteId) {
      event.preventDefault();
      this.cancelDeleteUserFolder();
    } else if (event.key === "Escape" && this.selectedThreadIds.size > 0) {
      event.preventDefault();
      this.clearThreadSelection();
    } else if ((event.key === "Delete" || event.key === "Backspace") && this.canHandleMailboxShortcut(event)) {
      this.onThreadListKeydown(event);
    } else if ((event.key === "ArrowDown" || event.key === "ArrowUp") && this.canHandleMailboxShortcut(event, this.keyboardRegion === InboxKeyboardRegion.FOLDERS)) {
      if (this.keyboardRegion === InboxKeyboardRegion.FOLDERS) {
        this.onFolderNavKeydown(event);
      } else {
        this.onThreadListKeydown(event);
      }
    }
  }

  async ngOnInit(): Promise<void> {
    this.notify = this.notifierService.createAlertInstance(this.notifyTarget);
    this.subscriptions.push(this.systemConfigService.events().subscribe(config =>
      this.internalInbox = config?.inbox?.provider === InboxReaderProvider.CLOUDFLARE_INGRESS));
    this.subscriptions.push(this.inboxNotificationService.total$.subscribe(total => this.unreadTotal = total));
    this.subscriptions.push(this.committeeConfigService.committeeReferenceDataEvents().subscribe(data => this.committeeReferenceData = data));
    this.subscriptions.push(this.inboxNotificationService.breakdown$.subscribe(rows =>
      this.unreadByRole = new Map(rows.map(row => [row.roleType, row.unreadCount]))));
    this.layout.updateMobile();
    this.layout.restoreLayout();
    await this.refresh();
    this.layout.scheduleFitShellToWindow();
    await this.pushSubscriptionService.refresh();
    await this.webSocketClientService.connect();
    this.subscriptions.push(this.webSocketClientService.receiveMessages<InboxNewMessageEvent>(MessageType.INBOX_NEW_MESSAGE)
      .subscribe(event => this.handleNewMessageEvent(event)));
    this.subscriptions.push(this.webSocketClientService.receiveMessages<InboxNewMessageEvent>(MessageType.INBOX_THREAD_UPDATED)
      .subscribe(event => this.handleNewMessageEvent(event)));
  }

  async enableBrowserNotifications(): Promise<void> {
    this.busy = true;
    try {
      await this.pushSubscriptionService.enable();
      this.notify.success({title: "Notifications", message: "Browser notifications enabled for new inbox messages"});
    } catch (error) {
      this.notify.error({title: "Notifications", message: (error as Error).message});
    } finally {
      this.busy = false;
    }
  }

  async disableBrowserNotifications(): Promise<void> {
    this.busy = true;
    try {
      await this.pushSubscriptionService.disable();
      this.notify.success({title: "Notifications", message: "Browser notifications turned off"});
    } catch (error) {
      this.notify.error({title: "Notifications", message: (error as Error).message});
    } finally {
      this.busy = false;
    }
  }

  ngOnDestroy(): void {
    this.subscriptions.forEach(subscription => subscription.unsubscribe());
    if (this.searchDebounceTimer) {
      clearTimeout(this.searchDebounceTimer);
    }
    this.dismissPendingDelete();
    this.stopRangeSelect(false);
  }

  selectThread(thread: InboxThread, event?: MouseEvent): void {
    if (this.suppressThreadClick) {
      this.suppressThreadClick = false;
    } else {
      if (this.layout.mobile) {
        this.layout.mobileShowDetail = true;
        this.layout.mobileFiltersOpen = false;
        this.layout.compactDetailHeader = false;
      }
      const index = this.filteredThreads.findIndex(candidate => this.threadRowKey(candidate) === this.threadRowKey(thread));
      if (event?.shiftKey && index >= 0) {
        const anchor = this.keyboardSelectionAnchorIndex ?? index;
        this.selectThreadRange(anchor, index);
        this.keyboardSelectionAnchorIndex = anchor;
      } else if (event?.metaKey || event?.ctrlKey) {
        this.toggleThreadSelection(thread);
        this.keyboardSelectionAnchorIndex = index >= 0 ? index : this.keyboardSelectionAnchorIndex;
      } else if (!(this.conversationSelected(thread) && this.selectedConversationCount > 1)) {
        this.selectedThreadIds.clear();
        this.allAvailableSelected = false;
        this.selectedThreadIds.add(this.threadRowKey(thread));
        this.keyboardSelectionAnchorIndex = index >= 0 ? index : null;
      }
      this.keyboardRegion = InboxKeyboardRegion.MESSAGES;
      void this.openThread(thread);
      this.focusThreadList();
    }
  }

  backToList(): void {
    if (this.readingMaximisedPanel && this.layout.panel?.maximised) {
      this.layout.panel.toggle();
    }
    this.readingMaximisedPanel = false;
    this.layout.mobileShowDetail = false;
    this.layout.compactDetailHeader = false;
    if (!isUndefined(window)) {
      window.requestAnimationFrame(() => {
        const list = window.document.querySelector<HTMLElement>(".inbox-thread-list");
        if (list) {
          list.scrollTop = this.listScrollTop;
        }
      });
    }
  }

  rememberListPosition(event: Event): void {
    this.listScrollTop = (event.target as HTMLElement).scrollTop;
  }

  private currentConversationIndex(): number {
    return this.filteredThreads.findIndex(thread => this.threadRowActive(thread));
  }

  hasAdjacentConversation(offset: number): boolean {
    const index = this.currentConversationIndex();
    return index >= 0 && Boolean(this.filteredThreads[index + offset]);
  }

  openAdjacentConversation(offset: number): void {
    const thread = this.filteredThreads[this.currentConversationIndex() + offset];
    if (thread) {
      this.layout.compactDetailHeader = false;
      void this.openThread(thread);
    }
  }

  nextUnreadConversation(): InboxThread | null {
    const list = this.filteredThreads;
    const currentIndex = this.currentConversationIndex();
    return [...list.slice(currentIndex + 1), ...list.slice(0, Math.max(0, currentIndex + 1))]
      .find(thread => this.conversationUnread(thread)) ?? null;
  }

  openNextUnread(): void {
    const thread = this.nextUnreadConversation();
    if (thread) {
      this.layout.compactDetailHeader = false;
      void this.openThread(thread);
    }
  }

  latestActionMessage(): InboxMessage | null {
    return this.selectedMessages.reduce<InboxMessage | null>((latest, message) => {
      if (!latest) {
        return message;
      }
      const latestAt = latest.receivedAt ?? latest.sentAt ?? 0;
      const messageAt = message.receivedAt ?? message.sentAt ?? 0;
      return messageAt > latestAt ? message : latest;
    }, null);
  }

  onThreadRowPointerDown(event: PointerEvent, thread: InboxThread): void {
    if (event.pointerType !== "touch" && event.button === 0 && !(event.target as HTMLElement).closest("input, button, a, .inbox-col-resize")) {
      const index = this.filteredThreads.findIndex(candidate => this.threadRowKey(candidate) === this.threadRowKey(thread));
      if (index >= 0) {
        const row = (event.currentTarget as HTMLElement);
        if (row.setPointerCapture) {
          row.setPointerCapture(event.pointerId);
        }
        event.preventDefault();
        this.beginRowGesture(event, index, thread, this.canDragThreads);
      }
    }
  }

  onThreadCheckboxPointerDown(event: PointerEvent, thread: InboxThread): void {
    if (event.pointerType !== "touch" && event.button === 0) {
      event.stopPropagation();
      const index = this.filteredThreads.findIndex(candidate => this.threadRowKey(candidate) === this.threadRowKey(thread));
      if (index >= 0) {
        this.beginRowGesture(event, index, thread, false);
      }
    }
  }

  onThreadCheckboxClick(event: MouseEvent, thread: InboxThread): void {
    if (this.suppressCheckboxClick) {
      this.suppressCheckboxClick = false;
    } else {
      this.toggleThreadSelection(thread);
      this.keyboardSelectionAnchorIndex = this.filteredThreads.findIndex(candidate => this.threadRowKey(candidate) === this.threadRowKey(thread));
    }
  }

  private beginRowGesture(event: PointerEvent, index: number, thread: InboxThread, allowFileDrag: boolean): void {
    this.stopRangeSelect(false);
    this.rangeSelectAnchorIndex = index;
    this.rangeSelectAdditive = event.shiftKey || event.metaKey || event.ctrlKey;
    this.rangeSelectActive = false;
    this.rangeSelectStartX = event.clientX;
    this.rangeSelectStartY = event.clientY;
    this.rangeSelectLastIndex = index;
    this.rangeSelectAllowFile = allowFileDrag;
    this.rangeSelectPointerId = event.pointerId;
    const gestureIds = [...new Set(this.conversationActionThreads(thread).map(item => this.threadIdOf(item)))];
    const selected = this.selectedActionIds();
    this.rangeSelectPreferFile = allowFileDrag && this.conversationSelected(thread) && selected.length > 0 && !this.rangeSelectAdditive;
    this.rangeSelectFileIds = this.rangeSelectPreferFile
      ? [...new Set([...selected, ...gestureIds])]
      : gestureIds;
    this.fileDragActive = false;
    this.fileDropOverFolder = false;
    this.ngZone.runOutsideAngular(() => {
      const move = (moveEvent: PointerEvent) => {
        if (moveEvent.pointerId === this.rangeSelectPointerId) {
          this.onRangeSelectMove(moveEvent);
        }
      };
      const up = (upEvent: PointerEvent) => {
        if (upEvent.pointerId === this.rangeSelectPointerId) {
          this.ngZone.run(() => {
            this.updateFileDropAtPoint(upEvent.clientX, upEvent.clientY);
            this.stopRangeSelect(true);
          });
        }
      };
      const cancel = (cancelEvent: PointerEvent) => {
        if (cancelEvent.pointerId === this.rangeSelectPointerId) {
          this.ngZone.run(() => this.stopRangeSelect(false));
        }
      };
      document.addEventListener("pointermove", move, true);
      document.addEventListener("pointerup", up, true);
      document.addEventListener("pointercancel", cancel, true);
      this.rangeSelectCleanup = () => {
        document.removeEventListener("pointermove", move, true);
        document.removeEventListener("pointerup", up, true);
        document.removeEventListener("pointercancel", cancel, true);
      };
    });
  }

  private onRangeSelectMove(event: PointerEvent): void {
    if (this.rangeSelectAnchorIndex === null) {
    } else if (this.fileDragActive) {
      this.positionFileDragGhost(event.clientX, event.clientY);
      this.updateFileDropAtPoint(event.clientX, event.clientY);
    } else {
      const index = this.threadIndexAtPoint(event.clientX, event.clientY);
      const dy = event.clientY - this.rangeSelectStartY;
      const distance = Math.hypot(event.clientX - this.rangeSelectStartX, dy);
      const overNav = this.pointerOverFolderNav(event.clientX, event.clientY);
      const pastFileThreshold = distance >= InboxComponent.FILE_DRAG_THRESHOLD_PX;
      const rangeMode = !this.rangeSelectPreferFile && !overNav;
      const crossedRow = index >= 0 && index !== this.rangeSelectAnchorIndex
        && Math.abs(dy) >= InboxComponent.RANGE_SELECT_THRESHOLD_PX;
      if (this.rangeSelectAllowFile && pastFileThreshold && !this.rangeSelectAdditive && (this.rangeSelectPreferFile || overNav || Math.abs(event.clientX - this.rangeSelectStartX) >= InboxComponent.FILE_DRAG_THRESHOLD_PX)) {
        this.ngZone.run(() => {
          if (this.rangeSelectActive || this.rangeSelectPreferFile) {
            const selected = this.selectedActionIds();
            this.rangeSelectFileIds = selected.length > 0 ? selected : this.rangeSelectFileIds;
          }
          this.startFileDrag(event.clientX, event.clientY);
        });
      } else if (rangeMode && !this.rangeSelectActive && crossedRow) {
        this.ngZone.run(() => {
          this.rangeSelectActive = true;
          this.suppressThreadClick = true;
          this.suppressCheckboxClick = true;
          this.foldersNodeExpanded = this.rangeSelectAllowFile || this.foldersNodeExpanded;
          this.applyRangeSelect(this.rangeSelectAnchorIndex as number, index);
        });
      } else if (rangeMode && this.rangeSelectActive && index >= 0 && index !== this.rangeSelectLastIndex) {
        this.ngZone.run(() => this.applyRangeSelect(this.rangeSelectAnchorIndex as number, index));
      }
    }
  }

  private startFileDrag(clientX: number, clientY: number): void {
    this.fileDragActive = true;
    this.suppressThreadClick = true;
    this.foldersNodeExpanded = true;
    this.removeFileDragGhost();
    const ghost = document.createElement("div");
    ghost.className = "inbox-drag-ghost";
    ghost.textContent = this.stringUtils.pluraliseWithCount(this.rangeSelectFileIds.length, "conversation");
    ghost.style.position = "fixed";
    ghost.style.zIndex = "10000";
    ghost.style.pointerEvents = "none";
    ghost.style.padding = "0.35rem 0.7rem";
    ghost.style.borderRadius = "0.375rem";
    ghost.style.background = "var(--ramblers-mintcake, #9bc8ab)";
    ghost.style.color = "#000";
    ghost.style.fontSize = "0.85rem";
    ghost.style.fontWeight = "600";
    document.body.appendChild(ghost);
    this.fileDragGhost = ghost;
    this.positionFileDragGhost(clientX, clientY);
    this.updateFileDropAtPoint(clientX, clientY);
  }

  private positionFileDragGhost(clientX: number, clientY: number): void {
    if (this.fileDragGhost) {
      this.fileDragGhost.style.left = `${clientX + 12}px`;
      this.fileDragGhost.style.top = `${clientY + 8}px`;
    }
  }

  private removeFileDragGhost(): void {
    this.fileDragGhost?.remove();
    this.fileDragGhost = null;
  }

  private elementsAtPoint(clientX: number, clientY: number): Element[] {
    return [...document.elementsFromPoint(clientX, clientY)]
      .filter(element => !element.closest(".inbox-drag-ghost"));
  }

  private dropFolderAtPoint(clientX: number, clientY: number): {id: string | null} | null {
    const node = this.elementsAtPoint(clientX, clientY)
      .map(element => element.closest("[data-drop-folder]"))
      .find(candidate => !!candidate);
    const raw = node?.getAttribute("data-drop-folder");
    if (raw === "inbox") {
      return {id: null};
    } else if (raw) {
      return {id: raw};
    } else {
      return null;
    }
  }

  private pointerOverFolderNav(clientX: number, clientY: number): boolean {
    return this.elementsAtPoint(clientX, clientY).some(element => !!element.closest(".inbox-nav, .inbox-drawer"));
  }

  private updateFileDropAtPoint(clientX: number, clientY: number): void {
    const folder = this.dropFolderAtPoint(clientX, clientY);
    const apply = () => {
      if (folder) {
        this.fileDropOverFolder = true;
        this.fileDropFolderId = folder.id;
        this.dropTargetView = folder.id === null
          ? InboxViewScope.ALL_ACCESSIBLE
          : folder.id === InboxThreadFolder.DELETED || folder.id === InboxThreadFolder.JUNK
            ? folder.id
            : inboxUserFolderView(this.userFolders.find(item => item.id === folder.id) ?? {id: folder.id, name: "", slug: "", sortIndex: 0, unreadCount: 0});
      } else {
        this.fileDropOverFolder = false;
        this.dropTargetView = null;
      }
    };
    if (NgZone.isInAngularZone()) {
      apply();
    } else {
      this.ngZone.run(apply);
    }
  }

  private applyRangeSelect(fromIndex: number, toIndex: number): void {
    this.rangeSelectLastIndex = toIndex;
    this.keyboardSelectionAnchorIndex = fromIndex;
    if (!this.rangeSelectAdditive) {
      this.selectedThreadIds.clear();
    }
    this.selectThreadRange(fromIndex, toIndex);
  }

  private threadIndexAtPoint(clientX: number, clientY: number): number {
    const row = this.elementsAtPoint(clientX, clientY)
      .map(element => element.closest(".inbox-thread-row"))
      .find(candidate => !!candidate);
    const raw = row?.getAttribute("data-thread-index");
    const index = raw ? Number(raw) : -1;
    return Number.isFinite(index) ? index : -1;
  }

  private stopRangeSelect(commitFile = false): void {
    const shouldFile = commitFile && this.fileDragActive && this.fileDropOverFolder;
    const fileIds = this.rangeSelectFileIds;
    const folderId = this.fileDropFolderId;
    if (this.rangeSelectCleanup) {
      this.rangeSelectCleanup();
      this.rangeSelectCleanup = null;
    }
    if (this.rangeSelectActive || this.fileDragActive) {
      setTimeout(() => {
        this.suppressThreadClick = false;
        this.suppressCheckboxClick = false;
      }, 0);
    }
    this.rangeSelectAnchorIndex = null;
    this.rangeSelectActive = false;
    this.rangeSelectLastIndex = null;
    this.rangeSelectAllowFile = false;
    this.rangeSelectPointerId = null;
    this.rangeSelectFileIds = [];
    this.fileDragActive = false;
    this.fileDropOverFolder = false;
    this.rangeSelectPreferFile = false;
    this.removeFileDragGhost();
    this.dropTargetView = null;
    if (shouldFile) {
      if (folderId === InboxThreadFolder.DELETED) {
        void this.moveDroppedThreadsToDeleted(fileIds);
      } else if (folderId === InboxThreadFolder.JUNK) {
        void this.markThreadIdsJunk(this.expandThreadIdsForAction(fileIds), InboxSenderRuleScope.ADDRESS);
      } else {
        void this.fileThreadsToFolder(fileIds, folderId);
      }
    }
  }

  startThreadSwipe(event: TouchEvent): void {
    const touch = event.changedTouches[0];
    this.touchStartX = touch?.clientX ?? 0;
    this.touchStartY = touch?.clientY ?? 0;
  }

  finishThreadSwipe(event: TouchEvent, thread: InboxThread): void {
    const touch = event.changedTouches[0];
    const horizontalMovement = (touch?.clientX ?? this.touchStartX) - this.touchStartX;
    const verticalMovement = Math.abs((touch?.clientY ?? this.touchStartY) - this.touchStartY);
    if (!this.readOnly && Math.abs(horizontalMovement) >= InboxComponent.SWIPE_THRESHOLD_PX && Math.abs(horizontalMovement) > verticalMovement) {
      this.suppressThreadClick = true;
      setTimeout(() => this.suppressThreadClick = false, 500);
      if (horizontalMovement < 0) {
        void this.scheduleConversationDelete(thread);
      } else {
        void this.toggleConversationReadState(thread);
      }
    }
  }

  private async toggleConversationReadState(thread: InboxThread): Promise<void> {
    const markUnread = !this.conversationUnread(thread);
    const siblings = this.siblingConversationThreads(thread);
    this.busy = true;
    try {
      await Promise.all(siblings.map(sibling => markUnread
        ? this.inboxService.markThreadUnread(this.threadIdOf(sibling))
        : this.inboxService.markThreadRead(this.threadIdOf(sibling))));
      await this.refresh(false);
      this.notify.success({title: "Inbox", message: `Conversation marked as ${markUnread ? "unread" : "read"}`});
    } catch (error) {
      this.notify.error({title: "Inbox", message: (error as Error).message});
    } finally {
      this.busy = false;
    }
  }

  ngAfterViewInit(): void {
    this.layout.observeLayoutSize();
    this.layout.scheduleFitShellToWindow();
  }

  async refresh(reloadAccess = true): Promise<void> {
    const requestId = this.refreshRequestId + 1;
    this.refreshRequestId = requestId;
    this.busy = true;
    try {
      const accessReload = reloadAccess || this.aliases.length === 0;
      const junkAccessRequest = accessReload || this.canReadJunk ? this.inboxService.junkAccess() : null;
      if (accessReload) {
        const aliasSummary = await this.inboxService.aliasSummary();
        this.aliases = aliasSummary.aliases;
        this.configuredAliasCount = aliasSummary.configuredAliasCount;
      }
      if (junkAccessRequest) {
        const junkAccess = await junkAccessRequest;
        this.canReadJunk = junkAccess.canReadJunk;
        this.junkUnreadCount = junkAccess.junkUnreadCount;
      }
      const firstLoad = !this.mailboxViewInitialised;
      if (firstLoad) {
        this.applyMailboxViewFromUrl();
        this.junkSweepId = this.queryValue(StoredValue.JUNK_SWEEP);
        this.applyReadFilterFromUrl();
        this.applyConversationSearchFromUrl();
        this.mailboxViewInitialised = true;
      }
      void this.loadDrafts();
      await this.loadUserFolders();
      if (firstLoad) {
        await this.applyMailboxViewForLinkedThread(requestId);
      }
      if (requestId === this.refreshRequestId) {
      this.normaliseMailboxViewAfterFoldersLoad();
      if (this.viewingDrafts) {
        this.threads = [];
        this.threadListUnreadCount = 0;
        this.threadListTotalCount = 0;
        this.selectedThread = null;
        this.selectedThreadId = null;
        this.loadedOnce = true;
      } else if (this.viewingJunk && this.canReadJunk) {
        const junkResponse = await this.inboxService.listThreads(null, null, this.readFilter === InboxReadFilter.UNREAD, null, InboxThreadFolder.JUNK, null, this.conversationSearchTerm, null, this.junkSweepId);
        this.threads = junkResponse.threads;
        this.threadListUnreadCount = junkResponse.unreadCount;
        this.threadListTotalCount = junkResponse.totalCount;
        this.loadedOnce = true;
        await this.reloadVisibleConversation(this.threads[0] ?? null);
      } else if (this.viewingDeleted) {
        const deletedResponse = await this.inboxService.listThreads(null, InboxViewScope.ALL_ACCESSIBLE, this.readFilter === InboxReadFilter.UNREAD, null, InboxThreadFolder.DELETED, null, this.conversationSearchTerm);
        this.threads = deletedResponse.threads;
        this.threadListUnreadCount = deletedResponse.unreadCount;
        this.threadListTotalCount = deletedResponse.totalCount;
        this.loadedOnce = true;
        await this.reloadVisibleConversation(this.threads[0] ?? null);
      } else if (this.viewingSent) {
        const sentResponse = await this.inboxService.listThreads(null, InboxViewScope.ALL_ACCESSIBLE, this.readFilter === InboxReadFilter.UNREAD, null, InboxThreadFolder.SENT, null, this.conversationSearchTerm);
        this.threads = sentResponse.threads;
        this.threadListUnreadCount = sentResponse.unreadCount;
        this.threadListTotalCount = sentResponse.totalCount;
        this.loadedOnce = true;
        const requestedSentThread = await this.threadRequestedInUrl();
        if (this.queryValue(StoredValue.THREAD) && !requestedSentThread && !this.searching) {
          this.selectedThread = null;
          this.selectedThreadId = null;
          this.clearSelectedMessages();
          this.notify.warning({title: "Sent item unavailable", message: "This sent item could not be found. It may have been moved or removed."});
        } else {
          await this.reloadVisibleConversation(requestedSentThread ?? this.threads[0] ?? null);
        }
      } else if (this.viewingAllFolders || this.viewingUserFolder) {
        const folderResponse = await this.inboxService.listThreads(null, InboxViewScope.ALL_ACCESSIBLE, this.readFilter === InboxReadFilter.UNREAD, null, null, null, this.conversationSearchTerm, this.listMailboxUserFolderId);
        this.threads = folderResponse.threads;
        this.threadListUnreadCount = folderResponse.unreadCount;
        this.threadListTotalCount = folderResponse.totalCount;
        this.loadedOnce = true;
        const requestedFolderThread = await this.threadRequestedInUrl();
        await this.reloadVisibleConversation(requestedFolderThread ?? this.threads[0] ?? null);
      } else {
        if (this.aliases.length === 1) {
          this.selectedMailboxView = this.aliases[0].roleType;
        } else if (!values(InboxViewScope).includes(this.selectedMailboxView as InboxViewScope)
          && !this.aliases.some(alias => alias.roleType === this.selectedMailboxView)
          && !this.viewingUserFolder
          && this.selectedMailboxView !== InboxThreadFolder.SENT
          && this.selectedMailboxView !== InboxThreadFolder.DRAFTS
          && this.selectedMailboxView !== InboxThreadFolder.JUNK
          && this.selectedMailboxView !== InboxThreadFolder.DELETED) {
          this.selectedMailboxView = InboxViewScope.ALL_ACCESSIBLE;
        }
        const roleType = this.selectedRoleType();
        const scope = roleType ? null : this.selectedMailboxView as InboxViewScope;
        const listResponse = await this.inboxService.listThreads(roleType, scope, this.readFilter === InboxReadFilter.UNREAD, null, null, null, this.conversationSearchTerm);
        this.threads = listResponse.threads;
        this.threadListUnreadCount = listResponse.unreadCount;
        this.threadListTotalCount = listResponse.totalCount;
        this.loadedOnce = true;
        const requestedThread = await this.threadRequestedInUrl();
        if (this.layout.mobile && !this.selectedThreadId && requestedThread) {
          this.layout.mobileShowDetail = true;
        }
        await this.reloadVisibleConversation(requestedThread);
      }
      }
    } catch (error) {
      this.notify.error({title: "Inbox", message: (error as Error).message});
      this.logger.error("Failed to refresh inbox:", error);
    } finally {
      if (requestId === this.refreshRequestId) {
        this.busy = false;
        this.loadedOnce = true;
        void this.inboxNotificationService.resync();
      }
    }
  }

  async syncAndRefresh(): Promise<void> {
    try {
      const connectionIds = Array.from(new Set(this.aliases
        .filter(alias => alias.mailboxConnection?.hasRefreshToken && alias.mailboxConnectionId)
        .map(alias => alias.mailboxConnectionId as string)));
      await Promise.all(connectionIds.map(connectionId => this.inboxService.syncConnection(connectionId)));
    } catch (error) {
      this.logger.error("Failed to synchronise inbox mailboxes:", error);
    }
    await this.refresh();
  }

  private async reloadVisibleConversation(fallback: InboxThread | null): Promise<void> {
    const selectedId = this.selectedThreadId;
    const updated = selectedId ? this.matchingThread(this.threads, selectedId, this.viewingSent ? this.sentFocusMessageId : null) : null;
    const fallbackInView = fallback && this.matchingThread(this.threads, this.threadIdOf(fallback), this.viewingSent ? fallback.sentMessageId : null)
      ? this.matchingThread(this.threads, this.threadIdOf(fallback), this.viewingSent ? fallback.sentMessageId : null)
      : null;
    const alreadyOpen = updated && this.selectedThread && this.selectedMessages.length > 0
      && this.threadIdOf(this.selectedThread) === this.threadIdOf(updated);
    const openThreadSlug = this.searching && !updated ? this.queryValue(StoredValue.THREAD) : null;
    const openThreadNotInResults = !!openThreadSlug && !this.matchingThread(this.threads, openThreadSlug);
    if (alreadyOpen) {
      this.selectedThread = updated;
    } else if (updated) {
      await this.openThread(updated, false);
    } else if (openThreadNotInResults) {
      this.selectedThread = null;
      this.selectedThreadId = null;
      this.clearSelectedMessages();
    } else if (fallbackInView) {
      await this.openThread(fallbackInView, false);
    } else if (this.threads.length > 0) {
      await this.openThread(this.threads[0], false);
    } else {
      this.selectedThread = null;
      this.selectedThreadId = null;
      this.clearSelectedMessages();
    }
  }

  get canLoadMoreConversations(): boolean {
    const available = this.readFilter === InboxReadFilter.UNREAD ? this.threadListUnreadCount : this.threadListTotalCount;
    return this.threads.length < available;
  }

  get nextConversationPageSize(): number {
    const available = this.readFilter === InboxReadFilter.UNREAD ? this.threadListUnreadCount : this.threadListTotalCount;
    return Math.min(InboxComponent.THREAD_PAGE_SIZE, Math.max(available - this.threads.length, 0));
  }

  async loadMoreConversations(): Promise<void> {
    if (!this.canLoadMoreConversations || this.busy) {
      return;
    }
    this.busy = true;
    try {
      const roleType = this.selectedRoleType();
      const scope = roleType
        ? null
        : this.viewingSent || this.viewingJunk || this.viewingDeleted || this.viewingUserFolder || this.viewingAllFolders
          ? InboxViewScope.ALL_ACCESSIBLE
          : this.selectedMailboxView as InboxViewScope;
      const folder = this.viewingSent
        ? InboxThreadFolder.SENT
        : this.viewingJunk
          ? InboxThreadFolder.JUNK
          : this.viewingDeleted
            ? InboxThreadFolder.DELETED
            : null;
      const response = await this.inboxService.listThreads(roleType, scope, this.readFilter === InboxReadFilter.UNREAD, InboxComponent.THREAD_PAGE_SIZE, folder, this.threads.length, this.conversationSearchTerm, this.listMailboxUserFolderId, this.viewingJunk ? this.junkSweepId : null);
      this.threads = this.threads.concat(response.threads);
      this.threadListUnreadCount = response.unreadCount;
      this.threadListTotalCount = response.totalCount;
    } catch (error) {
      this.notify.error({title: "Inbox", message: (error as Error).message});
      this.logger.error("Failed to load more inbox conversations:", error);
    } finally {
      this.busy = false;
    }
  }

  selectedAlias(): InboxAliasConfigView | null {
    return this.aliases.find(alias => alias.roleType === this.selectedMailboxView) ?? null;
  }

  aliasLabel(alias: InboxAliasConfigView): string {
    return aliasMailboxLabel(alias);
  }

  aliasDisplayLabel(alias: InboxAliasConfigView): string {
    if (isInboxGeneralRoleType(alias.roleType)) {
      return "Other inbox mail";
    } else if (this.mailboxLabelMode === InboxMailboxLabelMode.PERSON) {
      return alias.assignedMemberName || this.roleLabel(alias.roleType);
    } else {
      return this.roleLabel(alias.roleType);
    }
  }

  private roleLabel(roleType: string): string {
    return this.committeeReferenceData?.description(roleType) || this.stringUtils.asTitle(roleType);
  }

  onMailboxLabelModeChange(mode: InboxMailboxLabelMode): void {
    this.mailboxLabelMode = mode;
  }

  onGroupingModeChange(mode: InboxGroupingMode): void {
    this.layout.changeGrouping(mode);
    this.invalidateFilteredThreads();
  }

  selectedRoleType(): string | null {
    return values(InboxViewScope).includes(this.selectedMailboxView as InboxViewScope) || this.viewingSent || this.viewingJunk || this.viewingDeleted || this.viewingUserFolder || this.viewingAllFolders
      ? null
      : this.selectedMailboxView;
  }

  async roleMailboxChanged(): Promise<void> {
    this.layout.scheduleFitShellToWindow();
    this.selectedThread = null;
    this.selectedThreadId = null;
    this.clearSelectedMessages();
    this.loadingThread = false;
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: encodedQueryParams({
        [StoredValue.MAILBOX_VIEW]: this.mailboxViewParam(),
        [StoredValue.JUNK_SWEEP]: this.viewingJunk ? this.junkSweepId : null,
        [StoredValue.SEARCH]: this.conversationSearchTerm.trim() || null,
        [StoredValue.THREAD]: null,
        [StoredValue.MESSAGE]: null
      }, QUERY_SPECS),
      queryParamsHandling: "merge",
      replaceUrl: true
    });
    await this.refresh(false);
  }

  private mailboxViewParam(): string {
    if (values(InboxViewScope).includes(this.selectedMailboxView as InboxViewScope)) {
      return this.selectedMailboxView;
    } else if (this.viewingUserFolder) {
      return this.mailboxViewFolderParam(this.selectedMailboxView);
    } else {
      const alias = this.aliases.find(candidate => candidate.roleType === this.selectedMailboxView);
      return alias ? kebabValue(this.roleEmailLocalPart(alias.roleEmail)) : this.selectedMailboxView;
    }
  }

  private mailboxViewFolderParam(view: string): string {
    const folderId = inboxUserFolderIdFromView(view, this.userFolders);
    const folder = this.userFolders.find(item => item.id === folderId);
    const key = folder ? inboxFolderViewParamKey(folder, this.userFolders) : inboxUserFolderKeyFromView(view);
    return key ? `${MAILBOX_VIEW_FOLDER_QUERY_PREFIX}${key}` : view;
  }

  private roleEmailLocalPart(roleEmail: string): string {
    return roleEmail.split("@")[0];
  }

  private applyMailboxViewFromUrl(): void {
    const param = this.queryValue(StoredValue.MAILBOX_VIEW);
    if (param) {
      if (values(InboxViewScope).includes(param as InboxViewScope)) {
        this.selectedMailboxView = param;
      } else if (hiddenInboxFolders().concat(InboxThreadFolder.SENT, InboxThreadFolder.DRAFTS).includes(param as InboxThreadFolder)) {
        this.selectedMailboxView = param;
      } else if (isInboxUserFolderView(param)) {
        this.selectedMailboxView = param;
      } else {
        const alias = this.aliases.find(candidate => [this.roleEmailLocalPart(candidate.roleEmail), kebabValue(this.roleEmailLocalPart(candidate.roleEmail))].includes(param));
        if (alias) {
          this.selectedMailboxView = alias.roleType;
        } else if (param.startsWith(MAILBOX_VIEW_FOLDER_QUERY_PREFIX)) {
          this.selectedMailboxView = `${INBOX_USER_FOLDER_VIEW_PREFIX}${param.slice(MAILBOX_VIEW_FOLDER_QUERY_PREFIX.length)}`;
        }
      }
    }
  }

  private async applyMailboxViewForLinkedThread(requestId: number): Promise<void> {
    const requestedSlug = this.queryValue(StoredValue.THREAD);
    if (requestedSlug && !this.queryValue(StoredValue.MAILBOX_VIEW) && !this.searching) {
      try {
        const response = await this.inboxService.getThread(requestedSlug);
        const linked = response?.thread;
        const linkedFolder = linked?.folder ?? InboxThreadFolder.INBOX;
        if (requestId === this.refreshRequestId && linked?.userFolderId && linkedFolder === InboxThreadFolder.INBOX && !this.threadBelongsToCurrentView(linked)) {
          this.selectedMailboxView = this.viewForThread(linked);
          this.expandSelectedUserFolder();
        }
      } catch (error) {
        this.logger.error("Failed to find the folder of the linked conversation:", error);
      }
    }
  }

  private normaliseMailboxViewAfterFoldersLoad(): void {
    if (this.viewingAllFolders) {
      this.foldersNodeExpanded = true;
    } else if (isInboxUserFolderView(this.selectedMailboxView)) {
      const folderId = this.selectedUserFolderId;
      const folder = this.userFolders.find(item => item.id === folderId);
      if (!folder) {
        this.selectedMailboxView = InboxViewScope.ALL_ACCESSIBLE;
      } else {
        this.foldersNodeExpanded = true;
        const slugView = inboxUserFolderView(folder);
        const viewParam = this.mailboxViewFolderParam(slugView);
        this.selectedMailboxView = slugView;
        if (this.queryValue(StoredValue.MAILBOX_VIEW) !== viewParam) {
          void this.router.navigate([], {
            relativeTo: this.route,
            queryParams: encodedQueryParams({[StoredValue.MAILBOX_VIEW]: viewParam}, QUERY_SPECS),
            queryParamsHandling: "merge",
            replaceUrl: true
          });
        }
      }
    }
  }

  threadIdOf(thread: InboxThread): string {
    return inboxThreadId(thread);
  }

  threadRowKey(thread: InboxThread): string {
    return `${this.threadIdOf(thread)}${thread.sentMessageId ?? ""}`;
  }

  private withSentFocus(thread: InboxThread): InboxThread {
    if (this.viewingSent && this.sentFocusMessageId) {
      return {...thread, sentMessageId: this.sentFocusMessageId};
    } else {
      return thread;
    }
  }

  unreadForRole(roleType: string): number {
    return this.unreadByRole.get(roleType) ?? 0;
  }

  threadRowActive(thread: InboxThread): boolean {
    const selectedId = this.selectedThread ? this.threadIdOf(this.selectedThread) : this.selectedThreadId;
    if (!selectedId) {
      return false;
    } else if (this.viewingSent) {
      return this.threadIdOf(thread) === selectedId
        && (thread.sentMessageId ?? null) === this.sentFocusMessageId;
    } else if (this.threadIdOf(thread) === selectedId) {
      return true;
    } else if (this.layout.groupingMode === InboxGroupingMode.CONVERSATIONS) {
      return this.siblingConversationThreads(thread).some(sibling => this.threadIdOf(sibling) === selectedId);
    } else {
      return false;
    }
  }

  siblingConversationThreads(thread: InboxThread): InboxThread[] {
    if (this.layout.groupingMode === InboxGroupingMode.MESSAGES) {
      return [thread];
    } else {
      return this.conversations.siblingConversationThreads(thread, this.viewingSent);
    }
  }



  private invalidateFilteredThreads(): void {
    this.filteredThreadsDirty = true;
  }

  private conversationRepresentatives(threads: InboxThread[]): InboxThread[] {
    return this.conversations.conversationRepresentatives(threads, this.layout.groupingMode, this.viewingSent);
  }

  conversationUnread(thread: InboxThread): boolean {
    return this.siblingConversationThreads(thread).some(candidate => candidate.unread);
  }

  conversationSelected(thread: InboxThread): boolean {
    return this.selectedThreadIds.has(this.threadRowKey(thread));
  }

  get searching(): boolean {
    return !!this.conversationSearchTerm?.trim();
  }

  get noSearchMatchesText(): string {
    const folder = this.userFolders.find(item => item.id === this.selectedUserFolderId);
    const location = folder ? ` in ${folder.name}` : this.viewingAllFolders ? " in any folder" : "";
    return `No ${this.listedItemNoun}s match "${this.conversationSearchTerm.trim()}"${location}.`;
  }

  private get listedItemNoun(): string {
    const groupingNoun = this.layout.groupingMode === InboxGroupingMode.MESSAGES ? "message" : "conversation";
    return this.readFilter === InboxReadFilter.UNREAD ? `unread ${groupingNoun}` : groupingNoun;
  }

  searchAllFolders(): void {
    this.selectMailboxView(InboxViewScope.FOLDERS);
  }

  get conversationCountCaption(): string {
    const shown = this.filteredThreads.length;
    const unreadOnly = this.readFilter === InboxReadFilter.UNREAD;
    const noun = this.listedItemNoun;
    const inMailbox = unreadOnly ? this.threadListUnreadCount : this.threadListTotalCount;
    const available = this.searching ? this.conversationRepresentatives(this.threads).length : inMailbox;
    return shown < available
      ? `${shown} of ${this.stringUtils.pluraliseWithCount(available, noun)}`
      : this.stringUtils.pluraliseWithCount(shown, noun);
  }

  get filteredThreads(): InboxThread[] {
    if (this.filteredThreadsDirty) {
      this.cachedFilteredThreads = this.computeFilteredThreads();
      this.filteredThreadsDirty = false;
    }
    return this.cachedFilteredThreads;
  }

  private computeFilteredThreads(): InboxThread[] {
    const representatives = this.conversationRepresentatives(this.threads);
    const matched = representatives.filter(representative =>
      this.readFilter === InboxReadFilter.ALL
      || this.siblingConversationThreads(representative).some(candidate =>
        this.readFilter === InboxReadFilter.UNREAD ? candidate.unread : !candidate.unread));
    return matched.sort((left, right) => {
      const leftAt = left.lastSeenAt ?? left.firstSeenAt ?? 0;
      const rightAt = right.lastSeenAt ?? right.firstSeenAt ?? 0;
      return this.messageSortDescending ? rightAt - leftAt : leftAt - rightAt;
    });
  }

  toggleUnreadFilter(): void {
    this.readFilter = this.readFilter === InboxReadFilter.UNREAD ? InboxReadFilter.ALL : InboxReadFilter.UNREAD;
    this.invalidateFilteredThreads();
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: encodedQueryParams({[StoredValue.INBOX_FILTER]: this.readFilter === InboxReadFilter.ALL ? null : this.readFilter}, QUERY_SPECS),
      queryParamsHandling: "merge",
      replaceUrl: true
    });
    void this.refresh(false);
  }

  private applyReadFilterFromUrl(): void {
    const param = this.queryValue(StoredValue.INBOX_FILTER) as InboxReadFilter;
    if (param === InboxReadFilter.UNREAD || param === InboxReadFilter.READ) {
      this.readFilter = param;
      this.invalidateFilteredThreads();
    }
  }

  private applyConversationSearchFromUrl(): void {
    this.conversationSearchTerm = String(this.queryValue(StoredValue.SEARCH) ?? "");
    this.invalidateFilteredThreads();
  }

  toggleThreadSelection(thread: InboxThread): void {
    this.allAvailableSelected = false;
    const key = this.threadRowKey(thread);
    if (this.selectedThreadIds.has(key)) {
      this.selectedThreadIds.delete(key);
    } else {
      this.selectedThreadIds.add(key);
    }
  }

  allSelected(): boolean {
    return this.filteredThreads.length > 0 && this.filteredThreads.every(thread => this.conversationSelected(thread));
  }

  get selectedConversationCount(): number {
    return this.filteredThreads.filter(thread => this.conversationSelected(thread)).length;
  }

  private conversationActionThreads(thread: InboxThread): InboxThread[] {
    return this.layout.groupingMode === InboxGroupingMode.MESSAGES
      ? [thread]
      : this.siblingConversationThreads(thread);
  }

  private expandThreadIdsForAction(threadIds: string[]): string[] {
    const idSet = new Set(threadIds);
    const matched = this.threads.filter(thread => idSet.has(this.threadIdOf(thread)));
    const expanded = [...new Set(matched.flatMap(thread => this.conversationActionThreads(thread).map(item => this.threadIdOf(item))))];
    return [...new Set([...threadIds, ...expanded])];
  }

  private selectedActionIds(): string[] {
    return [...new Set(this.filteredThreads
      .filter(thread => this.selectedThreadIds.has(this.threadRowKey(thread)))
      .flatMap(thread => this.conversationActionThreads(thread))
      .map(thread => this.threadIdOf(thread)))];
  }

  toggleSelectAll(): void {
    this.allAvailableSelected = false;
    const keys = this.filteredThreads.map(thread => this.threadRowKey(thread));
    if (this.allSelected()) {
      keys.forEach(key => this.selectedThreadIds.delete(key));
    } else {
      keys.forEach(key => this.selectedThreadIds.add(key));
    }
  }

  async selectAllAvailableConversations(): Promise<void> {
    this.selectingAllConversations = true;
    this.busy = true;
    try {
      await this.loadEveryRemainingConversation();
      this.filteredThreads
        .map(thread => this.threadRowKey(thread))
        .forEach(key => this.selectedThreadIds.add(key));
      this.allAvailableSelected = true;
    } catch (error) {
      this.notify.error({title: "Select matching conversations", message: (error as Error).message});
      this.logger.error("Failed to select every matching conversation:", error);
    } finally {
      this.busy = false;
      this.selectingAllConversations = false;
    }
  }

  private async loadEveryRemainingConversation(): Promise<void> {
    const roleType = this.selectedRoleType();
    const scope = roleType
      ? null
      : this.viewingSent || this.viewingJunk || this.viewingDeleted || this.viewingUserFolder || this.viewingAllFolders
        ? InboxViewScope.ALL_ACCESSIBLE
        : this.selectedMailboxView as InboxViewScope;
    const folder = this.viewingSent
      ? InboxThreadFolder.SENT
      : this.viewingJunk
        ? InboxThreadFolder.JUNK
        : this.viewingDeleted
          ? InboxThreadFolder.DELETED
          : null;
    const pageSize = 200;
    const response = await this.inboxService.listThreads(roleType, scope, this.readFilter === InboxReadFilter.UNREAD, pageSize, folder, this.threads.length, this.conversationSearchTerm, this.listMailboxUserFolderId, this.viewingJunk ? this.junkSweepId : null);
    this.threads = this.threads.concat(response.threads);
    this.threadListUnreadCount = response.unreadCount;
    this.threadListTotalCount = response.totalCount;
    if (response.threads.length === pageSize) {
      await this.loadEveryRemainingConversation();
    }
  }

  async deleteSelected(): Promise<void> {
    const ids = this.selectedActionIds();
    const conversationCount = this.selectedConversationCount;
    if (ids.length === 0) {
      return;
    }
    this.deletingSelected = true;
    this.busy = true;
    try {
      if (this.viewingDeleted) {
        await this.inboxService.permanentlyDeleteThreads(ids);
      } else {
        const {failed} = await this.deleteThreadIds(ids);
        if (failed.length > 0) {
          throw new Error("Could not move every selected conversation to Deleted");
        }
      }
      if (this.selectedThreadId && ids.includes(this.selectedThreadId)) {
        this.selectedThread = null;
        this.selectedThreadId = null;
        this.clearSelectedMessages();
        this.loadingThread = false;
        this.syncThreadToUrl(null);
      }
      this.selectedThreadIds.clear();
      this.allAvailableSelected = false;
      await this.refresh(false);
      this.notify.success({title: "Inbox", message: `${this.stringUtils.pluraliseWithCount(conversationCount, "conversation")} ${this.viewingDeleted ? "permanently deleted" : "moved to Deleted"}`});
    } catch (error) {
      await this.refresh(false);
      this.notify.error({title: "Delete", message: (error as Error).message});
      this.logger.error("Failed to delete conversations:", error);
    } finally {
      this.busy = false;
      this.deletingSelected = false;
    }
  }

  async markSelected(unread: boolean): Promise<void> {
    const ids = this.selectedActionIds();
    if (ids.length === 0) {
      return;
    }
    this.busy = true;
    try {
      await Promise.all(ids.map(id => unread ? this.inboxService.markThreadUnread(id) : this.inboxService.markThreadRead(id)));
      this.selectedThreadIds.clear();
      await this.refresh(false);
      this.notify.success({title: "Inbox", message: `${this.stringUtils.pluraliseWithCount(ids.length, "conversation")} marked as ${unread ? "unread" : "read"}`});
    } catch (error) {
      this.notify.error({title: unread ? "Mark as unread" : "Mark as read", message: (error as Error).message});
      this.logger.error("Failed to mark conversations:", error);
    } finally {
      this.busy = false;
    }
  }

  async moveSelectedJunk(): Promise<void> {
    const ids = this.selectedActionIds();
    if (ids.length === 0) {
      return;
    }
    this.busy = true;
    try {
      await Promise.all(ids.map(id => this.inboxService.moveThreadToInbox(id)));
      if (this.selectedThreadId && ids.includes(this.selectedThreadId)) {
        this.selectedThread = null;
        this.selectedThreadId = null;
        this.clearSelectedMessages();
      }
      this.selectedThreadIds.clear();
      await this.refresh(false);
      this.notify.success({title: "Inbox", message: `${this.stringUtils.pluraliseWithCount(ids.length, "conversation")} moved out of junk into the inbox`});
    } catch (error) {
      this.notify.error({title: "Not junk", message: (error as Error).message});
      this.logger.error("Failed to move conversations out of junk:", error);
    } finally {
      this.busy = false;
    }
  }

  async moveSelectedToUserFolder(userFolderId: string | null): Promise<void> {
    await this.moveToUserFolder(this.selectedActionIds(), userFolderId);
  }

  async restoreSelectedDeleted(): Promise<void> {
    const ids = this.selectedActionIds();
    if (ids.length === 0) {
      return;
    }
    this.busy = true;
    try {
      await Promise.all(ids.map(id => this.inboxService.moveThreadToInbox(id)));
      if (this.selectedThreadId && ids.includes(this.selectedThreadId)) {
        this.selectedThread = null;
        this.selectedThreadId = null;
        this.clearSelectedMessages();
      }
      this.selectedThreadIds.clear();
      await this.refresh(false);
      this.notify.success({title: "Inbox", message: `${this.stringUtils.pluraliseWithCount(ids.length, "conversation")} restored to the inbox`});
    } catch (error) {
      this.notify.error({title: "Restore", message: (error as Error).message});
      this.logger.error("Failed to restore conversations:", error);
    } finally {
      this.busy = false;
    }
  }

  async moveSelectedToInbox(): Promise<void> {
    if (!this.selectedThreadId) {
      return;
    }
    const threadId = this.selectedThreadId;
    this.busy = true;
    try {
      await this.inboxService.moveThreadToInbox(threadId);
      this.selectedThread = null;
      this.selectedThreadId = null;
      this.clearSelectedMessages();
      this.layout.mobileShowDetail = false;
      await this.refresh(false);
      this.notify.success({title: "Inbox", message: "Moved out of junk into the inbox"});
    } catch (error) {
      this.notify.error({title: "Not junk", message: (error as Error).message});
      this.logger.error("Failed to move thread to inbox:", error);
    } finally {
      this.busy = false;
    }
  }

  async deleteCurrentThread(): Promise<void> {
    if (!this.selectedThread) {
      return;
    }
    await this.scheduleConversationDelete(this.selectedThread);
  }

  private async scheduleConversationDelete(thread: InboxThread): Promise<void> {
    this.dismissPendingDelete();
    const actionIds = [...new Set(this.conversationActionThreads(thread).map(item => this.threadIdOf(item)))];
    const idSet = new Set(actionIds);
    const list = this.filteredThreads;
    const currentIndex = this.currentConversationIndex();
    const nextThread = list[currentIndex + 1] ?? list[currentIndex - 1] ?? null;
    const insertionIndex = this.threads.findIndex(candidate => idSet.has(this.threadIdOf(candidate)));
    const removedThreads = this.threads.filter(candidate => idSet.has(this.threadIdOf(candidate)));
    const wasUnread = this.conversationUnread(thread);
    this.threads = this.threads.filter(candidate => !idSet.has(this.threadIdOf(candidate)));
    this.threadListTotalCount = Math.max(0, this.threadListTotalCount - 1);
    if (wasUnread) {
      this.threadListUnreadCount = Math.max(0, this.threadListUnreadCount - 1);
    }
    this.selectedThreadIds.delete(this.threadRowKey(thread));
    this.selectedThread = nextThread;
    this.selectedThreadId = nextThread ? this.threadIdOf(nextThread) : null;
    this.clearSelectedMessages();
    const permanent = this.viewingDeleted;
    try {
      const {failed} = await this.deleteThreadIds(actionIds);
      if (failed.length > 0) {
        await this.refresh(false);
        this.notify.error({title: "Delete", message: "Could not move every related conversation to Deleted"});
      } else if (permanent) {
        this.notify.success({title: "Inbox", message: "Conversation permanently deleted"});
        if (nextThread) {
          await this.openThread(nextThread);
        } else {
          this.layout.mobileShowDetail = false;
          this.syncThreadToUrl(null);
        }
      } else {
        this.pendingDelete = {
          threadIds: actionIds,
          removedThreads,
          insertionIndex,
          selectedThread: thread,
          timer: setTimeout(() => this.dismissPendingDelete(), InboxComponent.DELETE_UNDO_MS)
        };
        if (nextThread) {
          await this.openThread(nextThread);
        } else {
          this.layout.mobileShowDetail = false;
          this.syncThreadToUrl(null);
        }
      }
    } catch (error) {
      await this.refresh(false);
      this.notify.error({title: "Delete", message: (error as Error).message});
      this.logger.error("Failed to delete conversation:", error);
    }
  }

  private async deleteThreadIds(ids: string[]): Promise<{succeeded: string[]; failed: string[]}> {
    const results = await Promise.allSettled(ids.map(id => this.inboxService.deleteThread(id).then(() => id)));
    return results.reduce((outcome, result, index) => {
      if (result.status === "fulfilled") {
        outcome.succeeded.push(result.value);
      } else {
        outcome.failed.push(ids[index]);
      }
      return outcome;
    }, {succeeded: [] as string[], failed: [] as string[]});
  }

  private restoreRemovedThreads(removedThreads: InboxThread[], insertionIndex: number, selectedThread: InboxThread | null): void {
    const index = Math.max(0, insertionIndex);
    this.threads = [...this.threads.slice(0, index), ...removedThreads, ...this.threads.slice(index)];
    this.threadListTotalCount += 1;
    if (selectedThread && this.conversationUnread(selectedThread)) {
      this.threadListUnreadCount += 1;
    }
  }

  private dismissPendingDelete(): void {
    if (this.pendingDelete) {
      clearTimeout(this.pendingDelete.timer);
      this.pendingDelete = null;
    }
  }

  async undoPendingDelete(): Promise<void> {
    const pending = this.pendingDelete;
    if (!pending) {
      return;
    }
    this.dismissPendingDelete();
    try {
      await Promise.all(pending.threadIds.map(id => this.inboxService.restoreThread(id)));
      this.restoreRemovedThreads(pending.removedThreads, pending.insertionIndex, pending.selectedThread);
      if (pending.selectedThread) {
        this.layout.mobileShowDetail = this.layout.mobile;
        void this.openThread(pending.selectedThread, false);
      }
    } catch (error) {
      this.notify.error({title: "Undo", message: (error as Error).message});
      this.logger.error("Failed to restore conversation:", error);
    }
  }

  threadSlug(thread: InboxThread): string {
    return inboxThreadUrlSlug(thread);
  }

  private syncThreadToUrl(thread: InboxThread | null): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: encodedQueryParams({
        [StoredValue.THREAD]: thread ? this.threadSlug(thread) : null,
        [StoredValue.MESSAGE]: this.viewingSent ? thread?.sentMessageId ?? null : null,
        ...(this.readingOnMobile ? {[StoredValue.MAXIMISE]: true} : {})
      }, QUERY_SPECS),
      queryParamsHandling: "merge",
      replaceUrl: true
    });
  }

  onThreadListKeydown(event: KeyboardEvent): void {
    const listElement = this.threadListElement() ?? (event.currentTarget instanceof HTMLElement ? event.currentTarget : null);
    if (event.key === "Delete" || event.key === "Backspace") {
      if (this.busy || this.readOnly) {
        event.preventDefault();
      } else if (this.selectedThreadIds.size > 0) {
        event.preventDefault();
        void this.deleteSelected();
      } else if (this.selectedThreadId && listElement) {
        event.preventDefault();
        void this.deleteFocusedThread(listElement);
      }
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      const list = this.filteredThreads;
      if (list.length > 0) {
        event.preventDefault();
        const currentIndex = this.currentConversationIndex();
        const nextIndex = currentIndex === -1
          ? (event.key === "ArrowDown" ? 0 : list.length - 1)
          : Math.min(list.length - 1, Math.max(0, currentIndex + (event.key === "ArrowDown" ? 1 : -1)));
        const nextThread = list[nextIndex];
        if (event.shiftKey) {
          const anchor = this.keyboardSelectionAnchorIndex ?? Math.max(0, currentIndex);
          this.keyboardSelectionAnchorIndex = anchor;
          this.selectThreadRange(anchor, nextIndex);
        } else {
          this.keyboardSelectionAnchorIndex = nextIndex;
          if (nextThread) {
            this.selectedThreadIds.clear();
            this.allAvailableSelected = false;
            this.selectedThreadIds.add(this.threadRowKey(nextThread));
          }
        }
        if (nextThread && (currentIndex === -1 || this.threadRowKey(nextThread) !== this.threadRowKey(list[currentIndex]))) {
          void this.openThread(nextThread).then(() => {
            if (listElement) {
              this.scrollThreadRowIntoView(listElement, this.threadRowKey(nextThread));
            }
          });
        }
      }
    }
  }

  private folderNavViews(): string[] {
    const views: string[] = [InboxViewScope.ALL_ACCESSIBLE];
    if (this.inboxNodeExpanded) {
      if (this.aliases.length > 1) {
        views.push(InboxViewScope.ASSIGNED_ROLES);
      }
      this.aliases.forEach(alias => views.push(alias.roleType));
    }
    views.push(InboxViewScope.FOLDERS);
    if (this.foldersNodeExpanded) {
      this.userFolders.forEach(folder => views.push(inboxUserFolderView(folder)));
    }
    views.push(InboxThreadFolder.SENT, InboxThreadFolder.DRAFTS);
    if (this.canReadJunk) {
      views.push(InboxThreadFolder.JUNK);
    }
    views.push(InboxThreadFolder.DELETED);
    return views;
  }

  private onFolderNavKeydown(event: KeyboardEvent): void {
    const views = this.folderNavViews();
    if (views.length === 0) {
      return;
    } else {
      event.preventDefault();
      const currentIndex = views.indexOf(this.selectedMailboxView);
      const nextIndex = currentIndex === -1
        ? (event.key === "ArrowDown" ? 0 : views.length - 1)
        : Math.min(views.length - 1, Math.max(0, currentIndex + (event.key === "ArrowDown" ? 1 : -1)));
      const nextView = views[nextIndex];
      if (nextView && nextView !== this.selectedMailboxView) {
        this.selectMailboxView(nextView, true);
        this.focusFolderNavButton(nextView);
      }
    }
  }

  private focusFolderNavButton(view: string): void {
    if (!isUndefined(window)) {
      window.requestAnimationFrame(() => {
        const button = window.document.querySelector<HTMLButtonElement>(`.inbox-nav-tree [data-mailbox-view="${CSS.escape(view)}"]`);
        button?.focus({preventScroll: true});
        button?.scrollIntoView({block: "nearest"});
      });
    }
  }

  private openFirstThreadInList(): void {
    const first = this.filteredThreads[0] ?? null;
    if (first) {
      this.selectedThreadIds.clear();
      this.allAvailableSelected = false;
      this.selectedThreadIds.add(this.threadRowKey(first));
      this.keyboardSelectionAnchorIndex = 0;
      void this.openThread(first);
    }
  }

  private canHandleMailboxShortcut(event: KeyboardEvent, navigatingFolders = false): boolean {
    if (this.busy || (this.viewingDrafts && !navigatingFolders) || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) {
      return false;
    } else {
      const target = event.target;
      if (!(target instanceof HTMLElement)) {
        return true;
      } else {
        const tag = target.tagName;
        return tag !== "INPUT" && tag !== "TEXTAREA" && tag !== "SELECT" && !target.isContentEditable;
      }
    }
  }

  private threadListElement(): HTMLElement | null {
    if (isUndefined(window)) {
      return null;
    } else {
      return window.document.querySelector<HTMLElement>(".inbox-thread-list");
    }
  }

  private focusThreadList(): void {
    if (!isUndefined(window)) {
      window.requestAnimationFrame(() => this.threadListElement()?.focus({preventScroll: true}));
    }
  }

  private clearThreadSelection(): void {
    this.selectedThreadIds.clear();
    this.allAvailableSelected = false;
    this.keyboardSelectionAnchorIndex = this.currentConversationIndex();
  }

  private selectThreadRange(fromIndex: number, toIndex: number): void {
    this.allAvailableSelected = false;
    const start = Math.min(fromIndex, toIndex);
    const end = Math.max(fromIndex, toIndex);
    this.filteredThreads.slice(start, end + 1).forEach(thread => {
      this.selectedThreadIds.add(this.threadRowKey(thread));
    });
  }

  private scrollThreadRowIntoView(listElement: HTMLElement, threadId: string): void {
    listElement.querySelector(`[data-thread-id="${CSS.escape(threadId)}"]`)?.scrollIntoView({block: "nearest"});
  }

  private async deleteFocusedThread(listElement: HTMLElement): Promise<void> {
    const focused = this.selectedThread;
    if (focused) {
      const actionIds = [...new Set(this.conversationActionThreads(focused).map(item => this.threadIdOf(item)))];
      const list = this.filteredThreads;
      const currentIndex = this.currentConversationIndex();
      const nextThread = list[currentIndex + 1] ?? list[currentIndex - 1] ?? null;
      this.busy = true;
      try {
        const {failed} = await this.deleteThreadIds(actionIds);
        if (failed.length > 0) {
          throw new Error("Could not move every related conversation to Deleted");
        }
        this.selectedThreadIds.delete(this.threadRowKey(focused));
        this.selectedThreadId = nextThread ? this.threadIdOf(nextThread) : null;
        this.selectedThread = nextThread;
        this.clearSelectedMessages();
        this.syncThreadToUrl(nextThread);
        await this.refresh(false);
        const refreshed = nextThread ? this.filteredThreads.find(thread => this.threadIdOf(thread) === this.threadIdOf(nextThread)) : null;
        if (refreshed) {
          await this.openThread(refreshed);
          this.scrollThreadRowIntoView(listElement, this.threadIdOf(refreshed));
        } else if (!nextThread) {
          this.selectedThread = null;
          this.selectedThreadId = null;
        }
        this.notify.success({title: "Inbox", message: this.viewingDeleted ? "Conversation permanently deleted" : "Conversation moved to Deleted"});
      } catch (error) {
        await this.refresh(false);
        this.notify.error({title: "Delete", message: (error as Error).message});
        this.logger.error("Failed to delete conversation:", error);
      } finally {
        this.busy = false;
      }
    }
  }

  async openThread(thread: InboxThread, markRead = true): Promise<void> {
    this.sentFocusMessageId = this.viewingSent ? thread.sentMessageId ?? null : null;
    const siblings = uniqBy(this.siblingConversationThreads(thread), sibling => this.threadIdOf(sibling));
    const representative = thread;
    const threadId = this.threadIdOf(representative);
    const requestId = this.openThreadRequestId + 1;
    this.openThreadRequestId = requestId;
    this.selectedThreadId = threadId;
    this.selectedThread = this.withSentFocus(representative);
    if (this.layout.mobile && (markRead || this.readingOnMobile)) {
      this.layout.mobileShowDetail = true;
      this.layout.mobileFiltersOpen = false;
      this.layout.compactDetailHeader = false;
      if (this.layout.panel && !this.layout.panel.maximised) {
        this.readingMaximisedPanel = true;
        this.layout.panel.toggle();
      }
    }
    this.clearSelectedMessages();
    this.loadingThread = true;
    this.syncThreadToUrl(representative);
    try {
      const outcomes = await Promise.all(siblings.map(sibling => this.inboxService.getThread(this.threadIdOf(sibling))
        .then(response => ({response, error: null as unknown}))
        .catch(error => ({response: null, error}))));
      if (requestId !== this.openThreadRequestId) {
        return;
      }
      const responses = outcomes.map(outcome => outcome.response).filter((response): response is InboxThreadMessagesResponse => !!response);
      const representativeFailure = outcomes.find((outcome, index) => this.threadIdOf(siblings[index]) === threadId && outcome.error);
      if (responses.length === 0) {
        throw representativeFailure?.error ?? new Error("Failed to open conversation");
      }
      const representativeResponse = responses.find(response => this.threadIdOf(response.thread) === threadId) ?? responses[0];
      this.selectedThread = this.withSentFocus(representativeResponse.thread);
      responses.forEach(response => {
        const listed = siblings.find(sibling => this.threadIdOf(sibling) === this.threadIdOf(response.thread));
        if (listed) {
          listed.externalAddress = response.thread.externalAddress;
        }
      });
      const loadedMessages = collapseInboxSends(responses.flatMap(response => response.messages));
      this.selectedMessages = this.viewingSent
        && this.layout.groupingMode === InboxGroupingMode.MESSAGES
        && this.sentFocusMessageId
        ? loadedMessages.filter(message => message.messageId === this.sentFocusMessageId)
        : loadedMessages;
      this.rebuildDisplayMessages();
      this.alignOutboundThreadCounterparty();
      const newestMessage = this.selectedMessages.length
        ? this.selectedMessages.reduce((latest, candidate) =>
          (candidate.receivedAt ?? candidate.sentAt ?? 0) > (latest.receivedAt ?? latest.sentAt ?? 0) ? candidate : latest)
        : null;
      const sentFocus = this.sentFocusMessageId
        ? this.selectedMessages.find(message => message.messageId === this.sentFocusMessageId) ?? null
        : null;
      const outboundMessages = this.selectedMessages.filter(message => message.direction === InboxMessageDirection.OUTBOUND && !message.autoReply);
      const newestOutbound = outboundMessages.length
        ? outboundMessages.reduce((latest, candidate) =>
          (candidate.sentAt ?? candidate.receivedAt ?? 0) > (latest.sentAt ?? latest.receivedAt ?? 0) ? candidate : latest)
        : null;
      const focusMessage = this.viewingSent ? sentFocus ?? newestOutbound ?? newestMessage : newestMessage;
      this.initiallyExpandedMessageId = focusMessage?.messageId ?? null;
      this.loadingThread = false;
      this.markThreadsRead(markRead ? siblings : []);
    } catch (error) {
      if (requestId !== this.openThreadRequestId) {
        return;
      }
      this.loadingThread = false;
      if (this.threadNoLongerExists(error)) {
        this.selectedThreadId = null;
        this.selectedThread = null;
        this.clearSelectedMessages();
        this.syncThreadToUrl(null);
      } else {
        this.notify.error({title: "Open thread", message: (error as Error).message});
        this.logger.error("Failed to open thread:", error);
      }
    }
  }

  private markThreadsRead(threads: InboxThread[]): void {
    const unreadThreads = threads.filter(thread => thread.unread);
    if (unreadThreads.length > 0 && !this.readOnly) {
      unreadThreads.forEach(thread => thread.unread = false);
      this.invalidateFilteredThreads();
      this.threadListUnreadCount = Math.max(0, this.threadListUnreadCount - 1);
      if (this.readFilter === InboxReadFilter.UNREAD) {
        this.threadListTotalCount = Math.max(0, this.threadListTotalCount - 1);
      }
      const junkCountNeedsRefresh = this.viewingJunk;
      Promise.all(unreadThreads.map(thread => this.inboxService.markThreadRead(this.threadIdOf(thread))))
        .then(() => junkCountNeedsRefresh ? this.refreshJunkUnreadCount() : undefined)
        .then(() => this.inboxNotificationService.resync())
        .catch(error => this.logger.error("mark-read failed:", error));
    }
  }

  private async refreshJunkUnreadCount(): Promise<void> {
    const junkAccess = await this.inboxService.junkAccess();
    this.canReadJunk = junkAccess.canReadJunk;
    this.junkUnreadCount = junkAccess.junkUnreadCount;
  }

  private threadNoLongerExists(error: unknown): boolean {
    const status = (error as { status?: number; error?: { status?: number } })?.status
      ?? (error as { error?: { status?: number } })?.error?.status;
    return status === 404 || /:\s*404\b/.test((error as Error)?.message || "");
  }

  async prepareReplyAll(message: InboxMessage): Promise<void> {
    await this.prepareOutboundCompose(message, {replyAll: true});
  }

  openComposer(): void {
    const maximised = this.queryValue(StoredValue.MAXIMISE) === "true";
    void this.router.navigate(["/" + AdminPath.EMAIL_COMPOSER], {
      queryParams: encodedQueryParams({[StoredValue.MAXIMISE]: maximised ? true : null}, QUERY_SPECS)
    });
  }

  async prepareReply(message?: InboxMessage, replyAll = false): Promise<void> {
    await this.prepareOutboundCompose(message, {replyAll});
  }

  async prepareForward(message: InboxMessage): Promise<void> {
    await this.prepareOutboundCompose(message, {forward: true});
  }

  private async prepareOutboundCompose(message: InboxMessage | undefined, options: { replyAll?: boolean; forward?: boolean }): Promise<void> {
    const actionTitle = options.forward ? "Forward" : "Reply";
    if (!this.selectedThread || this.selectedMessages.length === 0) {
      return;
    }
    const target = message ?? this.selectedMessages[this.selectedMessages.length - 1];
    if (!target) {
      this.notify.warning({title: actionTitle, message: `No message on this thread to ${actionTitle.toLowerCase()}`});
      return;
    }
    this.busy = true;
    try {
      const threadId = target.threadId || this.selectedThreadId || "";
      this.markThreadsRead(this.siblingConversationThreads(this.selectedThread));
      this.logger.info(actionTitle, "navigating to composer:", JSON.stringify({threadId, messageId: target.messageId, replyAll: !!options.replyAll, forward: !!options.forward}));
      const maximised = this.queryValue(StoredValue.MAXIMISE) === "true";
      await this.router.navigate(["/" + AdminPath.EMAIL_COMPOSER], {
        queryParams: encodedQueryParams({
          [StoredValue.BRANDING]: BrandingMode.UNBRANDED,
          [StoredValue.TAB]: EmailComposerStepKey.COMPOSE,
          [StoredValue.THREAD]: threadId,
          [StoredValue.MESSAGE]: target.messageId,
          [StoredValue.REPLY_ALL]: options.replyAll ? true : null,
          [StoredValue.FORWARD]: options.forward ? true : null,
          [StoredValue.MAXIMISE]: maximised ? true : null
        }, EMAIL_COMPOSER_LINK_QUERY_SPECS)
      });
    } catch (error) {
      this.notify.error({title: actionTitle, message: (error as Error).message});
      this.logger.error("Failed to prepare", actionTitle.toLowerCase(), ":", error);
    } finally {
      this.busy = false;
    }
  }

  private replyAllRecipients(reply: InboxReplyComposeResponse, target: InboxMessage): InboxAddress[] {
    return replyAllRecipients(reply, target, this.aliases.flatMap(alias => aliasMailboxAddresses(alias)));
  }

  formatAddresses(addresses: InboxAddress[]): string {
    return inboxDisplayedAddressLine(addresses) || "";
  }

  formatAddress(address: InboxAddress): string {
    return formatInboxAddress(address);
  }

  outboundThreadRecipientLabel(): string {
    const recipients = this.outboundRecipientAddresses();
    return recipients.length > 0
      ? this.formatAddresses(recipients)
      : this.formatAddress(this.selectedThread?.externalAddress);
  }

  private outboundRecipientAddresses(): InboxAddress[] {
    return this.unionAddresses([], this.selectedMessages
      .filter(message => message.direction === InboxMessageDirection.OUTBOUND)
      .flatMap(message => [...(message.to ?? []), ...(message.cc ?? [])])
      .filter(address => address?.email));
  }

  private alignOutboundThreadCounterparty(): void {
    if (this.selectedThread && this.selectedThreadOutboundOnly()) {
      const recipients = this.outboundRecipientAddresses();
      if (recipients.length > 0) {
        const counterparty = recipients[0];
        this.selectedThread.externalAddress = counterparty;
        const listed = this.threads.find(thread => this.threadIdOf(thread) === this.threadIdOf(this.selectedThread));
        if (listed) {
          listed.externalAddress = counterparty;
        }
      }
    }
  }

  private unionAddresses(existing: InboxAddress[], incoming: InboxAddress[]): InboxAddress[] {
    const seen = new Set((existing ?? []).map(address => address.email.toLowerCase()));
    return (incoming ?? []).reduce((merged, address) => {
      if (seen.has(address.email.toLowerCase())) {
        return merged;
      }
      seen.add(address.email.toLowerCase());
      return merged.concat(address);
    }, [...(existing ?? [])]);
  }



  recipientForThread(thread: InboxThread): InboxAddress | null {
    const alias = this.aliases.find(candidate => candidate.roleType === thread.roleType);
    if (alias && !isInboxGeneralRoleType(alias.roleType)) {
      return {
        name: thread.deliveredTo?.name || alias.assignedMemberName || this.roleLabel(alias.roleType),
        email: thread.deliveredTo?.email || alias.roleEmail
      };
    } else if (thread.deliveredTo?.email) {
      return thread.deliveredTo;
    } else {
      return null;
    }
  }

  roleLineForThread(thread: InboxThread): string | null {
    return inboxThreadRoleLine(thread, this.recipientForThread(thread));
  }

  threadRowFrom(thread: InboxThread): string | null {
    return inboxThreadRowFrom(thread);
  }

  inboxThreadRowPreview = inboxThreadRowPreview;

  sentPartyLabel(thread: InboxThread, from: boolean): string {
    const address = from ? thread.sentFrom : thread.externalAddress;
    return addressLabel(address) || (from ? this.sentFromLabel(thread) : "Unknown recipient");
  }

  sentFromLabel(thread: InboxThread): string {
    const senderEmail = (thread.sentFrom?.email || "").toLowerCase();
    const alias = this.aliases.find(candidate =>
      [candidate.roleEmail, ...(candidate.additionalEmails ?? [])].some(email => (email || "").toLowerCase() === senderEmail));
    if (alias) {
      return this.aliasDisplayLabel(alias);
    } else if (thread.roleType && !isInboxGeneralRoleType(thread.roleType)) {
      return this.stringUtils.asTitle(thread.roleType);
    } else {
      return thread.sentFrom?.name || thread.sentFrom?.email || "Unknown sender";
    }
  }

  threadRowTo(thread: InboxThread): string | null {
    return inboxThreadRowTo(thread, this.recipientForThread(thread));
  }

  selectedThreadOutboundOnly(): boolean {
    return this.selectedMessages.length > 0 && this.selectedMessages.every(message => message.direction === InboxMessageDirection.OUTBOUND);
  }

  threadFromLabel(): string | null {
    const from = inboxThreadHeaderFrom(this.displayMessages);
    return from ? this.formatAddress(from) || null : null;
  }

  private ownInboxEmails(): string[] {
    return this.aliases.flatMap(alias => aliasMailboxAddresses(alias));
  }

  threadFromPerson(): InboxAddress | null {
    return this.viewingDrafts ? null : (inboxFindablePeople([inboxThreadHeaderFrom(this.displayMessages)], this.ownInboxEmails())[0] ?? null);
  }

  threadToPeople(): InboxAddress[] {
    const newest = newestInboxMessage(this.displayMessages);
    const recipients = [...inboxMessageToAddresses(newest), ...inboxMessageCcAddresses(newest)];
    return this.viewingDrafts ? [] : inboxFindablePeople(recipients.length ? recipients : inboxThreadHeaderTo(this.displayMessages), this.ownInboxEmails());
  }

  personLabel(address: InboxAddress): string {
    return inboxPersonName(address.name) ?? address.email;
  }

  personNamed(address: InboxAddress): boolean {
    return Boolean(inboxPersonName(address.name));
  }

  personSearchTerm(address: InboxAddress, field: InboxAddressSearchField): string | null {
    return inboxAddressSearchTerm(inboxPersonSearch(address, field));
  }

  emailSearchTerm(email: string, scope: InboxAddressSearchScope.ADDRESS | InboxAddressSearchScope.DOMAIN): string | null {
    return inboxAddressSearchTerm(inboxEmailSearch(email, scope, InboxAddressSearchField.ANY));
  }

  threadToFindItems(people: InboxAddress[]): ButtonDropdownItem[] {
    const items = people
      .map(person => ({id: this.personSearchTerm(person, InboxAddressSearchField.ANY), label: this.personLabel(person), extraLabel: this.personNamed(person) ? person.email : undefined, icon: faUser}))
      .filter(item => Boolean(item.id));
    const key = items.map(item => item.id).join(",");
    if (key !== this.toFindItemsKey) {
      this.toFindItemsKey = key;
      this.toFindItems = items;
    }
    return this.toFindItems;
  }

  openSenderContextMenu(event: MouseEvent, thread: InboxThread): void {
    const address = this.viewingDrafts ? null : thread.externalAddress;
    if (address && this.personSearchTerm(address, InboxAddressSearchField.ANY)) {
      event.preventDefault();
      this.senderContextMenu = {
        x: Math.max(0, Math.min(event.clientX, window.innerWidth - InboxComponent.SENDER_MENU_WIDTH)),
        y: Math.max(0, Math.min(event.clientY, window.innerHeight - InboxComponent.SENDER_MENU_HEIGHT)),
        address,
        domain: emailDomain(address.email)
      };
    } else {
      this.closeSenderContextMenu();
    }
  }

  @HostListener("window:click")
  @HostListener("window:resize")
  @HostListener("window:scroll")
  closeSenderContextMenu(): void {
    this.senderContextMenu = null;
  }

  findSearch(term: string | null): void {
    this.closeSenderContextMenu();
    if (term) {
      if (this.searchDebounceTimer) {
        clearTimeout(this.searchDebounceTimer);
        this.searchDebounceTimer = null;
      }
      this.conversationSearchTerm = term;
      this.selectedThreadIds.clear();
      this.allAvailableSelected = false;
      this.selectMailboxView(this.viewingJunk ? InboxThreadFolder.JUNK : InboxViewScope.ALL_ACCESSIBLE);
    }
  }

  threadToLabel(): string | null {
    const newest = newestInboxMessage(this.displayMessages);
    const line = inboxMessageRecipientLine(newest);
    if (line) {
      return line;
    } else {
      const to = inboxThreadHeaderTo(this.displayMessages);
      return to.length ? this.formatAddresses(to) : null;
    }
  }

  threadCcLabel(): string | null {
    return inboxDisplayedAddressLine(inboxMessageCcAddresses(newestInboxMessage(this.displayMessages)));
  }

  threadToPrefix(): string {
    const newest = newestInboxMessage(this.displayMessages);
    if (inboxSendWasSeparateCopies(newest)) {
      return "";
    } else {
      return "To ";
    }
  }

  selectedThreadRecipient(): string | null {
    if (!this.selectedThread) {
      return null;
    }
    const firstInbound = this.selectedMessages.find(message => message.direction === InboxMessageDirection.INBOUND);
    const deliveredTo = firstInbound?.to?.length ? this.formatAddresses(firstInbound.to) : null;
    if (deliveredTo) {
      return deliveredTo;
    }
    const aliasAddress = this.recipientForThread(this.selectedThread);
    return aliasAddress
      ? this.formatAddress(aliasAddress)
      : isInboxGeneralRoleType(this.selectedThread.roleType) ? "Other inbox mail" : null;
  }



  private async handleNewMessageEvent(event: InboxNewMessageEvent): Promise<void> {
    this.logger.info("Inbox websocket event:", event);
    if (event.messageId) {
      await this.refresh(false);
    } else {
      void this.inboxNotificationService.resync();
    }
  }
}
