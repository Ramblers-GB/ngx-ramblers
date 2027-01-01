import { EmailComposerSendDetailsComponent } from "./email-composer-send-details";
import { EmailComposerMemberDirectoryService } from "../../services/email-composer/email-composer-member-directory.service";
import { memberSendBlockReason } from "../../functions/member-send-eligibility";
import { ComposerMessagePreferencesService } from "../../services/email-composer/composer-message-preferences.service";
import {
  emailHeadersToApply,
  extractLeadingTitle,
  formattedPasteMarkdown,
  planTitledIntroPaste,
  subjectNeedsPersonalising,
  subjectStillDefault,
  subjectTextFromPaste
} from "../../functions/email-composer-intro-paste";
import { EmailComposerSenderService } from "../../services/email-composer/email-composer-sender.service";
import { EmailComposerDraftingComponent } from "./email-composer-drafting.component";
import {
  ADDRESSEE_OPTIONS,
  AddresseeType,
  ArticleBlock,
  BATCH_SEND_JOB_LOST_MESSAGE,
  BatchSendEntryStatus,
  BatchSendProgress,
  BatchSendStatus,
  BatchTransactionalSendRequest,
  BRANDING_MODE_OPTIONS,
  BrandingMode,
  CommitteeFileEmailInclude,
  ComposerAddSectionAction,
  ComposerExternalRecipient,
  ComposerFragment,
  ComposerFragmentKind,
  ComposerSaveAction,
  ComposerShowAction,
  DEFAULT_COLUMN_GAP_PX,
  DragHoverPosition,
  EMAIL_COMPOSER_STEPS,
  EmailComposerContextSource,
  EmailComposerDraftingMode,
  EmailComposerState,
  EmailComposerStepKey,
  EmailComposition,
  EmailCompositionKind,
  EmailCompositionStatus,
  EmailCompositionSummary,
  EventInclusionMode,
  EventListingPreview,
  MERGE_FIELD_CATALOGUE,
  MergeFieldGroup,
  PreviewStepDirection,
  PriorSendExclusion,
  PROMOTIONAL_LANGUAGE_PATTERN,
  RecipientAddressMode,
  RecipientField,
  RecipientMode,
  REPLY_OR_FORWARD_SUBJECT_PATTERN,
  SectionDividerStyle,
  SendingChannel,
  UNBRANDED_HARD_CAP_RECIPIENTS,
  UNBRANDED_LONG_BODY_CHAR_THRESHOLD,
  UNBRANDED_RECIPIENT_LIST_ERROR,
  EmailComposerRecipientEntry,
  MEMBER_SEND_BLOCK_REASON_LABELS,
  MemberSendBlockReason,
  NO_UNAVAILABLE_RECIPIENTS,
  UnavailableRecipient,
  UnavailableRecipientsSnapshot,
  ValidationError,
  ValidationErrorWithLink,
  VOLUNTEER_MERGE_FIELD_CATALOGUE
} from "../../models/email-composer.model";
import { EmailComposerDraftingService } from "../../services/email-composer/email-composer-drafting.service";
import {
  EMAIL_COMPOSER_EVENT_QUERY_SPECS,
  EmailComposerEventSelectionService
} from "../../services/email-composer/email-composer-event-selection.service";
import { encodedQueryParams, QUERY_BOOLEAN, QUERY_ID, QUERY_KEBAB, QUERY_NUMBER, QUERY_TEXT, queryEnum, QueryParamSpecs, QueryParamValues, queryValueFrom } from "../../functions/query-params";
import { kebabValue, valueForKebab } from "../../functions/query-value-codec";
import { EmailComposerDocumentComponent } from "./email-composer-document.component";
import { EmailComposerDocumentsService } from "../../services/email-composer/email-composer-documents.service";
import { FocusInputDirective } from "../../modules/common/focus-input/focus-input.directive";
import { SuppressAutofillDirective } from "../../modules/common/suppress-autofill/suppress-autofill.directive";
import { AlertMessageComponent } from "../../modules/common/alert-panel/alert-message";
import { EmailComposerRecipientsComponent } from "./email-composer-recipients.component";
import { EmailComposerSessionService } from "../../services/email-composer/email-composer-session.service";
import { EMAIL_COMPOSER_RECIPIENT_QUERY_SPECS, EmailComposerRecipientsService } from "../../services/email-composer/email-composer-recipients.service";
import {
  EmailComposerRecipientResolutionService
} from "../../services/email-composer/email-composer-recipient-resolution.service";
import {
  EmailComposerRecipientSourcesService
} from "../../services/email-composer/email-composer-recipient-sources.service";
import {
  EmailComposerUpdateSettingsService
} from "../../services/email-composer/email-composer-update-settings.service";
import { EmailComposerAttachmentsComponent } from "./email-composer-attachments.component";
import {
  EmailCompositionListComponent
} from "../../modules/common/email-compositions/email-composition-list.component";
import { EmailComposerFragmentsComponent } from "./email-composer-fragments.component";
import { EmailComposerFragmentsService } from "../../services/email-composer/email-composer-fragments.service";
import { EmailComposerEventsComponent } from "./email-composer-events.component";
import { applyMediaSelection, clampMediaIndex } from "../../functions/email-composer-event-media";
import { AdminMembersPath, AdminPath } from "../../models/admin-route-paths.model";
import { EM_DASH_WITH_SPACES, PathSegment } from "../../models/content-text.model";
import { RouterHistoryService } from "../../services/router-history.service";
import {
  ChangeDetectorRef,
  Component,
  DoCheck,
  ElementRef,
  HostListener,
  inject,
  NgZone,
  OnDestroy,
  OnInit,
  QueryList,
  ViewChild,
  ViewChildren
} from "@angular/core";
import { ActivatedRoute, ParamMap, Params, Router, RouterLink } from "@angular/router";
import { NgClass, NgTemplateOutlet } from "@angular/common";
import { FormsModule } from "@angular/forms";
import { firstValueFrom, Subscription } from "rxjs";
import { VolunteerManagementService } from "../../services/volunteer-management.service";
import { volunteerAudience } from "../../functions/volunteer-audiences";
import {
  VolunteerAudience,
  VolunteerAudienceCriteria,
  VolunteerAudienceType,
  VolunteerLetterType,
  VolunteerManagementSnapshot,
  VolunteerParish,
  VolunteerWorkspaceView
} from "../../models/volunteer-management.model";
import { volunteerLetterSeed } from "../../functions/volunteer-letters";
import { volunteerMergeFieldsFor } from "../../functions/volunteer-management";
import { HttpClient } from "@angular/common/http";
import { MemberResourcesReferenceDataService } from "../../services/member/member-resources-reference-data.service";
import { cloneDeep, isBoolean, isNumber, isString, last, pickBy, uniqBy, values } from "es-toolkit/compat";
import { PageService } from "../../services/page.service";
import { NgxLoggerLevel } from "ngx-logger";
import {
  faAngleDoubleLeft,
  faAngleDoubleRight,
  faAngleLeft,
  faAngleRight,
  faArrowLeft,
  faArrowRight,
  faArrowRotateLeft,
  faBookOpen,
  faCheckCircle,
  faChevronDown,
  faChevronRight,
  faCircleInfo,
  faCompress,
  faEnvelope,
  faExpand,
  faFile,
  faFileLines,
  faFolderOpen,
  faGear,
  faLock,
  faPaperPlane,
  faPenToSquare,
  faPlus,
  faPrint,
  faRotateLeft,
  faSpinner,
  faTableColumns,
  faTrash,
  faTriangleExclamation,
  faUsers,
  faXmark,
  faSignature,
  faCopy,
  faFloppyDisk
} from "@fortawesome/free-solid-svg-icons";
import { markdownWithChosenSignature, markdownWithSignature, signatureForNewEmails, signaturesSavedAs, withSignatureForNewEmails } from "../../functions/email-composer-signature";
import { generateUid } from "../../functions/numbers";
import { ThumbnailHeadingFrameComponent } from "../../modules/common/thumbnail-heading-frame/thumbnail-heading-frame";
import { FontAwesomeModule } from "@fortawesome/angular-fontawesome";
import { Step, StepList, StepPanel, StepPanels, Stepper, StepperModule } from "primeng/stepper";
import { Logger, LoggerFactory } from "../../services/logger-factory.service";
import { NotifierService } from "../../services/notifier.service";
import { ComposerLeaveCheck } from "../../guards/composer-leave-guard";
import { PageComponent } from "../../page/page.component";
import { EmailSignature, Member } from "../../models/member.model";
import { siteMemberLabel } from "../../functions/site-membership";
import {
  appendUniqueRecipients,
  composerRecipientsChosen,
  composerRecipientKeepingTypedRoleAddress,
  batchSendJobWasLost,
  COMPOSER_SUBJECT_REQUIRED_MESSAGE,
  composerCommitteeRecipients,
  composerContentHasPersonalisation,
  composerRecipientAddressesArePrivate,
  composerRecipientCount,
  composerSendProgressDescription,
  composerRecipientsFromStorage,
  composerSharesRecipientHeaders,
  defaultAddresseeTypeForBranding,
  defaultEmailComposerState,
  defaultNewsletterSettings,
  defaultReleaseNoteUpdateSettings,
  dividerHtml,
  findRecycledTrackingUrls,
  fragmentIdsWithContent,
  releaseNoteUpdateSettingsFrom,
  releaseNoteUpdateSubject
} from "../../functions/email-composer";
import { campaignAttachmentSentName, campaignAttachmentZipEntryNames } from "../../functions/email-attachment-names";
import { committeeFileEmailHtml, hasCommitteeDocumentContent } from "../../functions/committee-file-email";
import { AiService } from "../../services/ai/ai.service";
import { RESEND_WITHIN_PERIOD_LABEL } from "../../functions/newsletter-purpose";
import {
  COMMITTEE_ROLE_CAMPAIGN_EXCLUSION_LIST_NAME,
  ComposerRoleDefaults,
  CreateCampaignRequest,
  emailAttachmentSupported,
  MemberSelection,
  NotificationConfig,
  notificationBodyHasContent,
  SendSmtpEmailParams,
  SendStatus,
  StatusMappedResponseSingleInput,
  TemplateRenderRequest
} from "../../models/mail.model";
import { toCampaignContactTokens } from "../../common/campaign-contact-tokens";
import { MailMessagingService } from "../../services/mail/mail-messaging.service";
import { MailService } from "../../services/mail/mail.service";
import { MailListUpdaterService } from "../../services/mail/mail-list-updater.service";
import { MemberService } from "../../services/member/member.service";
import { MemberLoginService } from "../../services/member/member-login.service";
import { SystemConfigService } from "../../services/system/system-config.service";
import { notificationConfigIdFor } from "../../functions/event-type-notification-config";
import { SalesforceConfigService } from "../../services/salesforce/salesforce-config.service";
import { StringUtilsService } from "../../services/string-utils.service";
import { ListSubscriberService } from "../../services/mail/list-subscriber.service";
import { UrlService } from "../../services/url.service";
import { DateUtilsService } from "../../services/date-utils.service";
import { TiptapMarkdownEditor } from "../../modules/common/tiptap-editor/tiptap-markdown-editor";
import { ButtonDropdownComponent } from "../../modules/common/button-dropdown/button-dropdown";
import { ButtonDropdownItem, ButtonDropdownItemType } from "../../models/button-dropdown.model";
import { MaximisablePanelComponent } from "../../modules/common/maximisable-panel/maximisable-panel";
import { AlertPanelComponent } from "../../modules/common/alert-panel/alert-panel";
import { MemberAdminModalComponent } from "../admin/member-admin-modal/member-admin-modal.component";
import { ArticleBlockSingleEditor } from "../../modules/common/article-blocks/article-block-single-editor";
import { SectionDividerSelectComponent } from "../../modules/common/section-divider-select/section-divider-select";
import { EmailComposerRenderingService } from "../../services/email-composer/email-composer-rendering.service";
import { EmailComposerSendService } from "../../services/email-composer/email-composer-send.service";
import { InboxReplyHandoffService } from "../../services/inbox/inbox-reply-handoff.service";
import { VideoMeetingInviteHandoffService } from "../../services/video-meetings/video-meeting-invite-handoff.service";
import { InboxService } from "../../services/inbox/inbox.service";
import {
  aliasMailboxAddresses,
  inboxMessageMatchingId,
  inboxThreadId,
  newestInboxMessage,
  replyAllRecipients
} from "../../functions/inbox-thread";
import { TiptapPasteEvent } from "../../models/tiptap-editor.model";
import { parseEmailAddressList } from "../../functions/email-addresses";
import { InboxAttachment, InboxReplyComposeResponse } from "../../models/inbox.model";
import TurndownService from "turndown";
import { EmailCompositionsService } from "../../services/email-composer/email-compositions.service";
import { ReleaseNoteUpdateConfigService } from "../../services/email-composer/release-note-update-config.service";
import { NotificationConfigSelectorComponent } from "../admin/system-settings/mail/notification-config-selector";
import { SenderRepliesAndSignoff } from "../admin/send-emails/sender-replies-and-signoff";
import { EmailPreviewComponent } from "../../modules/common/email-preview/email-preview.component";
import { CommitteeDocumentEditor } from "../committee/document/committee-document-editor";
import { SectionToggle } from "../../shared/components/section-toggle";
import { SectionToggleTab } from "../../models/section-toggle.model";
import { EmailComposerProgrammeService } from "../../services/email-composer/email-composer-programme.service";
import { EmailComposerProgrammeComponent } from "./email-composer-programme.component";
import { NotificationDirective } from "../../notifications/common/notification.directive";
import { CommitteeReferenceData } from "../../services/committee/committee-reference-data";
import { CommitteeConfigService } from "../../services/committee/commitee-config.service";

import { CommitteeDocumentLayout, CommitteeFile, GroupEventSummary, Notification } from "../../models/committee.model";
import { DocumentConversionService } from "../../services/committee/document-conversion.service";
import { CONVERTIBLE_DOCUMENT_EXTENSIONS } from "../../models/aws-object.model";
import { CommitteeDisplayService } from "../committee/committee-display.service";
import { ExternalRecipientService } from "../../services/external-recipient/external-recipient.service";
import { DateValue } from "../../models/date.model";
import {
  CommitteeNotificationDetailsComponent
} from "../../notifications/committee/templates/committee-notification-details.component";
import { DisplayDatePipe } from "../../pipes/display-date.pipe";
import { Confirm, ConfirmType, EditMode, StoredValue } from "../../models/ui-actions.model";
import { UiActionsService } from "../../services/ui-actions.service";
import { BsModalService } from "ngx-bootstrap/modal";
import { TooltipDirective } from "ngx-bootstrap/tooltip";
import { DELAYED_TOOLTIP_PROVIDERS } from "../../modules/common/tooltip-config";

import { NgSelectModule } from "@ng-select/ng-select";
import { campaignOverflowNotice } from "../../functions/brevo-campaigns";
import { CampaignOverflowNotice, NGX_BREVO_CAMPAIGN_TAG } from "../../models/brevo-campaign-queue.model";
import { ScheduledTaskId } from "../../models/scheduled-task.model";
import { ScheduledTaskService } from "../../services/scheduled-task.service";
import { personaliseGuestMeetingLinksInHtml } from "../../functions/video-meeting-invite";
import { joinNotificationSubject } from "../../functions/notification-subject";
import { StickyControlsDirective } from "../../modules/common/tiptap-editor/sticky-controls.directive";

const HIDDEN_STYLE_PATTERN = /display\s*:\s*none|visibility\s*:\s*hidden|font-size\s*:\s*0|max-height\s*:\s*0/i;
const TRACKING_PIXEL_MAX_DIMENSION = 2;
const EMAIL_COMPOSER_QUERY_SPECS: QueryParamSpecs = {
  ...EMAIL_COMPOSER_EVENT_QUERY_SPECS,
  ...EMAIL_COMPOSER_RECIPIENT_QUERY_SPECS,
  [StoredValue.BRANDING]: queryEnum(BrandingMode),
  [StoredValue.DIVIDER]: queryEnum(SectionDividerStyle),
  [StoredValue.AUDIENCE]: queryEnum(VolunteerAudienceType),
  [StoredValue.AUTHORITY]: QUERY_ID,
  [StoredValue.BATCH_SEND_JOB_ID]: QUERY_ID,
  [StoredValue.COMMITTEE_FILE]: QUERY_ID,
  [StoredValue.CONFIG_ID]: QUERY_KEBAB,
  [StoredValue.CONFIGURE]: QUERY_BOOLEAN,
  [StoredValue.COPY_OF]: QUERY_ID,
  [StoredValue.DRAFT_ID]: QUERY_ID,
  [StoredValue.EVENT]: QUERY_ID,
  [StoredValue.FORWARD]: QUERY_BOOLEAN,
  [StoredValue.GROUP]: QUERY_ID,
  [StoredValue.LETTER]: queryEnum(VolunteerLetterType),
  [StoredValue.MAXIMISE]: QUERY_BOOLEAN,
  [StoredValue.MEMBER]: QUERY_ID,
  [StoredValue.MESSAGE]: QUERY_ID,
  [StoredValue.REPLY_ALL]: QUERY_BOOLEAN,
  [StoredValue.SECTOR]: QUERY_ID,
  [StoredValue.SOURCE_PAGE]: QUERY_TEXT,
  [StoredValue.TAB]: queryEnum(EmailComposerStepKey),
  [StoredValue.THREAD]: QUERY_ID
};

const LINKED_PAGE_QUERY_SPECS: QueryParamSpecs = {
  [StoredValue.CONFIGURATION]: QUERY_KEBAB,
  [StoredValue.SEARCH]: QUERY_TEXT,
  [StoredValue.TAB]: QUERY_KEBAB
};

function emailComposerQueryValue(queryParams: ParamMap, key: StoredValue): string | null {
  return queryValueFrom(queryParams, key, EMAIL_COMPOSER_QUERY_SPECS[key]);
}

const ENTRY_POINT_QUERY_KEYS: StoredValue[] = [
  StoredValue.EVENT,
  StoredValue.COMMITTEE_FILE,
  StoredValue.SOURCE_PAGE,
  StoredValue.AUDIENCE,
  StoredValue.MEMBER,
  StoredValue.CONFIG_ID,
  StoredValue.DRAFT_ID,
  StoredValue.COPY_OF
];

export function openedDirectly(queryParams: ParamMap, pathParams: ParamMap): boolean {
  return !pathParams.get(StoredValue.COMMITTEE_EVENT_ID)
    && ENTRY_POINT_QUERY_KEYS.every(key => !emailComposerQueryValue(queryParams, key));
}
@Component({
  selector: "app-email-composer",
  styleUrls: ["./email-composer.sass"],
  host: {
    "[attr.data-sticky-offset-root]": "''"
  },
  providers: [ComposerMessagePreferencesService,
    EmailComposerDocumentsService,
    EmailComposerProgrammeService,
    EmailComposerSessionService,
    EmailComposerMemberDirectoryService,
    EmailComposerRecipientSourcesService,
    EmailComposerRecipientResolutionService,
    EmailComposerRecipientsService,
    EmailComposerUpdateSettingsService,
    EmailComposerFragmentsService,
    EmailComposerDraftingService,
    EmailComposerSenderService,
    EmailComposerEventSelectionService,
    ...DELAYED_TOOLTIP_PROVIDERS
  ],
  imports: [
    EmailComposerSendDetailsComponent,
    ThumbnailHeadingFrameComponent,
    EmailComposerDraftingComponent,
    EmailComposerDocumentComponent,
    EmailComposerProgrammeComponent,
    FocusInputDirective,
    SuppressAutofillDirective,
    AlertMessageComponent,
    EmailComposerRecipientsComponent, EmailComposerAttachmentsComponent, EmailCompositionListComponent, EmailComposerFragmentsComponent, EmailComposerEventsComponent,
    PageComponent,
    AlertPanelComponent,
    FormsModule,
    NgClass,
    NgTemplateOutlet,
    FontAwesomeModule,
    StepperModule,
    Stepper,
    Step,
    StepList,
    StepPanel,
    StepPanels,
    TooltipDirective,
    NgSelectModule,
    TiptapMarkdownEditor,
    StickyControlsDirective,
    ButtonDropdownComponent,
    MaximisablePanelComponent,
    SectionDividerSelectComponent,
    ArticleBlockSingleEditor,
    NotificationConfigSelectorComponent,
    SenderRepliesAndSignoff,
    EmailPreviewComponent,
    CommitteeDocumentEditor,
    SectionToggle,
    NotificationDirective,
    CommitteeNotificationDetailsComponent,
    DisplayDatePipe,
    RouterLink,
  ],
  template: `
    <app-page autoTitle pageTitle="Email Composer" [showTitle]="false">
      <ng-template #subjectCorrection let-outcome="outcome">
        <span><a href="" (click)="$event.preventDefault(); goToCompose()">Update the subject</a>@if (outcome) { before sending so recipients don't see {{ outcome }}.}</span>
      </ng-template>
      <ng-template #subjectRequiredValidation>
        {{ subjectRequiredMessage }}.
      </ng-template>
      <ng-template #composeValidationErrors>
        @for (error of composeStepErrors(); track error) {
          <div>
            @if (error === subjectRequiredMessage) {
              <ng-container *ngTemplateOutlet="subjectRequiredValidation"/>
            } @else {
              {{ error }}
            }
          </div>
        }
      </ng-template>
      <app-maximisable-panel #composerPanel="maximisablePanel" [showToggleButton]="false">
      <div panelControls class="composer-workspace-bar">
        <div class="composer-workspace-heading">
          <div class="composer-workspace-title-row">
            <h1 class="composer-workspace-title">Email Composer</h1>
            <button type="button" class="btn btn-quiet btn-icon flex-shrink-0"
                    aria-label="Composer settings"
                    [attr.aria-expanded]="composerSettingsOpen"
                    aria-controls="composer-settings-panel"
                    tooltip="Composer settings"
                    placement="bottom"
                    (click)="toggleComposerSettings($event)">
              <fa-icon [icon]="faGear"/>
            </button>
          </div>
          @if (currentComposition) {
            <div class="composer-workspace-status">{{ lastSavedDescription() }}</div>
          }
          @if (composerSettingsOpen) {
            <div id="composer-settings-panel" class="thumbnail-heading-frame thumbnail-heading-frame-compact mt-2 mb-0 composer-settings-frame"
                 (click)="$event.stopPropagation()">
              <div class="thumbnail-heading">Composer settings</div>
              <div class="d-flex align-items-center gap-2 mb-2">
                <label class="form-check mb-0 composer-remember-messages-label">
                  <input class="form-check-input" type="checkbox" [ngModel]="messagePreferences.remember"
                         (ngModelChange)="messagePreferences.setRemember($event)">
                  <span class="form-check-label">Remember dismissed messages</span>
                </label>
                <button type="button" class="btn-icon composer-restore-messages" tooltip="Restore dismissed messages" container="body" aria-label="Restore dismissed messages" (click)="restoreComposerMessages()"><fa-icon [icon]="faRotateLeft"/></button>
              </div>
              <p class="text-muted small">Dismissed messages stay hidden on this browser. Messages appear again whenever something prevents you from continuing.</p>
              <label class="form-check mb-2">
                <input class="form-check-input" type="checkbox" id="composer-remember-branding"
                       [ngModel]="rememberBranding"
                       (ngModelChange)="setRememberBranding($event)">
                <span class="form-check-label">Remember last email type</span>
              </label>
              <ul class="text-muted small mb-3 ps-3">
                <li>On: a new email starts with the last type you used</li>
                <li>Off: a new email starts with {{ defaultNewEmailTypeHint() }}</li>
              </ul>
              <label class="form-check mb-2">
                <input class="form-check-input" type="checkbox" id="composer-confirm-send"
                       [ngModel]="confirmSend"
                       (ngModelChange)="setConfirmSend($event)">
                <span class="form-check-label">Confirm before send</span>
              </label>
              <p class="text-muted small mb-3">An extra Confirm send step after you press Send. Leave this on unless you want Send to go immediately.</p>
              <label class="form-check mb-2">
                <input class="form-check-input" type="checkbox" id="composer-warn-unsaved"
                       [ngModel]="warnUnsaved"
                       (ngModelChange)="setWarnUnsaved($event)">
                <span class="form-check-label">Warn before leaving with unsaved work</span>
              </label>
              <p class="text-muted small mb-0">Asks before you leave the composer if this email has not been saved or sent.</p>
            </div>
          }
        </div>
      </div>
      @let recipientsValidationVisible = stepperActiveTab === EmailComposerStepKey.RECIPIENTS && !emptyWorkflowNextConfig() && (!!session.recipientProblem || recipientsStepErrors().length > 0 || priorSendExclusions.length > 0);
      @let templateValidationVisible = stepperActiveTab === EmailComposerStepKey.TEMPLATE && templateStepErrors().length > 0;
      @let composeUnbrandedNoRecipients = state.brandingMode === BrandingMode.UNBRANDED && !recipientsStepValid();
      @let composeValidationVisible = stepperActiveTab === EmailComposerStepKey.COMPOSE && composeUnbrandedNoRecipients;
      @let unbrandedSenderOnTemplateStep = state.brandingMode === BrandingMode.UNBRANDED && stepperActiveTab === EmailComposerStepKey.TEMPLATE;
      @let unbrandedSenderReady = unbrandedSenderOnTemplateStep && !!sender.unbrandedSenderInfo().email && !unbrandedSenderAlertDismissed;
      @let unbrandedSenderLoading = unbrandedSenderOnTemplateStep && !sender.unbrandedSenderInfo().email && !unbrandedSenderCheckReady();
      @let recipientAddressesPrivateVisible = recipientAddressesArePrivate() && !sendComplete() && !recipientAddressesPrivateAlertDismissed;
        <ng-template #templateStatusErrors>
          @for (error of templateStepErrors(); track $index) {
            <div>
                      @if (isPlainError(error)) {
                        {{ error }}
                      } @else {
                        <span>{{ error.before }}</span><a [routerLink]="error.linkRouterLink"
                                                          [queryParams]="error.linkQueryParams"
                                                          [target]="error.linkTarget ?? null">{{ error.linkText }}</a>@if (error.after) {
                          <span>{{ error.after }}</span>
                        }
                      }
            </div>
          }
        </ng-template>
        <ng-template #composerStatusAlerts>
          <app-alert-panel grouped compact
                           [attr.role]="composerHydrating() || drafting.creatingReleaseNoteUpdate ? 'status' : null"
                           [attr.aria-live]="composerHydrating() || drafting.creatingReleaseNoteUpdate ? 'polite' : null">
            @if (session.notifyTarget.showAlert) {
              <app-alert-message [title]="session.notifyTarget.alertTitle || 'Composer'"
                                 [icon]="session.notifyTarget.alert?.icon || faCheckCircle"
                                 [messageKey]="session.notifyTarget.alertMessage || session.notifyTarget.alertTitle || ''">
                @if (session.notifyTarget.alertMessage) {
                  {{ session.notifyTarget.alertMessage }}
                }
              </app-alert-message>
            }
            @if (drafting.creatingReleaseNoteUpdate) {
              <app-alert-message [messageKey]="state.subject + (state.notificationConfig?.subject?.text || '')"
                                 title="Generating update…" [icon]="faSpinner" [spinning]="true">

                <div>
                  <div>Reading the release notes, preparing the summary and setting up Compose. You will be taken there
                    automatically when it is ready.
                  </div>
                </div>

              </app-alert-message>
            } @else {
              @if (unbrandedSenderReady || unbrandedSenderLoading) {
                <app-alert-message [messageKey]="state.subject + (state.notificationConfig?.subject?.text || '')"
                                   title="{{ composerStatusTitle(unbrandedSenderReady, unbrandedSenderLoading, templateValidationVisible) }}">

                  <div>
                    @if (unbrandedSenderLoading) {
                      <div>Checking which committee role will send this email.</div>
                    }
                    @if (unbrandedSenderReady) {
                      <div>Unbranded emails will go from {{ sender.unbrandedSenderInfo().name }} &lt;{{ sender.unbrandedSenderInfo().email }}&gt;. Sign off the email
                        however you like in the body.
                      </div>
                }
                    @if (templateValidationVisible) {
                      <ng-container *ngTemplateOutlet="templateStatusErrors"/>
                    }
                  </div>

                </app-alert-message>
            }
            @if (templateValidationVisible && !(unbrandedSenderReady || unbrandedSenderLoading)) {
              <app-alert-message [messageKey]="state.subject + (state.notificationConfig?.subject?.text || '')"
                                 title="Before you can continue">

                <div>
                  <ng-container *ngTemplateOutlet="templateStatusErrors"/>
                </div>

              </app-alert-message>
            }
            @if (emptyWorkflowNextConfig(); as next) {
              <app-alert-message title="No members remain for this workflow step" [messageKey]="state.notificationConfig?.id"
                                 actionLabel="Continue to {{ next.subject?.text }}"
                                 (action)="continueToNextConfig(next)">
                Next will open "{{ next.subject?.text }}". This step will not send an email or run its post-send actions.
              </app-alert-message>
            }
            @if (precedingConfig(); as preceding) {
              <app-alert-message [messageKey]="state.subject + (state.notificationConfig?.subject?.text || '')"
                                 title="&quot;{{ state.notificationConfig?.subject?.text }}&quot; is usually sent after &quot;{{ preceding.subject?.text }}&quot;"
                                 actionLabel="Start with &quot;{{ preceding.subject?.text }}&quot;"
                                 (action)="onEmailConfigChanged(preceding)">

                <div>
                  <div>The "{{ preceding.subject?.text }}" email type is set to run this email as its next step, so
                    normally you would start there.
                  </div>
                  <div>Send this on its own only if that step has already been done.</div>
                </div>


              </app-alert-message>
            }
              @if (recipientSources.bulkDeletionPending()) {
                <app-alert-message [messageKey]="state.subject + (state.notificationConfig?.subject?.text || '')"
                                   title="This email workflow deletes its recipients">

                  <div>
                    The "{{ state.notificationConfig?.subject?.text }}" email type will permanently delete its recipients from the database once the email has gone out. This cannot be undone. {{ stringUtils.pluraliseWithCount(bulkDeletionMemberCount(), "member") }} will be removed after the send.
                  </div>

                </app-alert-message>
            }
              @if (recipientSources.memberDisablePending()) {
                <app-alert-message [messageKey]="state.subject + (state.notificationConfig?.subject?.text || '')"
                                   title="This email workflow disables its recipients">

                  <div>
                    The "{{ state.notificationConfig?.subject?.text }}" email type will untick Approved {{ siteMemberLabel() }} for its recipients once the email has gone out. {{ stringUtils.pluraliseWithCount(bulkDeletionMemberCount(), "member") }} will be disabled after the send.
                  </div>

                </app-alert-message>
            }
            @if (recipientsValidationVisible) {
              @if (session.recipientProblem) {
                <app-alert-message title="Recipient not added" [messageKey]="session.recipientProblem">
                  <div>{{ session.recipientProblem }}</div>
                </app-alert-message>
              }
              @if (recipientsStepErrors().length > 0) {
                <app-alert-message title="Before you can continue" [messageKey]="recipientsStepErrors().join()">
                  <div>
                    @for (error of recipientsStepErrors(); track error) {
                      <div>{{ error }}</div>
                    }
                  </div>
                </app-alert-message>
              }
              @if (priorSendExclusions.length > 0) {
                <app-alert-message title="Previously sent recipients" [messageKey]="priorSendDateRangeLabel()"
                                   [actionLabel]="priorSendDetailsExpanded ? 'Hide who' : 'Show who'" (action)="togglePriorSendDetails()">
                  <div>
                  @if (!includeAlreadySent) {
                    {{ priorSendExclusions.length }} {{ priorSendExclusions.length === 1 ? "member was" : "members were" }} excluded because they already received this email{{ priorSendDateRangeLabel() }}.
                  } @else {
                    Including {{ priorSendExclusions.length }} already-sent {{ priorSendExclusions.length === 1 ? "member" : "members" }} in this re-send (originally sent{{ priorSendDateRangeLabel() }}).
                  }

                  </div>
                <div alertDetails>
                @if (priorSendDetailsExpanded) {
                  <div>
                    @for (exclusion of priorSendExclusions; track exclusion.memberId) {
                      <div>{{ exclusion.name }} -
                        sent {{ priorSendDateLabel(exclusion.sentAt) }}
                      </div>
                    }
                  </div>
                }
                <div class="form-check mt-2">
                  <input class="form-check-input"
                         type="checkbox"
                         id="include-already-sent"
                         [checked]="includeAlreadySent"
                         (change)="toggleIncludeAlreadySent()">
                  <label class="form-check-label small" for="include-already-sent">Re-send to members already sent this email</label>
                </div>
                </div>
                </app-alert-message>
              }
            }
            @if (composeValidationVisible) {
              <app-alert-message [messageKey]="state.subject + (state.notificationConfig?.subject?.text || '')"
                                 title="Before you can continue">

                <div>
                @if (composeUnbrandedNoRecipients) {
                  <div>Paste a forwarded email (with <code>To:</code>, <code>Cc:</code>, <code>Subject:</code> headers)
                    into the body below and confirm the prompt to use its addresses and subject, or go back to the
                    Recipients step to add them by hand.
                  </div>
                }
                </div>

              </app-alert-message>
            }
            @if (stepperActiveTab === EmailComposerStepKey.COMPOSE && !state.subject?.trim()) {
              <app-alert-message [messageKey]="state.subject" [title]="subjectRequiredMessage">
                <ng-container *ngTemplateOutlet="subjectCorrection"/>
              </app-alert-message>
            }
            @if (subjectStartsWithCopyOf()) {
              <app-alert-message [messageKey]="state.subject + (state.notificationConfig?.subject?.text || '')"
                                 title="Subject still says &quot;Copy of …&quot;">
                <ng-container *ngTemplateOutlet="subjectCorrection; context: {outcome: 'a generated heading'}"/>
              </app-alert-message>
            }
            @if (subjectUnchangedFromDefault()) {
              <app-alert-message [messageKey]="state.subject" title="Subject still has the default text">
                <div>The subject is still "{{ state.subject }}", filled in by this email type.
                  <ng-container *ngTemplateOutlet="subjectCorrection; context: {outcome: 'a generated heading'}"/>
                </div>
              </app-alert-message>
            }
            }


      @if (recipientAddressesPrivateVisible) {
        <app-alert-message title="Recipient addresses are private"
                           (dismissedChange)="dismissRecipientAddressesPrivateAlert()">
          @if (recipientResolution.sendingAsCampaign()) {
            Brevo sends this campaign separately to each subscriber on {{ recipientCountSummary(false) }}. Names and email addresses are not shown to other recipients. Click the list to see who is on it.
          } @else {
            Each person receives their own copy. Names and email addresses are not shown to other recipients.
          }
        </app-alert-message>
      } @else if (canShareRecipientAddressesOnTo() && recipientResolution.totalRecipientCount() > 1 && !sendComplete() && !recipientAddressesPrivateAlertDismissed) {
        <app-alert-message title="Recipient addresses are shared"
                           (dismissedChange)="dismissRecipientAddressesPrivateAlert()">
          One email is sent using To, Cc and Bcc. Everyone can see the To and Cc recipients. Bcc recipients stay hidden.
        </app-alert-message>
      }


            @if (stepperActiveTab === EmailComposerStepKey.COMPOSE || stepperActiveTab === EmailComposerStepKey.SEND) {
              @if (pendingForwardedHeaderLines.length > 0 && stepperActiveTab === EmailComposerStepKey.COMPOSE) {
                <app-alert-message title="Forwarded email detected" (dismissedChange)="dismissForwardedHeaderOffer()">
                  <div>Recipients and subject were extracted from the headers and placed in the Recipients step and
                    Subject field.
                  </div>
                  <div>The original sender details are included between two horizontal rules. Edit or remove them in the
                    body if you do not want them included.
                  </div>
                  <div>Type your own reply above the first rule.</div>
                </app-alert-message>
              }
              @if (unbrandedListSendBlocked()) {
                <app-alert-message
                  title="Unbranded sends to more than {{ UNBRANDED_HARD_CAP_RECIPIENTS }} recipients are blocked"
                  [messageKey]="recipientCountSummary()" actionLabel="Switch to Branded"
                  [actionIcon]="faArrowRotateLeft" (action)="switchToBrandedFromWarning()">
                  <div>This send is for {{ recipientResolution.totalRecipientCount() }} recipients. At this volume PECR
                    and GDPR require the unsubscribe link and sender identity that the Branded format includes.
                  </div>
                  <div>Switch to Branded mode to continue, or reduce the recipient count.</div>
                </app-alert-message>
              } @else if (showUnbrandedListSendWarning()) {
                <app-alert-message title="This looks like a broadcast rather than a one-to-one reply"
                                   actionLabel="Switch to Branded" [actionIcon]="faArrowRotateLeft"
                                   (action)="switchToBrandedFromWarning()"
                                   (dismissedChange)="dismissUnbrandedListSendWarning()">
                  <div>Branded format includes the unsubscribe link and sender identity that PECR and GDPR require for
                    marketing-style sends to a list. Unbranded omits both, so it is best kept for replies and one-to-few
                    correspondence.
                  </div>
                  @for (reason of unbrandedListSendWarningReasons(); track reason) {
                    <div>{{ reason }}</div>
                  }
                </app-alert-message>
              }
            }
            @if (stepperActiveTab === EmailComposerStepKey.REVIEW || stepperActiveTab === EmailComposerStepKey.SEND) {
              @if (campaignQueueNotice(); as notice) {
                <app-alert-message [title]="notice.title" [messageKey]="notice.message">{{ notice.message }}
                </app-alert-message>
              }
            }
            @if (stepperActiveTab === EmailComposerStepKey.TEMPLATE || stepperActiveTab === EmailComposerStepKey.COMPOSE) {
              @if (newsletterMode()) {
                <app-alert-message [title]="drafting.newsletterWindowTitle()"
                                   [messageKey]="drafting.newsletterWindowDescription()">
                  {{ drafting.newsletterWindowDescription() }}
                  @if (drafting.previousNewsletterExists()) {
                    <a href="" class="ms-1" (click)="$event.preventDefault(); drafting.ignorePreviousNewsletter()">{{ resendWithinPeriodLabel }}</a>
                  }
                </app-alert-message>
              } @else if (releaseNoteUpdateMode() && !drafting.creatingReleaseNoteUpdate) {
                <app-alert-message [title]="updateSettings.releaseNoteUpdateWindowTitle(state, session.currentDraftId)"
                                   [messageKey]="updateSettings.releaseNoteUpdateWindowDescription(state, session.currentDraftId)">
                  {{ updateSettings.releaseNoteUpdateWindowDescription(state, session.currentDraftId) }} The drafted copy stays
                  editable on Compose, and nothing is sent until you review it.
                </app-alert-message>
              }
            }
            @if (stepperActiveTab === EmailComposerStepKey.SEND) {
              @if (sendRefusalMessage(); as message) {
                <app-alert-message title="Sending is switched off for this site" [messageKey]="message">
                  <div>{{ message }}</div>
                  <div>Nothing will be sent until it is switched back on. A site administrator can check Mail Settings →
                    API, and the platform administrator if sending has been suspended centrally.
                  </div>
                </app-alert-message>
              }
              @if (sendInProgress) {
                <app-alert-message [title]="sendProgressDescription()" [icon]="faSpinner" [spinning]="true"/>
              }
              @if (batchJobLost) {
                <app-alert-message title="This send can no longer be tracked">
                  <div>Refresh the composer and try again. Recipients already sent cannot be recalled.</div>
                  <div class="mt-2 d-flex flex-wrap gap-2">
                    <button type="button" class="btn btn-primary" (click)="saveDraftAndRestartComposerSession()">Save draft and refresh</button>
                    <button type="button" class="btn btn-quiet" (click)="restartComposerSession()">Refresh composer</button>
                  </div>
                </app-alert-message>
              } @else if (batchProgress?.status === BatchSendStatus.FAILED) {
                <app-alert-message title="Send failed" [messageKey]="batchProgress.errorMessage || 'send-failed'">
                  {{ batchProgress.errorMessage || "The send stopped before it finished." }}
                </app-alert-message>
              }
              @if (batchProgress && nextConfigAfterSend) {
                <app-alert-message title="Next step: {{ nextConfigAfterSend.subject?.text }}"
                                   actionLabel="Continue to {{ nextConfigAfterSend.subject?.text }}"
                                   (action)="continueToNextConfig()">
                  This email type is set to run "{{ nextConfigAfterSend.subject?.text }}" afterwards. Continue to select
                  its recipients and send it.
                </app-alert-message>
              }
            }
            @if (session.attachmentWarning && stepperActiveTab === EmailComposerStepKey.COMPOSE) {
              <app-alert-message title="Attachments"
                                 [messageKey]="session.attachmentWarning">{{ session.attachmentWarning }}
              </app-alert-message>
            }
            @if (stepperActiveTab === EmailComposerStepKey.RECIPIENTS && !recipientResolution.sendingAsCampaign() && state.brandingMode === BrandingMode.UNBRANDED && recipients.replyCcSuggestion.length > 0) {
              <app-alert-message title="Replying from a shared inbox"
                                 (dismissedChange)="recipients.replyCcSuggestion = []">
                <span>Also Cc the other roles?
                  <a class="ms-2 me-2" href="" (click)="$event.preventDefault(); recipients.applyReplyCcSuggestion()">Cc All</a>
                  @for (suggestion of recipients.replyCcSuggestion; track suggestion.email) {
                    <a class="me-2" href="" (click)="$event.preventDefault(); recipients.applyReplyCcSuggestion(suggestion)">{{ suggestion.name || suggestion.email }}</a>
                  }
                </span>
              </app-alert-message>
            }
        </app-alert-panel>

      </ng-template>
      @if (composerHydrating()) {
        <app-alert-panel grouped compact class="composer-hydration-alert mb-3" role="status" aria-live="polite">
          <app-alert-message [messageKey]="composerHydrationTitle()"
                             [title]="composerHydrationTitle()" [icon]="faSpinner" [spinning]="true">
            <div>
              <div>{{ composerHydrationMessage() }}</div>
            </div>
          </app-alert-message>
        </app-alert-panel>
      }
      @if (!composerHydrating()) {
      <div class="row mb-3">
        <div class="col-sm-12">
          <p-stepper class="mt-3" [value]="$any(stepperActiveTab)" (valueChange)="onStepperValueChange($event)" [linear]="false">
            <div class="composer-sticky-chrome" appStickyControls>
            <p-step-list>
              @for (step of visibleStepperSteps(); let idx = $index; track step.key) {
                <p-step [value]="$any(step.key)" [disabled]="!canAccessStep(step.key)">
                  <div class="email-composer-step-header">
                    <span class="email-composer-step-number">{{ idx + 1 }}</span>
                    <div class="email-composer-step-text">
                      <div class="email-composer-step-label">{{ step.label }}</div>
                      <div class="email-composer-step-hint">{{ stepHint(step.key) }}</div>
                    </div>
                  </div>
                </p-step>
              }
            </p-step-list>
            <div class="email-composer-step-caption">
              <div class="email-composer-step-label">{{ currentStepTitle() }}</div>
              <div class="email-composer-step-hint">{{ stepHint(stepperActiveTab) }}</div>
            </div>
      @let showingSendConfirmation = !sendComplete() && sendConfirm.notificationsOutstanding();
      <div class="composer-workspace-actions gap-2" [class.composer-workspace-confirming]="showingSendConfirmation">
          @if (!sendComplete() || batchJobLost) {
            <button type="button" class="btn btn-quiet"
                    (click)="startNewEmail()"
                    tooltip="Start a new email"
                    placement="bottom">
              <fa-icon [icon]="faFile"/> New
            </button>
            <app-button-dropdown [fullWidth]="true" label="Save"
                                 [icon]="faLock"
                                 [items]="saveMenuItems()"
                                 [defaultItemId]="ComposerSaveAction.PRIVATE"
                                 [disabled]="!hasContentToDraft() && !session.currentDraftId"
                                 (itemSelect)="onSaveMenu($event)"/>
            @if (session.currentDraftId) {
              <button type="button" class="btn btn-quiet"
                      (click)="revertToSavedDraft()"
                      tooltip="Discard unsaved changes and reload the last saved version"
                      placement="bottom">
                <fa-icon [icon]="faArrowRotateLeft"/>Revert
              </button>
            }
            <app-button-dropdown [fullWidth]="true" class="composer-show-menu" label="Show"
                                 [icon]="faFolderOpen"
                                 [items]="showMenuItems()"
                                 (itemSelect)="onShowMenu($event)"/>
          }
            <div class="composer-flow-tools">
            @switch (stepperActiveTab) {
              @case (EmailComposerStepKey.TEMPLATE) {
                <button type="button" class="btn btn-primary" (click)="goNext()" [disabled]="!templateStepValid()" [title]="templateStepValidationMessage()">
                  Next <fa-icon [icon]="faArrowRight"/>
                </button>
              }
              @case (EmailComposerStepKey.RECIPIENTS) {
                <button type="button" class="btn btn-primary" (click)="goPrev()"><fa-icon [icon]="faArrowLeft"/> Back</button>
                <button type="button" class="btn btn-primary" (click)="goNext()" [disabled]="!recipientsAllowCompose() && !emptyWorkflowNextConfig()" [title]="emptyWorkflowNextConfig() ? 'Continue to the next workflow email' : recipientsStepValid() ? '' : recipientsStepValidationMessage()">
                  Next <fa-icon [icon]="faArrowRight"/>
                </button>
              }
              @case (EmailComposerStepKey.COMPOSE) {
                <button type="button" class="btn btn-primary" (click)="goPrev()"><fa-icon [icon]="faArrowLeft"/> Back</button>
                <button type="button" class="btn btn-primary" (click)="goNext()" [disabled]="!canGoToFollowingStep()" [title]="composeStepNextDisabledMessage()">
                  Next <fa-icon [icon]="faArrowRight"/>
                </button>
              }
              @case (EmailComposerStepKey.EVENTS) {
                <button type="button" class="btn btn-primary" (click)="goPrev()"><fa-icon [icon]="faArrowLeft"/> Back</button>
                <button type="button" class="btn btn-primary" (click)="goNext()">Next <fa-icon [icon]="faArrowRight"/></button>
              }
              @case (EmailComposerStepKey.REVIEW) {
                <button type="button" class="btn btn-primary" (click)="goPrev()"><fa-icon [icon]="faArrowLeft"/> Back</button>
                <button type="button" class="btn btn-primary" (click)="goNext()">Next <fa-icon [icon]="faArrowRight"/></button>
              }
              @case (EmailComposerStepKey.SEND) {
                @if (sendComplete()) {
                  @if (nextConfigAfterSend) {
                    <button type="button" class="btn btn-primary composer-workspace-action-wide" (click)="continueToNextConfig()"><fa-icon [icon]="faArrowRight"/> Continue to "{{ nextConfigAfterSend.subject?.text }}"</button>
                  }
                  <button type="button" class="btn btn-primary" (click)="newComposition()"><fa-icon [icon]="faFile"/> Start a new email</button>
                } @else {
                  <button type="button" class="btn btn-primary" (click)="goPrev()" [disabled]="sendInProgress"><fa-icon [icon]="faArrowLeft"/> Back</button>
                }
              }
            }
            </div>
            @if (!sendComplete()) {
              @if (showingSendConfirmation) {
                <button type="button" class="btn btn-primary composer-send-action text-nowrap"
                        (click)="confirmAndSend()"
                        [disabled]="sendInProgress">
                  <fa-icon [icon]="faPaperPlane"/> Confirm send
                </button>
                <button type="button" class="btn btn-quiet"
                        (click)="cancelSendConfirm()"
                        [disabled]="sendInProgress">
                  <fa-icon [icon]="faXmark"/> Cancel
                </button>
              } @else {
                <button type="button" class="btn btn-primary composer-send-action text-nowrap" (click)="armSend()" [disabled]="sendDisabled() || hasSendBlockers()" [title]="'Send ' + sendingChannelLabel()">
                  <fa-icon [icon]="faPaperPlane"/> Send
                </button>
              }
            }
          @if (!showingSendConfirmation) {
            <button type="button" class="btn btn-quiet composer-maximise-toggle" (click)="composerPanel.toggle()"
                    [tooltip]="composerPanel.maximised ? composerPanel.restoreTooltip : composerPanel.maximiseTooltip">
              <fa-icon [icon]="composerPanel.maximised ? faCompress : faExpand"/>{{ composerPanel.maximised ? 'Restore' : 'Maximise' }}
            </button>
          }
          <button type="button" class="btn btn-quiet" (click)="exitComposer()">
            <fa-icon [icon]="faXmark"/>Exit
          </button>
        </div>
            @if (!draftsPanelOpen && !sentEmailsPanelOpen) {
              <ng-container *ngTemplateOutlet="composerStatusAlerts"/>
            }
            </div>
            @if (draftsPanelOpen || sentEmailsPanelOpen || !(stepperActiveTab === EmailComposerStepKey.SEND && campaignSendComplete)) {
              <div class="email-composer-step-title-row">
                <h3 class="email-composer-step-title">{{ draftsPanelOpen ? "Drafts" : sentEmailsPanelOpen ? "Sent" : currentStepTitle() }}</h3>
                @if (!draftsPanelOpen && !sentEmailsPanelOpen && stepperActiveTab === EmailComposerStepKey.REVIEW) {
                  <app-section-toggle class="ms-auto" [tabs]="listingPreviewTabs" [selectedTab]="listingPreview"
                                      [queryParamKey]="StoredValue.EVENT_PREVIEW"
                                      (selectedTabChange)="onListingPreviewChange($event)"/>
                }
              </div>
            }
            @if (draftsPanelOpen || sentEmailsPanelOpen) {
              <app-email-composition-list [records]="draftsPanelOpen ? drafts : sentEmails" [members]="recipientSources.members()" [busy]="sendInProgress"
                                          (open)="openSavedComposition($event.id)" (deleted)="onCompositionsDeleted($event)"/>
            }
            <p-step-panels [class.d-none]="draftsPanelOpen || sentEmailsPanelOpen">
              <p-step-panel [value]="$any(EmailComposerStepKey.RECIPIENTS)">
                <ng-template #content>
                  <ng-container *ngTemplateOutlet="recipientsStep"/>
                </ng-template>
              </p-step-panel>
              <p-step-panel [value]="$any(EmailComposerStepKey.TEMPLATE)">
                <ng-template #content>
                  <ng-container *ngTemplateOutlet="templateStep"/>
                </ng-template>
              </p-step-panel>
              <p-step-panel [value]="$any(EmailComposerStepKey.COMPOSE)">
                <ng-template #content>
                  <ng-container *ngTemplateOutlet="composeStep"/>
                </ng-template>
              </p-step-panel>
              <p-step-panel [value]="$any(EmailComposerStepKey.EVENTS)">
                <ng-template #content>
                  <ng-container *ngTemplateOutlet="eventsStep"/>
                </ng-template>
              </p-step-panel>
              <p-step-panel [value]="$any(EmailComposerStepKey.REVIEW)">
                <ng-template #content>
                  <ng-container *ngTemplateOutlet="reviewStep"/>
                </ng-template>
              </p-step-panel>
              <p-step-panel [value]="$any(EmailComposerStepKey.SEND)">
                <ng-template #content>
                  <ng-container *ngTemplateOutlet="sendStep"/>
                </ng-template>
              </p-step-panel>
            </p-step-panels>
          </p-stepper>
        </div>
      </div>
      }
      <div class="d-none" #eventsContent>
        @if (captureDefaultEventCards && !eventsStepOmitted() && (state.eventInclusion === EventInclusionMode.AUTO_INCLUDE || state.eventInclusion === EventInclusionMode.SINGLE_EVENT) && committeeNotification) {
          <app-committee-notification-details
            [notification]="committeeNotification"
            [members]="recipientSources.members()"
            [sourcePagePath]="state.context?.sourcePagePath ?? ''"
            [sourcePageTitle]="state.context?.sourcePageTitle ?? ''"
            [betweenEventsDivider]="state.betweenEventsDivider"/>
        }
      </div>
      <div class="d-none">
        <ng-template app-notification-directive/>
      </div>
      </app-maximisable-panel>
    </app-page>

    <ng-template #recipientsStep>
      <app-email-composer-recipients [forcedMemberLabel]="forcedMemberLabel()"
                                     [recipientSummary]="recipientCountSummary()"
                                     [includeAlreadySent]="includeAlreadySent" [unavailableReasons]="unavailableRecipientReasons()" (clearForced)="clearForcedMember()"
                                     (openMember)="openMemberRecord($event)"
                                     (openSavedAddress)="openSavedAddress($event)"
                                     (priorSendExclusionsChange)="onPriorSendExclusionsChange($event)"/>
    </ng-template>

    <ng-template #templateStep>
      <div class="email-composer-section" [class.email-composer-section-busy]="drafting.creatingReleaseNoteUpdate"
           [attr.inert]="drafting.creatingReleaseNoteUpdate ? '' : null" [attr.aria-busy]="drafting.creatingReleaseNoteUpdate">
        <p class="text-muted small mb-3">{{ state.brandingMode === BrandingMode.UNBRANDED ? "Choose which of your committee addresses the email is from." : "Pick the email type (which determines the visual template, banner and any built-in content), then choose which of your addresses the email is from, who replies should go to, and which committee roles sign off." }}</p>
        <fieldset class="email-composer-fieldset">
          <legend>Style</legend>
          <div>
            <div class="branding-mode-options">
              @for (option of brandingModeOptions; track option.key) {
                <div class="form-check branding-mode-option">
                  <input class="form-check-input" type="radio" [id]="'branding-' + option.key" name="branding-mode"
                         [checked]="state.brandingMode === option.key"
                         (change)="chooseBrandingMode(option.key)">
                  <label class="form-check-label" [for]="'branding-' + option.key">
                    <strong>{{ option.label }}</strong><span class="text-muted small">{{ EM_DASH_WITH_SPACES }}{{ option.hint }}</span>
                  </label>
                </div>
              }
            </div>
          </div>
        </fieldset>
        @if (state.notificationConfigListing && state.brandingMode !== BrandingMode.UNBRANDED) {
          <fieldset class="email-composer-fieldset">
            <legend>Email type &amp; visual template</legend>
            <app-notification-config-selector
              (emailConfigChanged)="onEmailConfigChanged($event)"
              [notificationConfig]="state.notificationConfig"
              [notificationConfigListing]="state.notificationConfigListing"
              [showBranding]="true"/>
          </fieldset>
        }
        @if (state.notificationConfig && state.brandingMode !== BrandingMode.UNBRANDED) {
          <fieldset class="email-composer-fieldset">
            <legend>Sender, reply to and sign-off</legend>
            <p class="text-muted small mb-2">{{ composerRoleDefaultsHelp() }}</p>
            <app-sender-replies-and-sign-off
              [mailMessagingConfig]="recipientSources.mailMessagingConfig"
              [notificationConfig]="state.notificationConfig"
              [signOffRolesOverride]="state.signoffRoles"
              (signOffRolesOverrideChange)="state.signoffRoles = $event"
              [senderIdentities]="sender.brandedSenderIdentities()"
              [senderEmail]="sender.resolvedBrandedSenderEmail()"
              (senderEmailChange)="sender.onBrandedSenderEmailChange($event)"
              [allowSelectAllAsMe]="true"
              [omitSender]="true"
              omitSenders
              (senderExists)="senderExists = $event"
              (rolesChanged)="onSignoffRolesChanged()"/>
          </fieldset>
        }
        @if (state.brandingMode === BrandingMode.UNBRANDED) {
          @let roleOptions = sender.unbrandedRoleOptions();
          @let senderInfo = sender.unbrandedSenderInfo();
          @if (senderInfo.email) {
            @if (roleOptions.length > 1) {
              <fieldset class="email-composer-fieldset">
                <legend>Send from which committee role?</legend>
                <p class="text-muted small mb-2">You can send this from more than one role - pick which identity recipients should see.</p>
                <ng-select dropdownPosition="bottom" [clearable]="false" [searchable]="false" appendTo="body" [ngModel]="sender.resolvedUnbrandedRole()?.type"
                        (ngModelChange)="sender.onUnbrandedSenderRoleChange($event)">
                  @for (role of roleOptions; track role.type) {
                    <ng-option [value]="role.type">{{ sender.unbrandedRoleLabel(role) }}</ng-option>
                  }
                </ng-select>
              </fieldset>
            }
            @if (sender.unbrandedSenderAddressOptions().length > 1) {
              <fieldset class="email-composer-fieldset">
                <legend>Send from which address?</legend>
                <p class="text-muted small mb-2">This role has more than one email address - pick which one recipients should see.</p>
                <ng-select dropdownPosition="bottom" [clearable]="false" [searchable]="false" appendTo="body" [ngModel]="sender.resolvedUnbrandedSenderEmail()"
                        (ngModelChange)="sender.onUnbrandedSenderEmailChange($event)">
                  @for (choice of sender.unbrandedSenderAddressChoices(); track choice.email) {
                    <ng-option [value]="choice.email">{{ choice.label }}</ng-option>
                  }
                </ng-select>
              </fieldset>
            }
          }
        }
      </div>
    </ng-template>

    <ng-template #composeStep>
      <div class="email-composer-section" [class.email-composer-section-busy]="drafting.creatingReleaseNoteUpdate || drafting.creatingNewsletter"
           [attr.inert]="drafting.creatingReleaseNoteUpdate || drafting.creatingNewsletter ? '' : null"
           [attr.aria-busy]="drafting.creatingReleaseNoteUpdate || drafting.creatingNewsletter">
        <fieldset class="email-composer-fieldset">
          <legend>
            <button type="button" class="btn btn-link p-0 text-decoration-none fw-bold text-reset"
                    (click)="composeSettingsExpanded = !composeSettingsExpanded"
                    [attr.aria-expanded]="composeSettingsExpanded" aria-controls="composer-settings">
              <fa-icon [icon]="composeSettingsExpanded ? faChevronDown : faChevronRight" class="me-1"/>
              Subject, attachments and salutation
            </button>
          </legend>
          <div class="mb-2">
            <label for="composer-mail-title">Subject line</label>
            <input #composerMailTitle id="composer-mail-title" name="composer-mail-title" appSuppressAutofill
                   [appFocusInput]="pendingSubjectFocus"
                   (focusCompleted)="pendingSubjectFocus = false" type="text" class="form-control"
                   [ngModel]="state.subject"
                   (ngModelChange)="onSubjectModelChange($event)"
                   (focus)="holdComposerChangeDetection('subject')"
                   (blur)="releaseComposerChangeDetection('subject')"
                   [class.is-invalid]="!state.subject?.trim()"
                   placeholder="Enter the subject as it will appear in inboxes"
                   (paste)="onSubjectPaste($event)"/>
            <small #subjectRequiredError class="text-danger" [class.d-none]="!!state.subject?.trim()">
              <ng-container *ngTemplateOutlet="subjectRequiredValidation"/>
            </small>
          </div>
          @if (!composeSettingsExpanded) {
            @let attachments = state.attachments ?? [];
            <button type="button" class="email-composer-fieldset-summary" (click)="composeSettingsExpanded = true">
              Attachments:
              @if (attachments.length === 0) {
                None
              } @else {
                @for (attachment of attachments.slice(0, 2); track attachment.url; let last = $last) {
                  {{ attachment.name }}{{ last ? '' : ', ' }}
                }
                @if (attachments.length > 2) { and {{ attachments.length - 2 }} more }
              }
              @if (state.brandingMode !== BrandingMode.UNBRANDED) {
                <span class="ms-2">· Salutation:
                  @for (option of addresseeOptions; track option.key) {
                    @if (state.addresseeType === option.key) { {{ option.label }} }
                  }
                </span>
              }
            </button>
          }
          <div id="composer-settings" [class.d-none]="!composeSettingsExpanded">
            @if (state.brandingMode !== BrandingMode.UNBRANDED) {
              <div class="form-check mb-3">
                <input id="email-show-title" type="checkbox" class="form-check-input" [(ngModel)]="state.showTitle"/>
                <label class="form-check-label" for="email-show-title">Show the subject as a heading at the top of the email</label>
              </div>
            }
            <div class="mb-3">
              <label>Attachments</label>
              <app-email-composer-attachments [showHeading]="false" [attachments]="state.attachments ?? []" [channel]="state.sendingChannel" [subject]="state.subject"
                                              (attachmentsChange)="state.attachments = $event"/>
            </div>
            @if (state.brandingMode !== BrandingMode.UNBRANDED) {
              <label>Salutation</label>
              <div>
                @for (option of addresseeOptions; track option.key) {
                  <div class="form-check form-check-inline">
                    <input class="form-check-input" type="radio" [id]="'addressee-' + option.key" name="addressee-type"
                           [checked]="state.addresseeType === option.key"
                           (change)="state.addresseeType = option.key">
                    <label class="form-check-label" [for]="'addressee-' + option.key">{{ option.label }}</label>
                  </div>
                }
              </div>
            }
          </div>
        </fieldset>

        <fieldset class="email-composer-fieldset">
          <legend>Sections</legend>
          <p class="text-muted small mb-2">Drag sections to reorder. Use multi-column rows to place sections side by side.</p>
          <app-email-composer-fragments [state]="state" [bodyTemplate]="fragmentBodyTemplate"
                                        [committeeFiles]="documents.committeeFiles" [eventSummary]="eventsPreviewSummary()"/>
          <div class="composer-add-row">
            <app-button-dropdown label="Add section"
                                 [icon]="faPlus"
                                 buttonClass="btn btn-sm btn-quiet"
                                 [items]="addSectionItems()"
                                 (itemSelect)="onAddSection($event)"/>
          </div>
        </fieldset>

        @if (!composeStepValid()) {
          <div class="text-danger mt-2 mb-0 stepper-nav-reason"><small><ng-container *ngTemplateOutlet="composeValidationErrors"/></small></div>
        }
      </div>
    </ng-template>

    <ng-template #fragmentBodyTemplate let-fragment>
                @switch (fragment.kind) {
                  @case (ComposerFragmentKind.INTRO) {
                    @if (state.brandingMode !== BrandingMode.UNBRANDED) {
                      <app-email-composer-drafting [mode]="EmailComposerDraftingMode.INTRO"
                                                  [templateValid]="templateStepValid()" [validationMessage]="templateStepValidationMessage()"/>
                    }
                    <app-tiptap-markdown-editor #introEditor
                                                [value]="state.introMarkdown"
                                                (valueChange)="onIntroMarkdownChange($event)"
                                                (editingChange)="onComposerEditorEditingChange($event)"
                                                (rawPaste)="onIntroRawPaste($event)"
                                                placeholder="Write your message here…"
                                                stickyToolbar
                                                [showMergeFields]="true"
                                                [mergeFieldCatalogue]="composerMergeFieldCatalogue">
                      <span toolbarExtras class="toolbar-extras">
                        <span class="toolbar-divider"></span>
                        <button type="button" class="toolbar-text-toggle" [disabled]="documentImporting"
                                tooltip="Start the message from a Word or PDF document" container="body"
                                (click)="documentFileInput.value = ''; documentFileInput.click()">
                          <fa-icon [icon]="documentImporting ? faSpinner : faFile" [spin]="documentImporting" class="me-1"/>
                          {{ documentImporting ? "Importing…" : "Word or PDF" }}
                        </button>
                        @if (state.brandingMode === BrandingMode.UNBRANDED) {
                          <app-button-dropdown compact plain label="Signature" [icon]="faSignature"
                                               buttonClass="toolbar-text-toggle"
                                               [items]="signatureMenuItems()"
                                               (itemSelect)="onSignatureMenu($event)"/>
                        }
                      </span>
                    </app-tiptap-markdown-editor>
                    <input #documentFileInput type="file" class="d-none"
                           [accept]="documentImportAccept" (change)="onDocumentSelected($event)">
                    @if (signatureEditing && state.brandingMode === BrandingMode.UNBRANDED) {
                      <app-thumbnail-heading-frame heading="Signatures" class="mt-2">
                        <div class="d-flex flex-wrap gap-2 align-items-end mb-2">
                          <div class="flex-grow-1">
                            <label class="form-label small mb-1" for="signature-select">Signature</label>
                            <select id="signature-select" class="form-select form-select-sm"
                                    [ngModel]="selectedSignatureId" (ngModelChange)="selectedSignatureId = $event">
                              @for (signature of signatures; track signature.id) {
                                <option [ngValue]="signature.id">{{ signature.name }}</option>
                              }
                            </select>
                          </div>
                          <button type="button" class="btn btn-quiet btn-sm" (click)="newSignature()">
                            <fa-icon [icon]="faPlus" class="me-1"/>New signature
                          </button>
                        </div>
                        @if (selectedSignature(); as signature) {
                          <div class="mb-2">
                            <label class="form-label small mb-1" for="signature-name">Name</label>
                            <input id="signature-name" type="text" class="form-control form-control-sm"
                                   [ngModel]="signature.name" (ngModelChange)="changeSelectedSignature({name: $event})">
                          </div>
                          <div class="form-check mb-2">
                            <input id="signature-add-to-new-emails" class="form-check-input" type="checkbox"
                                   [ngModel]="signature.addToNewEmails" (ngModelChange)="setSignatureForNewEmails($event)">
                            <label class="form-check-label" for="signature-add-to-new-emails">Add to your new emails and replies</label>
                          </div>
                          <app-tiptap-markdown-editor [value]="signature.markdown"
                                                      (valueChange)="changeSelectedSignature({markdown: $event})"
                                                      placeholder="Your signature…"/>
                        }
                        <div class="d-flex flex-wrap gap-2 mt-2">
                          <button type="button" class="btn btn-primary btn-sm" [disabled]="signatureSaving" (click)="saveSignatures()">
                            <fa-icon [icon]="signatureSaving ? faSpinner : faFloppyDisk" [spin]="signatureSaving" class="me-1"/>Save signatures
                          </button>
                          <button type="button" class="btn btn-quiet btn-sm" [disabled]="signatureSaving || !selectedSignature()" (click)="saveSignatureAs()">
                            <fa-icon [icon]="faCopy" class="me-1"/>Save as
                          </button>
                          <button type="button" class="btn btn-quiet btn-sm" [disabled]="!selectedSignature()?.markdown?.trim()" (click)="addSignatureToThisEmail(selectedSignature())">
                            <fa-icon [icon]="faPlus" class="me-1"/>Add to this email
                          </button>
                          <button type="button" class="btn btn-quiet btn-sm" [disabled]="!selectedSignature()" (click)="deleteSelectedSignature()">
                            <fa-icon [icon]="faTrash" class="me-1"/>Delete
                          </button>
                          <button type="button" class="btn btn-quiet btn-sm" (click)="signatureEditing = false">
                            <fa-icon [icon]="faXmark" class="me-1"/>Close
                          </button>
                        </div>
                      </app-thumbnail-heading-frame>
                    }
                  }
                  @case (ComposerFragmentKind.SIGNOFF) {
                    <app-tiptap-markdown-editor [value]="state.signoffTextMarkdown"
                                                (valueChange)="state.signoffTextMarkdown = $event"
                                                (editingChange)="onComposerEditorEditingChange($event)"
                                                placeholder="Sign off…"
                                                [showMergeFields]="true"
                                                [mergeFieldCatalogue]="composerMergeFieldCatalogue"/>
                  }
                  @case (ComposerFragmentKind.ARTICLE) {
                    @let block = findArticleBlock(fragment.id);
                    @if (block) {
                      <app-article-block-single-editor [block]="block"
                                                       [showRemove]="false"
                                                       (blockChange)="onSingleArticleBlockChange($event)"/>
                    } @else {
                      <div class="text-danger small">Article block not found.</div>
                    }
                  }
                  @case (ComposerFragmentKind.EVENTS) {
                    <div class="fragment-events-summary">
                      @if (events.selectedGroupEventCount() === 0) {
                        <div class="text-muted small">No events selected. Choose events on the <a href="javascript:void(0)" (click)="goToStepKey(EmailComposerStepKey.EVENTS)">Events step</a>.</div>
                      } @else {
                        <ul class="list-unstyled mb-0 small">
                          @for (event of events.selectedGroupEventsList(); track event.id) {
                            <li>
                              <strong>{{ event.eventDate | displayDate }}</strong>
                              @if (event.eventTime) { <span> &bull; {{ event.eventTime }}</span> }
                              <span> &bull; {{ event.title }}</span>
                            </li>
                          }
                        </ul>
                        <div class="text-muted small mt-1">Edit the list on the <a href="javascript:void(0)" (click)="goToStepKey(EmailComposerStepKey.EVENTS)">Events step</a>.</div>
                      }
                      <app-section-divider-select label="Divider between consecutive events"
                                                  [value]="state.betweenEventsDivider"
                                                  (valueChange)="onBetweenEventsDividerChange($event)"/>
                      <app-email-composer-programme/>
                    </div>
                  }
                  @case (ComposerFragmentKind.COMMITTEE_FILE) {
                    <app-email-composer-document [fragment]="fragment"/>
                  }
                  @case (ComposerFragmentKind.TEMPLATE_CONTENT) {
                    <div class="fragment-template-content">
                      @if (templateBodyHasContent(state.notificationConfig)) {
                        <div class="text-muted small mb-2">Read-only preview of this email's content. Edit it under Mail Settings &rarr; Email Configurations.</div>
                        <app-tiptap-markdown-editor [value]="state.notificationConfig.body"
                                                    [editable]="false"
                                                    [showMergeFields]="true"
                                                    [constrainToEmailWidth]="true"/>
                      } @else if (templateContentFetching) {
                        <div class="text-muted small"><fa-icon [icon]="faSpinner" animation="spin"/> Loading template content…</div>
                      } @else if (templateContentError) {
                        <div class="text-danger small">{{ templateContentError }}</div>
                      } @else if (templateContentHtml) {
                        <div class="text-muted small mb-2">Read-only preview of the template body.</div>
                        <iframe class="fragment-template-frame" [srcdoc]="templateContentHtml"></iframe>
                      } @else {
                        <div class="text-muted small">Choose a template on the Sender &amp; Template step to preview its content here.</div>
                      }
                    </div>
                  }
                }
    </ng-template>

    <ng-template #eventsStep>
      <div class="email-composer-section">
        <app-email-composer-events/>
      </div>
    </ng-template>

    <ng-template #reviewStep>
      <div class="email-composer-section">
        <ul class="mb-3">
          <li>Sending mode: <strong>{{ sendingChannelLabel() }}</strong></li>
          <li>Recipients: <strong>{{ recipientCountSummary() }}</strong></li>
          @if (attachmentsSummary(); as attachmentsSent) {
            <li>Attachments: <strong>{{ attachmentsSent }}</strong></li>
          }
          @if (canShareRecipientAddressesOnTo()) {
            <li>To: <strong>visible to all recipients</strong> {{ sharedToAddressPreview() }}</li>
          }
          @if (state.recipientMode === RecipientMode.SELECTED_MEMBERS && !canShareRecipientAddressesOnTo()) {
            <li>Estimated send time: <strong>{{ estimatedSendTime() }}</strong></li>
          }
        </ul>
        <p class="text-muted small">Email is the message as recipients will see it. Printable is the same programme on A4, A5 or an A5 booklet, with Print / Save as PDF and Download Word on that view. Edit document is the markdown behind it. Walks stay on one page; if a walk does not fit, it starts on the next page.</p>
        <app-email-composer-programme compact/>
        <div class="d-flex flex-wrap align-items-center mb-3" style="gap: 0.5rem;">
          <button type="button" class="btn btn-primary" (click)="refreshListingPreview()">Refresh preview</button>
          @if (listingPreview === EventListingPreview.EMAIL) {
            <div class="btn-group" role="group" aria-label="Step through recipients">
              <button type="button" class="btn btn-primary"
                      [disabled]="!canStepPreview(PreviewStepDirection.First)"
                      (click)="stepPreview(PreviewStepDirection.First)" title="First recipient">
                <fa-icon [icon]="faAngleDoubleLeft"/>
              </button>
              <button type="button" class="btn btn-primary"
                      [disabled]="!canStepPreview(PreviewStepDirection.Prev)"
                      (click)="stepPreview(PreviewStepDirection.Prev)" title="Previous recipient">
                <fa-icon [icon]="faAngleLeft"/>
              </button>
              <button type="button" class="btn btn-primary"
                      [disabled]="!canStepPreview(PreviewStepDirection.Next)"
                      (click)="stepPreview(PreviewStepDirection.Next)" title="Next recipient">
                <fa-icon [icon]="faAngleRight"/>
              </button>
              <button type="button" class="btn btn-primary"
                      [disabled]="!canStepPreview(PreviewStepDirection.Last)"
                      (click)="stepPreview(PreviewStepDirection.Last)" title="Last recipient">
                <fa-icon [icon]="faAngleDoubleRight"/>
              </button>
            </div>
            <span class="text-muted small">{{ previewRecipientLabel() }}</span>
          }
        </div>
        @if (listingPreview === EventListingPreview.EMAIL) {
          <div class="row">
            <div class="col-sm-12">
              <app-email-preview #emailPreview/>
            </div>
          </div>
        } @else {
          @let programmeDocument = programme.document(true);
          <app-committee-document-editor [committeeFile]="programmeDocument"
                                         [imageHeight]="programme.settings().imageHeight || 240"
                                         (imageHeightChange)="programme.selectImageHeight($event)"
                                         [layout]="programme.settings().layout || CommitteeDocumentLayout.A4_PORTRAIT"
                                         [editable]="listingPreview === EventListingPreview.DOCUMENT"
                                         [previewing]="listingPreview !== EventListingPreview.DOCUMENT"
                                         [value]="programmeDocument.document?.markdown || ''"
                                         (valueChange)="onProgrammeDocumentChange($event)">
            <app-section-toggle [tabs]="documentLayoutTabs"
                                [selectedTab]="programme.settings().layout || CommitteeDocumentLayout.A4_PORTRAIT"
                                [queryParamKey]="StoredValue.DOCUMENT_LAYOUT"
                                (selectedTabChange)="onDocumentLayoutChange($event)"/>
          </app-committee-document-editor>
        }
      </div>
    </ng-template>

    <ng-template #sendStep>
      <div class="email-composer-section">
        @if (batchProgress) {
          <div class="row">
            <div class="col-sm-12">
              <div class="progress mb-2" style="height: 24px;">
                <div class="progress-bar"
                     role="progressbar"
                     [style.width.%]="batchProgressPercent()"
                     [ngClass]="batchProgressBarClass()">
                  {{ batchProcessedCount() }} / {{ batchProgress.totalRecipients }}
                </div>
              </div>
              <div>
                Status: <strong>{{ batchProgress.status }}</strong>
                @if (batchProgress.failedCount > 0) {
                  <span class="ms-2 text-danger">
                    <fa-icon [icon]="faTriangleExclamation"/>
                    {{ batchProgress.failedCount }} failed
                  </span>
                }
                @if (batchProgress.skippedCount > 0) {
                  <span class="ms-2 text-warning">
                    <fa-icon [icon]="faTriangleExclamation"/>
                    {{ batchProgress.skippedCount }} skipped (unsubscribed or blocked)
                  </span>
                }
                @if (batchProgress.status === BatchSendStatus.COMPLETED) {
                  <span class="ms-2 text-success">
                    <fa-icon [icon]="faCheckCircle"/>
                    Done
                  </span>
                }
              </div>
              @if (batchProgress.entries?.length > 0 && (batchProgress.failedCount > 0 || batchProgress.skippedCount > 0 || batchSendComplete())) {
                <details class="mt-2" (toggle)="batchDetailsExpanded = $any($event.target).open">
                  <summary>Per-recipient detail</summary>
                  @if (batchDetailsExpanded) {
                    <app-email-composer-send-details [progress]="batchProgress"
                                                     [cc]="state.ccRecipients" [bcc]="state.bccRecipients"/>
                  }
                </details>
              }
            </div>
          </div>
        }
      </div>
    </ng-template>
  `
})
export class EmailComposer implements OnInit, DoCheck, OnDestroy, ComposerLeaveCheck {
  private readonly markUserEditFromDom = (): void => {
    this.userHasEditedComposer = true;
  };

  @HostListener("window:beforeunload", ["$event"])
  warnBeforeBrowserLeave(event: BeforeUnloadEvent): void {
    if (this.warnUnsaved && this.shouldWarnAboutUnsavedChanges() && !this.sendInProgress) {
      event.preventDefault();
      event.returnValue = true;
    }
  }

  @HostListener("document:keydown.escape")
  closeComposerSettingsOnEscape(): void {
    this.setComposerSettingsOpen(false);
  }

  @HostListener("document:click")
  closeComposerSettingsOnDocumentClick(): void {
    if (this.composerSettingsOpen) {
      this.setComposerSettingsOpen(false);
    }
  }

  private logger: Logger = inject(LoggerFactory).createLogger("EmailComposer", NgxLoggerLevel.ERROR);
  private userHasEditedComposer = false;
  private volunteerManagementService = inject(VolunteerManagementService);
  protected volunteerAudienceSummary: VolunteerAudience | null = null;
  private volunteerSnapshot: VolunteerManagementSnapshot | null = null;

  protected get composerMergeFieldCatalogue(): MergeFieldGroup[] {
    return this.session.state.context?.source === EmailComposerContextSource.VOLUNTEER
      ? [...MERGE_FIELD_CATALOGUE, ...VOLUNTEER_MERGE_FIELD_CATALOGUE]
      : MERGE_FIELD_CATALOGUE;
  }

  protected documents = inject(EmailComposerDocumentsService);
  protected programme = inject(EmailComposerProgrammeService);
  protected events = inject(EmailComposerEventSelectionService);
  protected drafting = inject(EmailComposerDraftingService);
  protected sender = inject(EmailComposerSenderService);
  protected session = inject(EmailComposerSessionService);
  protected recipientSources = inject(EmailComposerRecipientSourcesService);
  protected recipientResolution = inject(EmailComposerRecipientResolutionService);
  protected recipients = inject(EmailComposerRecipientsService);

  protected get state(): EmailComposerState {
    return this.session.state;
  }

  protected set state(value: EmailComposerState) {
    this.session.state = value;
  }

  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private routerHistory = inject(RouterHistoryService);
  private pageService = inject(PageService);
  private uiActions = inject(UiActionsService);

  private notifierService = inject(NotifierService);
  private documentConversionService = inject(DocumentConversionService);
  protected readonly documentImportAccept = CONVERTIBLE_DOCUMENT_EXTENSIONS.map(extension => `.${extension}`).join(",");
  protected documentImporting = false;
  protected mailMessagingService = inject(MailMessagingService);
  private mailService = inject(MailService);
  private mailListUpdaterService = inject(MailListUpdaterService);
  private listSubscriberService = inject(ListSubscriberService);
  private memberService = inject(MemberService);
  private memberLoginService = inject(MemberLoginService);
  private memberResourcesReferenceData = inject(MemberResourcesReferenceDataService);
  private changeDetector = inject(ChangeDetectorRef);
  private zone = inject(NgZone);
  private host = inject(ElementRef<HTMLElement>);
  protected pendingSubjectFocus = false;
  protected composeSettingsExpanded = false;
  private systemConfigService = inject(SystemConfigService);
  private salesforceConfigService = inject(SalesforceConfigService);
  protected stringUtils = inject(StringUtilsService);
  protected dateUtils = inject(DateUtilsService);
  protected updateSettings = inject(EmailComposerUpdateSettingsService);
  protected readonly EmailComposerDraftingMode = EmailComposerDraftingMode;
  protected fragmentEditor = inject(EmailComposerFragmentsService);
  private rendering = inject(EmailComposerRenderingService);
  private sendService = inject(EmailComposerSendService);
  private inboxReplyHandoff = inject(InboxReplyHandoffService);
  private videoMeetingInviteHandoff = inject(VideoMeetingInviteHandoffService);
  private inboxService = inject(InboxService);
  private externalRecipientService = inject(ExternalRecipientService);
  private modalService = inject(BsModalService);
  private committeeConfigService = inject(CommitteeConfigService);
  protected committeeDisplayService = inject(CommitteeDisplayService);
  protected urlService = inject(UrlService);
  private compositionsService = inject(EmailCompositionsService);
  private releaseNoteUpdateConfigService = inject(ReleaseNoteUpdateConfigService);
  private aiService = inject(AiService);
  private scheduledTaskService = inject(ScheduledTaskService);
  private http = inject(HttpClient);
  @ViewChild("emailPreview")
  emailPreview!: EmailPreviewComponent;
  @ViewChild("eventsContent")
  eventsContent!: ElementRef<HTMLDivElement>;
  @ViewChild(Stepper)
  stepperRef!: Stepper;
  @ViewChild(NotificationDirective)
  notificationDirective!: NotificationDirective;
  protected stepperActiveTab: EmailComposerStepKey = EmailComposerStepKey.TEMPLATE;
  protected previewRecipientIndex = 0;
  protected listingPreview = EventListingPreview.EMAIL;
  protected readonly listingPreviewTabs: SectionToggleTab[] = [
    {value: EventListingPreview.EMAIL, label: "Email", icon: faEnvelope},
    {value: EventListingPreview.PRINTABLE, label: "Printable", icon: faPrint, aliases: ["pdf", "word"]},
    {value: EventListingPreview.DOCUMENT, label: "Edit document", icon: faPenToSquare}
  ];
  protected readonly documentLayoutTabs: SectionToggleTab[] = [
    {value: CommitteeDocumentLayout.A4_PORTRAIT, label: "A4 pages", icon: faFile},
    {value: CommitteeDocumentLayout.A5_PORTRAIT, label: "A5 pages", icon: faFileLines},
    {value: CommitteeDocumentLayout.A5_BOOKLET, label: "A5 booklet (two-up on A4)", icon: faBookOpen}
  ];
  protected readonly EventListingPreview = EventListingPreview;
  protected readonly CommitteeDocumentLayout = CommitteeDocumentLayout;
  protected readonly StoredValue = StoredValue;
  private autoPreviewPending = false;
  protected stepperSteps = EMAIL_COMPOSER_STEPS;
  protected addresseeOptions = ADDRESSEE_OPTIONS;
  protected senderExists = false;
  protected forcedConfigId: string | null = null;
  protected forcedConfigSlug: string | null = null;
  protected currentComposition: EmailComposition | null = null;
  protected drafts: EmailCompositionSummary[] = [];
  protected sentEmails: EmailCompositionSummary[] = [];
  private salesforceEnabled = false;
  protected draftsPanelOpen = false;
  protected sentEmailsPanelOpen = false;
  protected composeShared = false;
  protected composerSettingsOpen = false;
  protected rememberBranding = true;
  protected confirmSend = true;
  protected warnUnsaved = true;
  protected messagePreferences = inject(ComposerMessagePreferencesService);
  protected lastSavedAt: number | null = null;
  protected sendInProgress = false;
  protected sendStatus: SendStatus | null = null;
  protected campaignSendComplete = false;
  protected nextConfigAfterSend: NotificationConfig | null = null;
  private postSendRefresh: Promise<void> = Promise.resolve();
  private automaticCampaignReleaseTaskEnabled: boolean | null = null;
  protected unbrandedListSendWarningDismissed = false;
  protected unbrandedSenderAlertDismissed = false;
  protected recipientAddressesPrivateAlertDismissed = false;
  protected readonly UNBRANDED_HARD_CAP_RECIPIENTS = UNBRANDED_HARD_CAP_RECIPIENTS;
  protected batchProgress: BatchSendProgress | null = null;
  protected batchSendJobId: string | null = null;
  protected batchJobLost = false;
  protected postSendActionWarningDismissed = false;
  private subscriptions: Subscription[] = [];
  private pollSubscription: Subscription | null = null;
  private resumedBatchSend = false;
  protected batchDetailsExpanded = false;
  private userPickedEmailType = false;
  protected readonly EmailComposerStepKey = EmailComposerStepKey;
  protected readonly BatchSendStatus = BatchSendStatus;
  protected readonly RecipientMode = RecipientMode;
  protected readonly RecipientField = RecipientField;
  protected readonly RecipientAddressMode = RecipientAddressMode;
  protected readonly EventInclusionMode = EventInclusionMode;
  protected readonly CommitteeFileEmailInclude = CommitteeFileEmailInclude;
  protected readonly ComposerFragmentKind = ComposerFragmentKind;
  protected readonly ComposerSaveAction = ComposerSaveAction;
  protected readonly DragHoverPosition = DragHoverPosition;
  protected readonly PreviewStepDirection = PreviewStepDirection;
  protected readonly BrandingMode = BrandingMode;
  protected readonly brandingModeOptions = BRANDING_MODE_OPTIONS;
  protected readonly EM_DASH_WITH_SPACES = EM_DASH_WITH_SPACES;
  protected readonly faChevronDown = faChevronDown;
  protected readonly faChevronRight = faChevronRight;
  protected readonly faSpinner = faSpinner;
  protected readonly faArrowLeft = faArrowLeft;
  protected readonly faArrowRight = faArrowRight;
  protected readonly faArrowRotateLeft = faArrowRotateLeft;
  protected readonly faAngleDoubleLeft = faAngleDoubleLeft;
  protected readonly faAngleLeft = faAngleLeft;
  protected readonly faAngleRight = faAngleRight;
  protected readonly faAngleDoubleRight = faAngleDoubleRight;
  protected readonly faEnvelope = faEnvelope;
  protected readonly faPaperPlane = faPaperPlane;
  protected readonly faXmark = faXmark;
  protected readonly faSignature = faSignature;
  protected readonly faCopy = faCopy;
  protected readonly faFloppyDisk = faFloppyDisk;
  protected signatureEditing = false;
  protected signatures: EmailSignature[] = [];
  protected selectedSignatureId: string | null = null;
  private static readonly MANAGE_SIGNATURES = "manage-signatures";
  protected signatureSaving = false;
  private replyQuotedMarkdown: string | null = null;
  private signatureOffered = false;
  protected readonly faExpand = faExpand;
  protected readonly faCompress = faCompress;
  protected readonly faFolderOpen = faFolderOpen;
  protected readonly faGear = faGear;
  protected readonly resendWithinPeriodLabel = RESEND_WITHIN_PERIOD_LABEL;
  protected readonly faLock = faLock;
  protected readonly faUsers = faUsers;
  protected readonly faFile = faFile;
  protected readonly faTriangleExclamation = faTriangleExclamation;
  protected readonly faCheckCircle = faCheckCircle;
  protected readonly faRotateLeft = faRotateLeft;
  protected readonly faTableColumns = faTableColumns;
  protected inboxReplyLoading = false;
  protected membersLoaded = false;
  protected mailMessagingReady = false;

  protected composerHydrating(): boolean {
    return this.inboxReplyLoading || this.pendingDraftLoad || !this.mailMessagingReady || (!this.membersLoaded && !this.openingInboxReply());
  }

  private openingInboxReply(): boolean {
    return !!this.session.inboxReplyContext || !!emailComposerQueryValue(this.route.snapshot.queryParamMap, StoredValue.THREAD);
  }

  protected composerHydrationTitle(): string {
    if (this.inboxReplyLoading) {
      return "Loading reply";
    } else if (this.pendingDraftLoad) {
      return "Loading draft";
    } else {
      return "Loading composer";
    }
  }

  protected composerHydrationMessage(): string {
    if (this.inboxReplyLoading) {
      return "Fetching the conversation and preparing recipients, subject and quoted message.";
    } else if (this.pendingDraftLoad) {
      return "Loading the saved email, mailing lists and templates. The composer will open when they are ready.";
    } else {
      return "Loading members, mailing lists and email types. The composer will open when they are ready.";
    }
  }
  private turndownService = new TurndownService({headingStyle: "atx", bulletListMarker: "-", codeBlockStyle: "fenced"});
  protected readonly faCircleInfo = faCircleInfo;
  protected readonly subjectRequiredMessage = COMPOSER_SUBJECT_REQUIRED_MESSAGE;
  protected readonly faPlus = faPlus;
  protected readonly SendingChannel = SendingChannel;
  protected readonly faTrash = faTrash;

  async ngOnInit(): Promise<void> {
    this.zone.runOutsideAngular(() => {
      this.host.nativeElement.addEventListener("input", this.markUserEditFromDom, true);
      this.host.nativeElement.addEventListener("change", this.markUserEditFromDom, true);
    });
    this.loadComposerPrefs();
    void this.programme.applySavedFormatIfNeeded();
    const openingComposition = emailComposerQueryValue(this.route.snapshot.queryParamMap, StoredValue.DRAFT_ID)
      || emailComposerQueryValue(this.route.snapshot.queryParamMap, StoredValue.COPY_OF);
    this.pendingDraftLoad = !!openingComposition;
    this.inboxReplyLoading = !!emailComposerQueryValue(this.route.snapshot.queryParamMap, StoredValue.THREAD);
    this.session.notify = this.notifierService.createAlertInstance(this.session.notifyTarget);
    const existingBatchJobId = emailComposerQueryValue(this.route.snapshot.queryParamMap, StoredValue.BATCH_SEND_JOB_ID);
    if (existingBatchJobId) {
      this.resumedBatchSend = true;
      this.batchSendJobId = existingBatchJobId;
      this.sendInProgress = true;
      this.pollBatchStatus(existingBatchJobId);
    }
    this.subscriptions.push(this.session.requestStep.subscribe(key => {
      this.goToStepKey(this.canAccessStep(key) ? key : EmailComposerStepKey.RECIPIENTS);
    }));
    this.subscriptions.push(this.session.contentChanged.subscribe(() => {
      this.changeDetector.detectChanges();
      this.maybeAutoRefreshPreview();
      this.refreshReviewAfterContentChange();
    }));
    this.subscriptions.push(this.programme.edited.subscribe(() => this.userHasEditedComposer = true));
    void this.loadSavedExternalRecipients();
    const identityAndSalesforceConfig = Promise.all([
      this.sender.loadLoggedInMemberRecord(),
      this.updateSettings.loadReleaseNoteUpdateDefaults(this.session.state, this.session.currentDraftId),
      this.salesforceConfigService.refresh().then(config => {
        this.salesforceEnabled = config.enabled;
      }),
    ]);
    void this.loadCampaignReleaseTaskState();
    this.subscriptions.push(this.route.queryParamMap.subscribe((paramMap: ParamMap) => {
      void this.applyContextFromRoute(paramMap, this.route.snapshot.paramMap);
      this.applyUrlStateToComposer(paramMap);
      void this.applyCompositionFromRoute(paramMap);
    }));
    this.subscriptions.push(this.committeeConfigService.committeeReferenceDataEvents().subscribe(data => {
      this.recipientSources.committeeReferenceData = data;
      void this.recipientSources.loadCommitteeRoleHolders();
      this.recipientResolution.cachedCommitteeAddresses = composerCommitteeRecipients(data?.committeeMembers() ?? []);
      this.recipients.syncNotificationConfigBccIntoBcc();
      this.recipients.syncRecipientAddressMode();
      this.changeDetector.markForCheck();
    }));
    this.subscriptions.push(this.mailMessagingService.events().subscribe(config => {
      this.recipientSources.mailMessagingConfig = config;
      void this.recipientSources.loadListFacts();
      this.mailMessagingReady = true;
      void this.loadSendStatus();
      if (config.committeeReferenceData) {
        this.recipientSources.committeeReferenceData = config.committeeReferenceData as CommitteeReferenceData;
        void this.recipientSources.loadCommitteeRoleHolders();
        this.recipientResolution.cachedCommitteeAddresses = composerCommitteeRecipients(this.recipientSources.committeeReferenceData.committeeMembers() ?? []);
        this.recipients.syncNotificationConfigBccIntoBcc();
      }
      if (this.forcedConfigSlug) {
        this.forcedConfigId = this.resolveConfigIdFromSlug(this.forcedConfigSlug);
      }
      this.session.state.notificationConfigListing = {
        mailMessagingConfig: config,
        includeWorkflowRelatedConfigs: false,
        forceIncludeConfigIds: this.forcedIncludeConfigIds()
      };
      if (!this.userPickedEmailType && !this.session.currentDraftId && !this.pendingDraftLoad) {
        this.autoSelectNotificationConfig();
      }
      if (!this.session.currentDraftId && !this.pendingDraftLoad && !this.openingInboxReply()) {
        this.recipients.applyDefaultListIfNeeded();
      }
      this.recipients.syncRecipientAddressMode();
      this.changeDetector.markForCheck();
    }));
    this.subscriptions.push(this.systemConfigService.events().subscribe(systemConfig => {
      this.session.systemConfig = systemConfig;
    }));
    this.subscriptions.push(this.memberResourcesReferenceData.platformAdminEnabledChanges().subscribe(enabled => {
      this.session.platformAdminEnabled = enabled;
      this.changeDetector.markForCheck();
    }));
    await identityAndSalesforceConfig;
    this.addSignatureToNewMessage();
    const membersReady = this.loadMembersForComposer();
    if (this.openingInboxReply()) {
      void membersReady;
    } else {
      await membersReady;
    }
    await this.refreshDrafts();
  }

  private async loadMembersForComposer(): Promise<void> {
    await Promise.all([this.recipientSources.loadCommitteeMembers(), this.recipientSources.loadListFacts(), this.recipientSources.loadMemberBulkLoadDateMapIfNeeded()]);
    await this.applyVolunteerAudience();
    await this.recipientSources.settled();
    this.membersLoaded = true;
    if (!this.session.currentDraftId && !this.pendingDraftLoad && !this.openingInboxReply()) {
      this.recipients.applyDefaultListIfNeeded();
      if (this.session.state.brandingMode !== BrandingMode.UNBRANDED) {
        this.recipients.applyPreFilterAudienceToTo();
      } else {
        this.recipients.clearUnsupportedUnbrandedBulkRecipients();
        if (this.session.state.recipientMode === RecipientMode.ENTIRE_LIST && !this.session.state.externalRecipients?.length) {
          this.recipients.ensureSelectedListIsOnTo();
        }
        this.session.state.externalRecipients = this.recipients.expandListChipsWhenMixedWithPeople(this.session.state.externalRecipients ?? []);
      }
    }
    this.recipients.syncRecipientAddressMode();
    this.changeDetector.markForCheck();
  }

  private configById(id: string | null | undefined): NotificationConfig | null {
    return id ? (this.recipientSources.mailMessagingConfig?.notificationConfigs ?? []).find(config => config.id === id) ?? null : null;
  }

  private forcedIncludeConfigIds(): string[] {
    return [this.forcedConfigId, this.session.state.notificationConfig?.id].filter((id): id is string => !!id);
  }

  private workflowArrivalConfigId: string | null = null;
  private subjectSeededFromCommitteeFileSlug: string | null = null;

  protected precedingConfig(): NotificationConfig | null {
    const currentId = this.session.state.notificationConfig?.id;
    return currentId && this.session.state.brandingMode !== BrandingMode.UNBRANDED
      && this.configById(this.workflowArrivalConfigId)?.nextNotificationConfigId !== currentId
      ? (this.recipientSources.mailMessagingConfig?.notificationConfigs ?? []).find(config => config.nextNotificationConfigId === currentId && config.id !== currentId) ?? null
      : null;
  }

  private offerNextConfigAfterSend(): void {
    this.nextConfigAfterSend = this.session.state.brandingMode === BrandingMode.UNBRANDED
      ? null
      : this.configById(this.session.state.notificationConfig?.nextNotificationConfigId);
  }

  async continueToNextConfig(next: NotificationConfig | null = this.nextConfigAfterSend): Promise<void> {
    if (next) {
      const previousConfigId = this.session.state.notificationConfig?.id ?? null;
      await this.postSendRefresh;
      this.nextConfigAfterSend = null;
      this.clearBatchProgress();
      this.campaignSendComplete = false;
      this.sendConfirm.clear();
      this.session.notify.hide();
      this.session.state.subject = "";
      this.session.state.selectedMemberIds = [];
      this.onEmailConfigChanged(next);
      this.workflowArrivalConfigId = previousConfigId;
      this.goToStepKey(EmailComposerStepKey.RECIPIENTS);
    }
  }

  private async refreshMembersAfterPostSendActions(): Promise<void> {
    if ((this.session.state.notificationConfig?.postSendActions ?? []).length > 0) {
      try {
        await this.recipientSources.refreshAfterMemberChanges();
        this.logger.info("refreshed audience facts after post-send actions");
      } catch (error) {
        this.logger.error("could not refresh members after post-send actions:", error);
      }
      this.changeDetector.markForCheck();
    }
  }

  ngOnDestroy(): void {
    this.releaseComposerChangeDetection("destroy");
    this.host.nativeElement.removeEventListener("input", this.markUserEditFromDom, true);
    this.host.nativeElement.removeEventListener("change", this.markUserEditFromDom, true);
    this.subscriptions.forEach(subscription => subscription.unsubscribe());
    this.pollSubscription?.unsubscribe();
  }

  private flushComposerEditors(): void {
    this.releaseComposerChangeDetection("flush");
    this.markdownEditors?.forEach(editor => editor.flushMarkdownEmit());
  }

  private async applyContextFromRoute(queryParams: ParamMap, pathParams: ParamMap): Promise<void> {
    const draftId = emailComposerQueryValue(queryParams, StoredValue.DRAFT_ID);
    const slug = draftId ? null : emailComposerQueryValue(queryParams, StoredValue.CONFIG_ID);
    this.forcedConfigSlug = slug;
    this.forcedConfigId = this.resolveConfigIdFromSlug(slug);
    const memberParam = emailComposerQueryValue(queryParams, StoredValue.MEMBER);
    if (memberParam) {
      this.recipients.forcedMemberId = memberParam;
    }
    const sourcePage = emailComposerQueryValue(queryParams, StoredValue.SOURCE_PAGE);
    const committeeFile = emailComposerQueryValue(queryParams, StoredValue.COMMITTEE_FILE);
    const eventQuery = emailComposerQueryValue(queryParams, StoredValue.EVENT);
    const eventPath = pathParams.get(StoredValue.COMMITTEE_EVENT_ID);
    if (eventQuery && !committeeFile && !sourcePage) {
      this.session.state.context = {source: EmailComposerContextSource.GROUP_EVENT, groupEventId: eventQuery};
      this.session.state.eventInclusion = EventInclusionMode.SINGLE_EVENT;
      this.events.ensureGroupEventsFilter();
      await this.events.loadSingleEvent(eventQuery);
      this.autoSelectNotificationConfig();
      this.applyGroupEventCampaignRecipients();
    } else if (committeeFile || sourcePage || eventPath) {
      this.session.state.context = {
        source: EmailComposerContextSource.COMMITTEE,
        committeeFileSlug: committeeFile ?? undefined,
        sourcePagePath: sourcePage ?? undefined,
        groupEventId: eventPath ?? undefined
      };
      if (committeeFile) {
        this.session.state.eventInclusion = EventInclusionMode.NONE;
        await this.documents.loadAllCommitteeFiles();
        const matched = this.committeeDisplayService.committeeFileMatchingSlug(this.documents.allCommitteeFiles, committeeFile);
        if (matched) {
          this.documents.ensureCommitteeFileFragmentForIds([matched.id]);
          await this.documents.resolveCommitteeFiles(this.documents.allFragmentCommitteeFileIds());
          this.seedSubjectFromCommitteeFile(committeeFile, matched);
        } else {
          this.logger.warn("applyContextFromRoute:no committee file matched slug:", committeeFile);
        }
      } else {
        this.session.state.eventInclusion = EventInclusionMode.AUTO_INCLUDE;
        this.events.ensureGroupEventsFilter();
        await this.events.populateGroupEvents();
      }
    } else if (emailComposerQueryValue(queryParams, StoredValue.AUDIENCE)) {
      this.session.state.context = {
        source: EmailComposerContextSource.VOLUNTEER,
        volunteerAudience: {
          audienceType: emailComposerQueryValue(queryParams, StoredValue.AUDIENCE) as VolunteerAudienceType,
          localAuthorityCode: emailComposerQueryValue(queryParams, StoredValue.AUTHORITY),
          sectorCode: emailComposerQueryValue(queryParams, StoredValue.SECTOR),
          rightsOfWayGroupCode: emailComposerQueryValue(queryParams, StoredValue.GROUP)
        }
      };
      this.session.state.eventInclusion = EventInclusionMode.NONE;
      const letterSeed = volunteerLetterSeed(emailComposerQueryValue(queryParams, StoredValue.LETTER));
      if (letterSeed) {
        this.session.state.subject = letterSeed.subject;
        this.session.state.introMarkdown = letterSeed.introMarkdown;
      }
    } else {
      this.session.state.context = {source: EmailComposerContextSource.ADMIN};
      this.session.state.eventInclusion = EventInclusionMode.NONE;
    }
  }

  private seedSubjectFromCommitteeFile(slug: string, file: CommitteeFile): void {
    const currentSubject = this.session.state.subject?.trim() ?? "";
    const configSubject = this.session.state.notificationConfig?.subject?.text?.trim() ?? "";
    const subjectIsDefault = !currentSubject || currentSubject === configSubject;
    const editingDraft = !!this.session.currentDraftId || !!this.pendingDraftLoad;
    if (this.subjectSeededFromCommitteeFileSlug !== slug && subjectIsDefault && !editingDraft) {
      this.subjectSeededFromCommitteeFileSlug = slug;
      this.session.state.subject = this.documents.committeeFileNotificationItemFor(file).subject;
    }
  }

  private async ensureVolunteerSnapshot(): Promise<void> {
    if (!this.volunteerSnapshot) {
      const groupCode = this.session.systemConfig?.group?.groupCode ?? "";
      try {
        this.volunteerSnapshot = await firstValueFrom(this.volunteerManagementService.snapshot(groupCode));
      } catch (error) {
        this.logger.error("ensureVolunteerSnapshot failed", error);
      }
    }
  }

  private volunteerCriteriaForParishes(criteria: VolunteerAudienceCriteria, parishes: VolunteerParish[]): VolunteerAudienceCriteria {
    const codeFor = (code: string | null | undefined, candidates: string[]): string | null => code ? valueForKebab(code, candidates.filter(candidate => !!candidate)) ?? code : null;
    return {
      ...criteria,
      localAuthorityCode: codeFor(criteria.localAuthorityCode, parishes.map(parish => parish.localAuthorityCode)),
      sectorCode: codeFor(criteria.sectorCode, parishes.map(parish => parish.sectorCode)),
      rightsOfWayGroupCode: codeFor(criteria.rightsOfWayGroupCode, parishes.map(parish => parish.rightsOfWayGroupCode))
    };
  }

  private async applyVolunteerAudience(): Promise<void> {
    const criteria = this.session.state.context?.volunteerAudience;
    if (criteria?.audienceType) {
      try {
        const groupCode = this.session.systemConfig?.group?.groupCode ?? "";
        const [snapshot, contacts] = await Promise.all([
          firstValueFrom(this.volunteerManagementService.snapshot(groupCode)),
          this.externalRecipientService.list()
        ]);
        await this.recipientSources.ensureMembers(snapshot.assignments.map(assignment => assignment.supporterId).filter((id): id is string => !!id));
        const resolvedCriteria = this.volunteerCriteriaForParishes(criteria, snapshot.parishes);
        this.session.state.context = {...this.session.state.context, volunteerAudience: resolvedCriteria};
        const audience = volunteerAudience(resolvedCriteria, {
          parishes: snapshot.parishes,
          assignments: snapshot.assignments,
          members: this.recipientSources.members(),
          contacts
        });
        this.session.state.recipientMode = RecipientMode.SELECTED_MEMBERS;
        this.session.state.selectedMemberIds = audience.supporterIds;
        this.session.state.externalRecipients = audience.externalRecipients.map(recipient => ({
          email: recipient.email,
          name: recipient.name
        }));
        this.volunteerAudienceSummary = audience;
        this.volunteerSnapshot = snapshot;
        this.logger.info("applyVolunteerAudience:", audience.title, "members:", audience.supporterIds.length, "contacts:", audience.externalRecipients.length, "excluded:", audience.excluded.length);
      } catch (error) {
        this.logger.error("applyVolunteerAudience failed", error);
        this.session.notify.error({
          title: "Volunteer audience could not be loaded",
          message: this.stringUtils.stringifyObject(error)
        });
      }
    }
  }

  private routeCompositionKey: string | null = null;
  private pendingDraftLoad = false;

  private async applyCompositionFromRoute(queryParams: ParamMap): Promise<void> {
    const draftId = emailComposerQueryValue(queryParams, StoredValue.DRAFT_ID);
    const copyOfId = emailComposerQueryValue(queryParams, StoredValue.COPY_OF);
    const key = draftId ? `draft:${draftId}` : copyOfId ? `copy-of:${copyOfId}` : null;
    if (!(key === this.routeCompositionKey)) {
      this.routeCompositionKey = key;
      if (key) {
        this.signatureOffered = true;
        this.replyQuotedMarkdown = null;
      }
      if (draftId) {
        this.pendingDraftLoad = true;
        await this.loadDraft(draftId);
        this.pendingDraftLoad = false;
      } else if (copyOfId) {
        this.pendingDraftLoad = true;
        await this.useAsTemplate(copyOfId);
        this.pendingDraftLoad = false;
      }
    }
  }

  protected newsletterMode(): boolean {
    return this.session.newsletterMode();
  }

  protected releaseNoteUpdateMode(): boolean {
    return this.session.releaseNoteUpdateMode();
    }

  protected async copyComposerStateAsJson(): Promise<void> {
    try {
      const sanitised = this.compositionsService.serialiseStateForStorage(this.session.state);
      const text = JSON.stringify(sanitised, null, 2);
      await navigator.clipboard.writeText(text);
      this.session.notify.success({title: "Copied", message: "Composer state copied to clipboard as JSON"});
    } catch (error) {
      this.logger.error("copyComposerStateAsJson failed:", error);
      this.session.notify.error({title: "Copy failed", message: "Could not copy composer state. See console for details."});
    }
  }

  protected committeeNotification: Notification | null = null;
  private committeeNotificationInputs: unknown[] = [];
  protected captureDefaultEventCards = false;
  ngDoCheck(): void {
    if (this.captureDefaultEventCards) {
      this.refreshCommitteeNotification();
    }
  }

  protected onSubjectModelChange(value: string): void {
    this.session.state.subject = value;
    this.userHasEditedComposer = true;
    this.syncSubjectFieldValidity();
  }

  private syncSubjectFieldValidity(): void {
    const valid = !!(this.session.state.subject ?? "").trim();
    this.composerMailTitle?.nativeElement.classList.toggle("is-invalid", !valid);
    this.subjectRequiredError?.nativeElement.classList.toggle("d-none", valid);
  }

  protected onComposerEditorEditingChange(editing: boolean): void {
    if (editing) {
      this.holdComposerChangeDetection("body");
    } else {
      this.releaseComposerChangeDetection("body");
    }
  }

  protected holdComposerChangeDetection(_source: string): void {
    this.changeDetector.markForCheck();
  }

  protected releaseComposerChangeDetection(_source: string): void {
    this.changeDetector.markForCheck();
  }

  private refreshCommitteeNotification(): void {
    if (!this.session.state.notificationConfig || !this.session.state.groupEventsFilter) {
      this.committeeNotification = null;
      this.committeeNotificationInputs = [];
    } else {
      const inputs = [
        this.session.state.notificationConfig,
        this.addresseePlaceholder(),
        this.session.state.selectedListId ?? undefined,
        this.session.state.selectedMemberIds,
        this.session.state.groupEvents,
        this.session.state.groupEventsFilter
      ];
      const unchanged = this.committeeNotification
        && this.committeeNotificationInputs.length === inputs.length
        && this.committeeNotificationInputs.every((value, index) => value === inputs[index]);
      if (!unchanged) {
        this.committeeNotificationInputs = inputs;
        this.committeeNotification = {
          cancelled: false,
          content: {
            notificationConfig: this.session.state.notificationConfig,
            text: {value: "", include: false},
            signoffText: {value: "", include: false},
            title: {value: this.session.state.subject ?? "", include: false},
            addresseeType: this.addresseePlaceholder(),
            listId: this.session.state.selectedListId ?? undefined,
            selectedMemberIds: this.session.state.selectedMemberIds,
            signoffAs: {value: "", include: false},
            includeDownloadInformation: false
          },
          groupEvents: this.session.state.groupEvents,
          groupEventsFilter: this.session.state.groupEventsFilter
        };
      }
    }
  }

  private usesDefaultEventCards(): boolean {
    return !this.eventsStepOmitted()
      && this.session.state.eventInclusion !== EventInclusionMode.NONE
      && !this.programme.generated()
      && !this.programme.formatted();
  }

  private async prepareDefaultEventCards(): Promise<void> {
    if (this.usesDefaultEventCards()) {
      this.captureDefaultEventCards = true;
      this.refreshCommitteeNotification();
      this.changeDetector.detectChanges();
      await this.whenDefaultEventCardsReady();
    } else {
      this.captureDefaultEventCards = false;
    }
  }

  private whenDefaultEventCardsReady(): Promise<void> {
    return new Promise(resolve => {
      const progress = {attempts: 0};
      const check = () => {
        const host = this.eventsContent?.nativeElement;
        const selected = this.session.state.groupEvents.filter(event => event.selected && !event.deleted);
        if (selected.length === 0 || host?.querySelector("[data-composer-event-id]") || progress.attempts >= 20) {
          resolve();
        } else {
          progress.attempts += 1;
          setTimeout(check, 50);
        }
      };
      check();
    });
  }

  private renderedEventsHtml(): string {
    if (this.eventsStepOmitted() || this.session.state.eventInclusion === EventInclusionMode.NONE) {
      return "";
    } else if (this.programme.generated() || this.programme.formatted()) {
      return this.programme.emailHtml();
    } else {
      return this.eventsContent?.nativeElement?.innerHTML ?? "";
    }
  }

  private renderedCommitteeFileHtmlForFragment(fragment: ComposerFragment): string {
    const sourcePagePath = this.session.state.context?.sourcePagePath;
    const sourcePage = sourcePagePath
      ? {
        href: this.documents.absoluteSourcePageUrl(),
        groupName: this.session.systemConfig?.group?.shortName || "",
        pageTitle: this.documents.sourcePageTitleOrFallback()
      }
      : null;
    return this.documents.committeeFilesFor(fragment).map(file => committeeFileEmailHtml({
      subject: this.documents.committeeFileNotificationItemFor(file).subject,
      markdown: hasCommitteeDocumentContent(file) ? file.document?.markdown || "" : "",
      link: {
        href: this.documents.committeeFileEmailUrl(file),
        label: this.documents.committeeFileLinkLabel(file)
      },
      sourcePage,
      include: this.documents.committeeFileInclude(fragment)
    })).join("");
  }

  private async campaignExclusionListId(emails: string[]): Promise<number | null> {
    const resolved = {listId: null as number | null};
    if (emails.length > 0) {
      const lists = await this.mailService.queryLists();
      const existing = (lists.lists ?? []).find(list => list.name === COMMITTEE_ROLE_CAMPAIGN_EXCLUSION_LIST_NAME);
      const created = existing ? null : await this.mailService.createList({name: COMMITTEE_ROLE_CAMPAIGN_EXCLUSION_LIST_NAME});
      resolved.listId = existing?.id ?? created?.id ?? null;
      if (resolved.listId !== null) {
        await this.mailService.addContactsToList({listId: resolved.listId, emails});
      }
    }
    return resolved.listId;
  }

  private readonly unbrandedAutoFillLimit = 20;
  protected pendingForwardedHeaderLines: string[] = [];
  private introEditorRef?: TiptapMarkdownEditor;
  private pendingIntroFocus = false;

  @ViewChildren(TiptapMarkdownEditor)
  private markdownEditors!: QueryList<TiptapMarkdownEditor>;

  @ViewChild("composerMailTitle") private composerMailTitle: ElementRef<HTMLInputElement>;
  @ViewChild("subjectRequiredError") private subjectRequiredError: ElementRef<HTMLElement>;
  @ViewChild("introEditor")
  set introEditor(editor: TiptapMarkdownEditor | undefined) {
    this.introEditorRef = editor;
    if (editor && this.pendingIntroFocus) {
      this.pendingIntroFocus = false;
      queueMicrotask(() => editor.focusAtStart());
    }
  }

  get introEditor(): TiptapMarkdownEditor | undefined {
    return this.introEditorRef;
  }

  protected onSubjectPaste(event: ClipboardEvent): void {
    const text = event.clipboardData?.getData("text/plain") ?? "";
    const html = event.clipboardData?.getData("text/html") ?? "";
    const plain = subjectTextFromPaste(text, html);
    const input = event.target as HTMLInputElement;
    const current = this.session.state.subject ?? "";
    const start = input.selectionStart ?? current.length;
    const end = input.selectionEnd ?? start;
    event.preventDefault();
    this.session.state.subject = `${current.slice(0, start)}${plain}${current.slice(end)}`;
  }

  protected onIntroRawPaste(event: TiptapPasteEvent): void {
    if (event.confirmed && !this.session.inboxReplyContext) {
      const existingIntro = this.session.state.introMarkdown ?? "";
      const recipientsChosen = composerRecipientsChosen(this.session.state);
      const headers = emailHeadersToApply(event.text, !!existingIntro.trim(), recipientsChosen, event.html ?? null);
      const titled = extractLeadingTitle(headers?.body ?? event.text, headers ? null : event.html);
      if (this.session.state.brandingMode === BrandingMode.UNBRANDED && headers) {
        this.recipients.clearRecipientSelection();
        this.recipients.forcedMemberId = null;
      }
      if (headers && this.session.state.brandingMode === BrandingMode.UNBRANDED) {
        event.consume();
        const asRecipient = (addr: {name: string; email: string}) => composerRecipientKeepingTypedRoleAddress({email: addr.email, name: addr.name || this.sender.nameFromEmail(addr.email) || null, saveForReuse: true}, this.recipientResolution.committeeRecipientAddresses());
        this.session.state.externalRecipients = appendUniqueRecipients([], headers.to.map(asRecipient));
        const toEmails = new Set(headers.to.map(recipient => recipient.email.toLowerCase()));
        this.session.state.ccRecipients = appendUniqueRecipients([], headers.cc.filter(recipient => !toEmails.has(recipient.email.toLowerCase())).map(asRecipient));
        this.session.state.subject = headers.subject || titled?.title || this.session.state.subject;
        const body = !headers.subject && titled ? titled.body : headers.body;
        this.session.state.introMarkdown = formattedPasteMarkdown(body);
        this.introEditor?.syncValue(this.session.state.introMarkdown);
        this.pendingForwardedHeaderLines = [];
        const unresolved = headers.forwardedHeaderLines.filter(line => /^(To|Cc):/i.test(line))
          .some(line => parseEmailAddressList(line.replace(/^(To|Cc):\s*/i, "")).length === 0);
        if (unresolved) {
          this.session.notify.warning({title: "Add the named recipients", message: "Some To or Cc lines contain names without email addresses. Select those people on Recipients before sending. The previous audience has been cleared."});
        } else if (recipientsChosen) {
          this.session.notify.warning({title: "Recipients changed", message: "The pasted draft has replaced the recipients you had chosen. Check Recipients before sending."});
        }
        queueMicrotask(() => this.introEditor?.focusAtEnd());
      } else if (titled) {
        const plan = planTitledIntroPaste(event.text, titled, this.session.state.subject ?? "", this.session.state.notificationConfig?.subject?.text ?? "", !!existingIntro.trim());
        if (plan.apply) {
          event.consume();
          this.session.state.subject = plan.subject || this.session.state.subject;
          this.session.state.introMarkdown = formattedPasteMarkdown(plan.body);
          this.introEditor?.syncValue(this.session.state.introMarkdown);
        }
      } else if (headers?.subject) {
        this.session.state.subject = headers.subject;
      }
      this.changeDetector.detectChanges();
    }
  }

  private automaticGeneratedSubjects(): string[] {
    const templateSubject = this.session.state.notificationConfig?.subject?.text ?? "";
    const newsletterPeriod = this.session.state.compositionKind === EmailCompositionKind.NEWSLETTER ? this.drafting.newsletterPeriodDescription() : null;
    const releaseNotePeriod = this.session.state.compositionKind === EmailCompositionKind.RELEASE_NOTE_UPDATE ? this.updateSettings.releaseNoteUpdatePeriodDescription(this.session.state, this.session.currentDraftId) : null;
    return [
      this.session.state.compositionKind === EmailCompositionKind.NEWSLETTER ? this.drafting.newsletterSubject() : null,
      this.drafting.lastAppliedNewsletterSubject,
      newsletterPeriod ? `What's coming up: ${newsletterPeriod}` : null,
      releaseNotePeriod ? releaseNoteUpdateSubject(templateSubject, templateSubject, releaseNotePeriod) : null
    ].filter((subject): subject is string => !!subject);
  }

  private subjectStillAutomatic(): boolean {
    const templateSubject = this.session.state.notificationConfig?.subject?.text ?? "";
    return subjectStillDefault(this.session.state.subject ?? "", templateSubject, this.automaticGeneratedSubjects());
  }

  protected dismissForwardedHeaderOffer(): void {
    this.pendingForwardedHeaderLines = [];
  }

  private savedSignatures(): EmailSignature[] {
    return this.sender.loggedInMemberRecord?.emailSignatures ?? [];
  }

  private savedSignatureForNewEmails(): string {
    return signatureForNewEmails(this.savedSignatures())?.markdown ?? "";
  }

  protected signatureMenuItems(): ButtonDropdownItem[] {
    const saved = this.savedSignatures().filter(signature => !!signature.markdown?.trim());
    return [
      ...saved.map(signature => ({id: signature.id, label: signature.name, icon: faSignature})),
      {id: "signature-divider", type: ButtonDropdownItemType.DIVIDER, hidden: saved.length === 0},
      {id: EmailComposer.MANAGE_SIGNATURES, label: "Manage signatures", icon: faPenToSquare}
    ];
  }

  protected onSignatureMenu(id: string): void {
    if (id === EmailComposer.MANAGE_SIGNATURES) {
      this.openSignatureEditing();
    } else {
      this.addSignatureToThisEmail(this.savedSignatures().find(signature => signature.id === id) ?? null);
    }
  }

  private openSignatureEditing(): void {
    this.signatures = cloneDeep(this.savedSignatures());
    this.selectedSignatureId = (signatureForNewEmails(this.signatures) ?? this.signatures[0])?.id ?? null;
    if (this.signatures.length === 0) {
      this.newSignature();
    }
    this.signatureEditing = true;
  }

  protected selectedSignature(): EmailSignature | null {
    return this.signatures.find(signature => signature.id === this.selectedSignatureId) ?? null;
  }

  protected newSignature(): void {
    const signature: EmailSignature = {
      id: generateUid(),
      name: `Signature ${this.signatures.length + 1}`,
      markdown: "",
      addToNewEmails: this.signatures.length === 0
    };
    this.signatures = [...this.signatures, signature];
    this.selectedSignatureId = signature.id;
  }

  protected changeSelectedSignature(changes: Partial<EmailSignature>): void {
    this.signatures = this.signatures.map(signature => signature.id === this.selectedSignatureId ? {...signature, ...changes} : signature);
  }

  protected setSignatureForNewEmails(addToNewEmails: boolean): void {
    this.signatures = withSignatureForNewEmails(this.signatures, this.selectedSignatureId, addToNewEmails);
  }

  protected deleteSelectedSignature(): void {
    this.signatures = this.signatures.filter(signature => signature.id !== this.selectedSignatureId);
    this.selectedSignatureId = this.signatures[0]?.id ?? null;
  }

  protected async saveSignatures(): Promise<void> {
    this.signatureSaving = true;
    try {
      const saved = await this.memberService.changeEmailSignatures(this.signatures);
      if (this.sender.loggedInMemberRecord) {
        this.sender.loggedInMemberRecord.emailSignatures = saved.signatures;
      }
      this.session.notify.success({title: "Signatures", message: "Your signatures are saved"});
    } catch (error) {
      this.session.notify.error({title: "Signatures", message: this.session.errorMessage(error)});
    } finally {
      this.signatureSaving = false;
      this.changeDetector.markForCheck();
    }
  }

  protected async saveSignatureAs(): Promise<void> {
    const newId = generateUid();
    this.signatures = signaturesSavedAs(this.signatures, this.savedSignatures(), this.selectedSignatureId, newId);
    this.selectedSignatureId = newId;
    await this.saveSignatures();
  }

  protected addSignatureToThisEmail(signature: EmailSignature | null): void {
    if (signature?.markdown?.trim()) {
      this.replaceIntroMarkdown(markdownWithChosenSignature(this.session.state.introMarkdown ?? "", signature.markdown, this.savedSignatures(), this.replyQuotedMarkdown));
    }
  }

  private addSignatureToNewMessage(): void {
    const ready = this.session.state.brandingMode === BrandingMode.UNBRANDED
      && !!this.sender.loggedInMemberRecord
      && !this.signatureOffered
      && !this.pendingDraftLoad
      && !this.session.currentDraftId
      && (!!this.session.inboxReplyContext || !this.openingInboxReply());
    if (ready) {
      this.signatureOffered = true;
      const body = this.session.state.introMarkdown ?? "";
      if (this.savedSignatureForNewEmails() && (this.session.inboxReplyContext || !body.trim())) {
        this.replaceIntroMarkdown(markdownWithSignature(body, this.savedSignatureForNewEmails(), this.replyQuotedMarkdown));
      }
    }
  }

  private removeUntouchedSignature(): void {
    const signature = this.savedSignatureForNewEmails().trim();
    if (signature && (this.session.state.introMarkdown ?? "").trim() === signature) {
      this.replaceIntroMarkdown("");
      this.signatureOffered = false;
    }
  }

  private replaceIntroMarkdown(markdown: string): void {
    this.session.state.introMarkdown = markdown;
    this.introEditorRef?.syncValue(markdown);
    this.session.contentChanged.next();
    this.changeDetector.markForCheck();
  }

  protected onIntroMarkdownChange(value: string): void {
    this.session.state.introMarkdown = value ?? "";
    this.session.contentChanged.next();
    if (!(this.session.state.addresseeType === AddresseeType.NONE)) {
      const firstLine = (value ?? "")
        .replace(/^[\s>*_`#-]+/, "")
        .split(/\r?\n/)[0]
        ?.trim() ?? "";
      if (/^(hi|hello|hey|dear|good (morning|afternoon|evening))\b/i.test(firstLine)) {
        this.session.state.addresseeType = AddresseeType.NONE;
      }
    }
  }

  protected async onDocumentSelected(event: Event): Promise<void> {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (file) {
      this.documentImporting = true;
      this.session.notify.progress({title: "Document import", message: `Converting ${file.name}…`});
      try {
        const converted = await this.documentConversionService.convertFile(file);
        const markdown = this.documentConversionService.separateEditingBlocks(converted.markdown);
        this.session.state.introMarkdown = [this.session.state.introMarkdown, markdown].filter(Boolean).join("\n\n");
        this.introEditor?.syncValue(this.session.state.introMarkdown);
        this.introEditor?.focusAtEnd();
        this.session.notify.success({
          title: "Document imported",
          message: `Review the content from ${file.name} before sending`
        });
      } catch (error) {
        this.session.notify.error({
          title: "Document import failed",
          message: error?.error?.error || error?.message || "An unexpected error occurred"
        });
      } finally {
        this.documentImporting = false;
      }
    }
  }

  private autoSelectNotificationConfig(): void {
    if (!this.session.state.notificationConfigListing || this.session.state.brandingMode === BrandingMode.UNBRANDED) {
      return;
    } else {
      const candidates = this.mailMessagingService.notificationConfigs(this.session.state.notificationConfigListing);
      const restoredConfig = candidates.find(candidate => candidate.id === this.session.state.notificationConfig?.id);
      if (restoredConfig && !this.session.state.notificationConfig?.subject && !this.session.state.notificationConfig?.templateName) {
        this.session.state.notificationConfig = cloneDeep(restoredConfig);
      }
      const forced = this.forcedConfigId
        ? candidates.find(candidate => candidate.id === this.forcedConfigId)
        : undefined;
      if (forced && !this.userPickedEmailType) {
        if (forced.id !== this.session.state.notificationConfig?.id) {
          this.applyNotificationConfig(forced);
        }
        this.applyGroupEventCampaignRecipients();
      } else if (!this.userPickedEmailType) {
        const rememberedId = this.rememberBranding
          ? this.uiActions.initialValueFor(StoredValue.COMPOSER_LAST_CONFIG, null)
          : null;
        const remembered = rememberedId ? candidates.find(candidate => candidate.id === rememberedId) : undefined;
        const preferred = this.preferredConfigForCurrentContext(candidates);
        const fallback = !this.session.state.notificationConfig?.id && candidates.length > 0 ? candidates[0] : undefined;
        const next = remembered ?? preferred ?? fallback;
        if (next && next.id !== this.session.state.notificationConfig?.id) {
          this.applyNotificationConfig(next);
          this.applyGroupEventCampaignRecipients();
        }
      }
    }
  }

  private applyGroupEventCampaignRecipients(): void {
    const config = this.session.state.notificationConfig;
    if (this.session.state.context?.source === EmailComposerContextSource.GROUP_EVENT
      && !this.recipients.userPickedRecipientMode
      && this.session.state.brandingMode !== BrandingMode.UNBRANDED
      && config?.defaultMemberSelection === MemberSelection.MAILING_LIST) {
      this.session.state.recipientMode = RecipientMode.ENTIRE_LIST;
      this.session.state.sendingChannel = SendingChannel.CAMPAIGN;
      this.session.state.preFilterKey = null;
      this.session.state.selectedMemberIds = [];
      if (isNumber(config.defaultListId)) {
        this.session.state.selectedListId = config.defaultListId;
      }
      this.recipients.applyDefaultListIfNeeded();
      this.recipients.syncRecipientAddressMode();
      this.syncQueryValues({
        [StoredValue.EMAIL_TYPE]: RecipientMode.ENTIRE_LIST,
        [StoredValue.LIST_ID]: this.session.state.selectedListId?.toString() ?? null,
        [StoredValue.PRE_FILTER]: null
      });
    }
  }

  private preferredConfigForCurrentContext(candidates: NotificationConfig[]): NotificationConfig | undefined {
    const configId = this.session.state.context?.source === EmailComposerContextSource.GROUP_EVENT
      ? notificationConfigIdFor(this.session.systemConfig?.group, this.session.state.singleEvent?.groupEvent?.item_type)
      : null;
    return configId ? candidates.find(candidate => candidate.id === configId) : undefined;
  }

  setBrandingMode(mode: BrandingMode, preserveRecipientMode = false): void {
    const previousMode = this.session.state.brandingMode;
    const clearRecipients = previousMode !== mode && mode === BrandingMode.UNBRANDED
      && !preserveRecipientMode && !this.recipientResolution.committeeOnlyAudience();
    this.session.state.brandingMode = mode;
    if (previousMode !== mode) {
      this.unbrandedListSendWarningDismissed = false;
      this.unbrandedSenderAlertDismissed = false;
    }
    if (mode === BrandingMode.UNBRANDED) {
      this.fragmentEditor.ensureUnbrandedMessage(this.session.state);
      this.addSignatureToNewMessage();
      const templateSubject = this.session.state.notificationConfig?.subject?.text;
      if (templateSubject && this.session.state.subject?.trim() === templateSubject.trim()) {
        this.session.state.subject = "";
      }
      this.recipients.recipientsPanelExpanded = true;
      if (clearRecipients) {
        this.recipients.clearRecipientSelection();
      } else {
        if (previousMode !== mode) {
          this.recipients.keepListPeoplePrivate();
        }
        this.recipients.ensureSelectedListIsOnTo();
      }
      if (this.stepperActiveTab === EmailComposerStepKey.EVENTS) {
        this.goToStepKey(EmailComposerStepKey.COMPOSE);
      }
    } else {
      if (previousMode === BrandingMode.UNBRANDED) {
        this.removeUntouchedSignature();
      }
      if (!this.session.state.notificationConfig) {
        this.autoSelectNotificationConfig();
      }
    }
    if (previousMode !== mode) {
      this.recipients.syncRecipientAddressMode();
    }
    this.syncQueryValues({
      [StoredValue.BRANDING]: mode,
      ...(mode === BrandingMode.UNBRANDED ? {[StoredValue.CONFIG_ID]: null} : {}),
      ...(clearRecipients ? {
        [StoredValue.EMAIL_TYPE]: RecipientMode.SELECTED_MEMBERS,
        [StoredValue.LIST_ID]: null,
        [StoredValue.PRE_FILTER]: null
      } : {})
    });
  }

  chooseBrandingMode(mode: BrandingMode): void {
    this.setBrandingMode(mode);
    if (this.rememberBranding) {
      this.uiActions.saveValueFor(StoredValue.BRANDING, mode);
    }
  }

  private async loadSavedExternalRecipients(): Promise<void> {
    try {
      this.recipients.savedExternalRecipients = await this.externalRecipientService.list();
    } catch (error) {
      this.logger.error("loadSavedExternalRecipients failed:", error);
      this.recipients.savedExternalRecipients = [];
    }
  }

  protected composerStatusTitle(unbrandedSenderReady: boolean, unbrandedSenderLoading: boolean, templateValidationVisible = false): string {
    if (templateValidationVisible) {
      return "Before you can continue";
    } else if (unbrandedSenderLoading) {
      return "Loading sender";
    } else if (unbrandedSenderReady) {
      return "Sender";
    } else {
      return "Composer";
    }
  }

  protected async openMemberRecord(member: Member): Promise<void> {
    const fullMember = member?.id ? await this.memberService.getById(member.id) : member;
    this.modalService.show(MemberAdminModalComponent, {
      class: "modal-xl",
      animated: false,
      show: true,
      initialState: {
        editMode: EditMode.EDIT,
        member: cloneDeep(fullMember),
        members: this.recipientSources.members()
      }
    });
  }

  protected openSavedAddress(recipient: ComposerExternalRecipient): void {
    void this.router.navigate(["/", ...AdminMembersPath.VOLUNTEERS.split("/")], {
      queryParams: encodedQueryParams({
        [StoredValue.TAB]: VolunteerWorkspaceView.CONTACTS,
        [StoredValue.SEARCH]: recipient.email || null
      }, LINKED_PAGE_QUERY_SPECS)
    });
  }

  protected openSavedAddressesAdmin(): void {
    void this.router.navigate(["/", ...AdminMembersPath.VOLUNTEERS.split("/")], {
      queryParams: encodedQueryParams({[StoredValue.TAB]: VolunteerWorkspaceView.CONTACTS}, LINKED_PAGE_QUERY_SPECS)
    });
  }

  protected contentIsPersonalised(): boolean {
    const {top, bottom, combined} = this.composedBodyParts();
    return composerContentHasPersonalisation([this.session.state.subject, top, bottom, combined], defaultAddresseeTypeForBranding(this.session.state.brandingMode, this.session.state.addresseeType));
  }

  protected sharedToAddressPreview(): string {
    const names = this.recipientResolution.uniqueEntriesFrom(this.session.state.externalRecipients ?? [])
      .map(entry => entry.name)
      .filter(name => !!name);
    if (names.length === 0) {
      return "";
    } else {
      return `(${names.join(", ")})`;
    }
  }

  protected replyCcSuggestionLabel(): string {
    return this.recipients.replyCcSuggestion.map(recipient => recipient.name || recipient.email).join(", ");
    }

  private applyUrlStateToComposer(queryParams: ParamMap): void {
    this.composerSettingsOpen = emailComposerQueryValue(queryParams, StoredValue.CONFIGURE) === "true";
    const storedCompositionRoute = !!emailComposerQueryValue(queryParams, StoredValue.DRAFT_ID) || !!emailComposerQueryValue(queryParams, StoredValue.COPY_OF);
    const branding = emailComposerQueryValue(queryParams, StoredValue.BRANDING);
    const storedBranding = this.uiActions.initialValueFor(StoredValue.BRANDING, BrandingMode.BRANDED);
    const useRememberedBranding = this.rememberBranding && !branding && openedDirectly(queryParams, this.route.snapshot.paramMap);
    if (!storedCompositionRoute) {
      if (branding === BrandingMode.UNBRANDED && this.session.state.brandingMode !== BrandingMode.UNBRANDED) {
        this.setBrandingMode(BrandingMode.UNBRANDED, true);
      } else if (branding === BrandingMode.BRANDED && this.session.state.brandingMode !== BrandingMode.BRANDED) {
        this.setBrandingMode(BrandingMode.BRANDED, true);
      } else if (useRememberedBranding && storedBranding === BrandingMode.UNBRANDED && this.session.state.brandingMode !== BrandingMode.UNBRANDED) {
        this.setBrandingMode(BrandingMode.UNBRANDED, true);
      } else if (useRememberedBranding && storedBranding === BrandingMode.BRANDED && this.session.state.brandingMode !== BrandingMode.BRANDED) {
        this.setBrandingMode(BrandingMode.BRANDED, true);
      }
    }
    const emailType = emailComposerQueryValue(queryParams, StoredValue.EMAIL_TYPE);
    if (!storedCompositionRoute && emailType === RecipientMode.ENTIRE_LIST && this.session.state.brandingMode !== BrandingMode.UNBRANDED && this.session.state.recipientMode !== RecipientMode.ENTIRE_LIST) {
      this.session.state.recipientMode = RecipientMode.ENTIRE_LIST;
      this.session.state.sendingChannel = this.recipientResolution.sendingAsCampaign()
        ? SendingChannel.CAMPAIGN
        : SendingChannel.TRANSACTIONAL_BATCH;
      this.session.state.preFilterKey = null;
    } else if (!storedCompositionRoute && emailType === RecipientMode.SELECTED_MEMBERS && this.session.state.recipientMode !== RecipientMode.SELECTED_MEMBERS) {
      const keepEventOnList = this.session.state.context?.source === EmailComposerContextSource.GROUP_EVENT && !this.recipients.userPickedRecipientMode;
      if (!keepEventOnList) {
        this.session.state.recipientMode = RecipientMode.SELECTED_MEMBERS;
        this.session.state.sendingChannel = SendingChannel.TRANSACTIONAL_BATCH;
      }
    }
    const listId = emailComposerQueryValue(queryParams, StoredValue.LIST_ID);
    if (!storedCompositionRoute && listId) {
      const numeric = Number(listId);
      if (!Number.isNaN(numeric)) {
        if (this.session.state.recipientMode === RecipientMode.ENTIRE_LIST) {
          this.session.state.selectedListId = numeric;
        } else if (this.session.state.narrowListId !== numeric) {
          this.session.state.narrowListId = numeric;
        }
      }
    } else if (!storedCompositionRoute && this.session.state.recipientMode === RecipientMode.ENTIRE_LIST) {
      this.recipients.applyDefaultListIfNeeded();
    }
    const tab = emailComposerQueryValue(queryParams, StoredValue.TAB);
    if (tab) {
      const matchingStep = EMAIL_COMPOSER_STEPS.find(step => step.key === tab);
      if (matchingStep && matchingStep.key !== this.stepperActiveTab) {
        this.stepperActiveTab = matchingStep.key;
        this.session.activeStep = matchingStep.key;
        queueMicrotask(() => this.stepperRef?.value?.set(matchingStep.key as unknown as number));
      }
      if (matchingStep?.key === EmailComposerStepKey.REVIEW) {
        this.autoPreviewPending = true;
        this.maybeAutoRefreshPreview();
      }
    }
    const preFilter = emailComposerQueryValue(queryParams, StoredValue.PRE_FILTER);
    if (preFilter && values(MemberSelection).includes(preFilter as MemberSelection)) {
      this.session.state.preFilterKey = preFilter as MemberSelection;
    }
    const eventInclusion = emailComposerQueryValue(queryParams, StoredValue.EVENT_INCLUSION);
    if (eventInclusion && values(EventInclusionMode).includes(eventInclusion as EventInclusionMode)) {
      this.session.state.eventInclusion = eventInclusion as EventInclusionMode;
      if (this.session.state.eventInclusion === EventInclusionMode.AUTO_INCLUDE) {
        this.events.ensureGroupEventsFilter();
      }
    }
    const divider = emailComposerQueryValue(queryParams, StoredValue.DIVIDER);
    if (divider && values(SectionDividerStyle).includes(divider as SectionDividerStyle)) {
      const style = divider as SectionDividerStyle;
      this.session.state.introDividerAfter = style;
      this.session.state.eventsDividerAfter = style;
      this.session.state.signoffDividerAfter = style;
    }
    const dateFromMillis = emailComposerQueryValue(queryParams, StoredValue.DATE_FROM);
    const dateToMillis = emailComposerQueryValue(queryParams, StoredValue.DATE_TO);
    if (this.session.state.groupEventsFilter && dateFromMillis) {
      const fromMillis = Number(dateFromMillis);
      if (!Number.isNaN(fromMillis)) {
        this.session.state.groupEventsFilter.fromDate = this.dateUtils.asDateValue(fromMillis);
      }
    }
    if (this.session.state.groupEventsFilter && dateToMillis) {
      const toMillis = Number(dateToMillis);
      if (!Number.isNaN(toMillis)) {
        this.session.state.groupEventsFilter.toDate = this.dateUtils.asDateValue(toMillis);
      }
    }
    if (!storedCompositionRoute && this.session.state.eventInclusion === EventInclusionMode.AUTO_INCLUDE && this.session.state.groupEventsFilter) {
      this.events.selectedDateRangePreset = this.events.matchPresetToCurrentRange();
      const eventsAlreadyLoaded = this.session.state.groupEvents.length > 0;
      if (!eventsAlreadyLoaded) {
        void this.events.populateGroupEvents();
      }
    }
    this.recipients.applyForcedMemberSelection();
    this.applyInboxReplyHandoffIfAny(queryParams);
    this.applyVideoMeetingInviteHandoffIfAny();
    this.addSignatureToNewMessage();
  }

  private applyInboxReplyHandoffIfAny(queryParams: ParamMap): void {
    const reply = this.inboxReplyHandoff.consume();
    if (reply) {
      this.applyInboxReply(reply);
    } else {
      void this.rebuildInboxReplyFromRoute(queryParams);
    }
  }

  private applyVideoMeetingInviteHandoffIfAny(): void {
    const invite = this.videoMeetingInviteHandoff.consume();
    if (invite) {
      this.session.state.subject = invite.subject;
      this.session.state.introMarkdown = invite.body;
      if (invite.selectedListId != null) {
        this.session.state.recipientMode = RecipientMode.ENTIRE_LIST;
        this.session.state.selectedListId = invite.selectedListId;
        this.session.state.sendingChannel = SendingChannel.CAMPAIGN;
      }
      if (invite.externalRecipients?.length) {
        this.session.state.externalRecipients = invite.externalRecipients.map(recipient => ({
          email: recipient.email,
          name: recipient.name
        }));
        if (invite.selectedListId == null) {
          this.session.state.recipientMode = RecipientMode.SELECTED_MEMBERS;
          this.session.state.sendingChannel = SendingChannel.TRANSACTIONAL_BATCH;
        }
      }
      if (invite.attachments?.length) {
        const existingUrls = new Set((this.session.state.attachments ?? []).map(attachment => attachment.url));
        const additions = invite.attachments.filter(attachment => !existingUrls.has(attachment.url));
        this.session.state.attachments = [...(this.session.state.attachments ?? []), ...additions];
      }
    }
  }

  private async rebuildInboxReplyFromRoute(queryParams: ParamMap): Promise<void> {
    const slug = emailComposerQueryValue(queryParams, StoredValue.THREAD);
    if (slug && !this.session.inboxReplyContext) {
      this.inboxReplyLoading = true;
      try {
        const forward = emailComposerQueryValue(queryParams, StoredValue.FORWARD) === "true";
        const replyAll = emailComposerQueryValue(queryParams, StoredValue.REPLY_ALL) === "true";
        const messageId = emailComposerQueryValue(queryParams, StoredValue.MESSAGE);
        const threadMessages = replyAll || !messageId ? await this.inboxService.getThread(slug) : null;
        const threadId = threadMessages ? inboxThreadId(threadMessages.thread) : slug;
        const messages = threadMessages?.messages ?? [];
        const target = messageId ? inboxMessageMatchingId(messages, messageId) : newestInboxMessage(messages);
        if (threadId && (!threadMessages || target)) {
          const replyThreadId = target?.threadId || threadId;
          const reply = await this.inboxService.composeReply(replyThreadId, {
            threadId: replyThreadId,
            messageId: target?.messageId || messageId,
            forward
          });
          if (replyAll && target) {
            const aliases = await this.inboxService.listAliases();
            reply.cc = replyAllRecipients(reply, target, aliases.flatMap(alias => aliasMailboxAddresses(alias)));
            reply.replyAll = true;
          }
          this.applyInboxReply({...reply, forward}, true);
        } else {
          this.logger.error("No matching message on thread", slug, "so no reply to rebuild");
        }
      } catch (error) {
        this.logger.error("Failed to rebuild inbox reply for thread", slug, error);
      } finally {
        this.inboxReplyLoading = false;
      }
    } else {
      this.inboxReplyLoading = false;
    }
  }

  private applyInboxReply(reply: InboxReplyComposeResponse, rebuiltFromRoute: boolean = false): void {
    this.logger.info(rebuiltFromRoute ? "Inbox reply rebuilt from thread in URL:" : "Inbox reply handoff consumed:", JSON.stringify({
      to: reply.to,
      subject: reply.subject,
      senderRoleType: reply.senderRoleType,
      threadId: reply.threadId,
      inboxMessageId: reply.inboxMessageId,
      forward: reply.forward
    }));
    if (this.session.state.brandingMode !== BrandingMode.UNBRANDED) {
      this.setBrandingMode(BrandingMode.UNBRANDED);
    }
    this.session.state.recipientMode = RecipientMode.SELECTED_MEMBERS;
    this.session.state.sendingChannel = SendingChannel.TRANSACTIONAL_BATCH;
    this.session.state.recipientAddressMode = RecipientAddressMode.PERSONAL;
    this.recipients.recipientAddressModeTouched = true;
    this.session.state.addresseeType = AddresseeType.NONE;
    this.session.state.selectedMemberIds = [];
    this.session.state.selectedListId = null;
    this.session.state.narrowListId = null;
    this.session.state.ccRecipients = [];
    this.session.state.bccRecipients = [];
    this.session.state.externalRecipients = reply.forward || !reply.to
      ? []
      : [{email: reply.to.email, name: reply.to.name ?? undefined, saveForReuse: false}];
    this.recipients.syncRecipientAddressMode();
    if (reply.forward) {
      this.recipients.replyCcSuggestion = [];
      this.applyForwardedAttachments(reply.attachments ?? []);
    } else {
      const replyCc = (reply.cc ?? []).map(address => ({
        email: address.email,
        name: address.name ?? undefined,
        saveForReuse: false
      }));
      if (reply.replyAll) {
        this.session.state.ccRecipients = replyCc;
        this.recipients.replyCcSuggestion = [];
      } else {
        this.recipients.replyCcSuggestion = replyCc;
      }
    }
    this.session.state.subject = reply.subject;
    if (reply.senderRoleType) {
      this.session.state.unbrandedSenderRoleType = reply.senderRoleType;
      this.session.state.unbrandedSenderEmail = reply.senderRoleEmail ?? null;
    }
    this.fragmentEditor.addIntroFragment(this.session.state);
    this.fragmentEditor.expandedFragmentIds.add("intro");
    const placeholder = "\n\n";
    const existingBody = this.session.state.introMarkdown ?? "";
    const quotedMarkdown = this.htmlToReplyMarkdown(reply.quotedHtml);
    const alreadyHasQuote = !!this.session.inboxReplyContext && this.session.inboxReplyContext.inboxMessageId === reply.inboxMessageId;
    const keepExistingBody = alreadyHasQuote || (!rebuiltFromRoute && existingBody.length > 0);
    if (!keepExistingBody) {
      this.session.state.introMarkdown = placeholder + quotedMarkdown;
    }
    this.signatureOffered = keepExistingBody;
    this.replyQuotedMarkdown = quotedMarkdown;
    this.session.inboxReplyContext = {
      threadId: reply.threadId,
      aliasId: reply.aliasId,
      senderRoleType: reply.senderRoleType,
      mailboxConnectionId: reply.mailboxConnectionId,
      inboxMessageId: reply.inboxMessageId,
      inReplyTo: reply.inReplyTo,
      references: reply.references
    };
    this.session.state.inboxReplyContext = this.session.inboxReplyContext;
    this.logger.info("Inbox reply applied:", JSON.stringify({
      ...this.session.inboxReplyContext,
      externalRecipients: this.session.state.externalRecipients
    }));
    this.addSignatureToNewMessage();
    if (this.introEditorRef) {
      this.introEditorRef.syncValue(this.session.state.introMarkdown ?? "");
      queueMicrotask(() => this.introEditorRef?.focusAtStart());
    } else {
      this.pendingIntroFocus = true;
    }
    this.changeDetector.markForCheck();
  }

  private applyForwardedAttachments(attachments: InboxAttachment[]): void {
    const unsupported = attachments.filter(attachment => !this.attachmentExtensionSupported(attachment.filename));
    if (unsupported.length) {
      this.session.notify.warning({
        title: "Attachments",
        message: `${unsupported.map(attachment => attachment.filename).join(", ")} can't be forwarded by email — the mail platform doesn't support ${unsupported.map(attachment => attachment.filename.split(".").pop()).join(", ")} files.`
      });
    }
    const existingUrls = new Set((this.session.state.attachments ?? []).map(attachment => attachment.url));
    const forwarded = attachments
      .filter(attachment => this.attachmentExtensionSupported(attachment.filename))
      .map(attachment => ({
        name: attachment.filename,
        url: this.urlService.absolutePathForAWSFileName(attachment.s3Key, this.urlService.publicBaseUrl()),
        sizeBytes: attachment.sizeBytes
      }))
      .filter(attachment => !existingUrls.has(attachment.url));
    this.session.state.attachments = [...(this.session.state.attachments ?? []), ...forwarded];
  }

  private attachmentExtensionSupported(fileName: string): boolean {
    return emailAttachmentSupported(fileName);
  }

  private htmlToReplyMarkdown(html: string | null | undefined): string {
    if (!html) {
      return "";
    } else {
      try {
        return this.turndownService.turndown(this.htmlContentForReplyMarkdown(html));
      } catch (error) {
        this.logger.warn("turndown failed for reply quotedHtml; falling back to raw text", error);
        const tmp = document.createElement("div");
        tmp.innerHTML = html;
        this.removeReplyMarkdownNonContent(tmp);
        return (tmp.textContent ?? "").split(/\r?\n/).map(line => `> ${line}`).join("\n");
      }
    }
  }

  private htmlContentForReplyMarkdown(html: string): string {
    const container = document.createElement("div");
    container.innerHTML = html;
    this.removeReplyMarkdownNonContent(container);
    return container.innerHTML;
  }

  private removeReplyMarkdownNonContent(container: HTMLElement): void {
    container.querySelectorAll("style, script, title, meta, link, head").forEach(element => element.remove());
    container.querySelectorAll<HTMLElement>("[style]").forEach(element => {
      if (HIDDEN_STYLE_PATTERN.test(element.getAttribute("style") ?? "")) {
        element.remove();
      }
    });
    container.querySelectorAll("img").forEach(image => {
      if (this.trackingPixel(image)) {
        image.remove();
      }
    });
  }

  private trackingPixel(image: HTMLImageElement): boolean {
    const dimensions = [image.getAttribute("width"), image.getAttribute("height")]
      .map(dimension => Number.parseInt(dimension ?? "", 10))
      .filter(dimension => Number.isFinite(dimension));
    return dimensions.length > 0 && dimensions.every(dimension => dimension <= TRACKING_PIXEL_MAX_DIMENSION);
  }

  protected priorSendExclusions: PriorSendExclusion[] = [];
  protected includeAlreadySent: boolean = false;
  protected priorSendDetailsExpanded: boolean = false;

  onPriorSendExclusionsChange(exclusions: PriorSendExclusion[]): void {
    this.priorSendExclusions = exclusions ?? [];
    if (this.priorSendExclusions.length === 0) {
      this.priorSendDetailsExpanded = false;
      this.includeAlreadySent = false;
    }
  }

  toggleIncludeAlreadySent(): void {
    this.includeAlreadySent = !this.includeAlreadySent;
  }

  togglePriorSendDetails(): void {
    this.priorSendDetailsExpanded = !this.priorSendDetailsExpanded;
  }

  priorSendDateRangeLabel(): string {
    if (this.priorSendExclusions.length === 0) {
      return "";
    } else {
      const sortedDates = this.priorSendExclusions.map(entry => entry.sentAt).sort((a, b) => a - b);
      const earliest = this.dateUtils.displayDate(sortedDates[0]);
      const latest = this.dateUtils.displayDate(sortedDates[sortedDates.length - 1]);
      return earliest === latest ? ` on ${earliest}` : ` between ${earliest} and ${latest}`;
    }
  }

  priorSendDateLabel(sentAt: number): string {
    return this.dateUtils.displayDate(sentAt);
  }

  onEventsDividerChange(style: SectionDividerStyle): void {
    this.session.state.eventsDividerAfter = style;
  }

  onBetweenEventsDividerChange(style: SectionDividerStyle): void {
    this.session.state.betweenEventsDivider = style;
  }

  protected templateContentHtml: string | null = null;
  protected templateContentFetching = false;
  protected templateContentError: string | null = null;
  private lastTemplateContentTemplateName: string | null = null;

  protected eventsPreviewSummary(): string {
    if (this.session.state.eventInclusion === EventInclusionMode.AUTO_INCLUDE) {
      const count = this.events.selectedGroupEventCount();
      return count > 0 ? this.stringUtils.pluraliseWithCount(count, "event") : "No events selected";
    } else {
      if (this.session.state.eventInclusion === EventInclusionMode.SINGLE_EVENT) {
        return this.session.state.singleEvent?.groupEvent?.title ?? "Single event (none loaded)";
      } else {
        return "No events";
      }
    }
  }

  protected findArticleBlock(id: string): ArticleBlock | null {
    return (this.session.state.articleBlocks ?? []).find(block => block.id === id) ?? null;
  }

  protected onSingleArticleBlockChange(updated: ArticleBlock): void {
    this.session.state.articleBlocks = (this.session.state.articleBlocks ?? []).map(b => b.id === updated.id ? updated : b);
    }

  onEmailConfigChanged(config: NotificationConfig): void {
    if (config?.id && config.id === this.session.state.notificationConfig?.id) {
      this.session.state.bannerId = config.bannerId ?? this.session.state.bannerId ?? null;
      if (this.session.state.notificationConfig) {
        this.session.state.notificationConfig.bannerId = this.session.state.bannerId;
      }
    } else {
      this.newComposition(config);
    }
  }

  private applyNotificationConfig(config: NotificationConfig): void {
    const previousConfigSubject = this.session.state.notificationConfig?.subject?.text ?? "";
    const sameConfig = !!config?.id && config.id === this.session.state.notificationConfig?.id;
    if (!sameConfig) {
      this.workflowArrivalConfigId = null;
      this.onPriorSendExclusionsChange([]);
    }
    const preservedBanner = sameConfig ? (this.session.state.bannerId ?? this.session.state.notificationConfig?.bannerId) : null;
    const userTypedCustomSubject = !!this.session.state.subject?.trim() && this.session.state.subject !== previousConfigSubject;
    this.session.state.notificationConfig = config ? cloneDeep(config) : null;
    this.postSendActionWarningDismissed = false;
    this.session.state.bannerId = preservedBanner ?? this.session.state.notificationConfig?.bannerId ?? null;
    if (this.session.state.notificationConfig) {
      this.session.state.notificationConfig.bannerId = this.session.state.bannerId;
    }
    if (this.eventsStepOmitted() && this.session.state.eventInclusion !== EventInclusionMode.NONE) {
      this.events.setEventInclusionMode(EventInclusionMode.NONE);
    }
    if (!userTypedCustomSubject) {
      this.session.state.subject = this.session.state.brandingMode === BrandingMode.UNBRANDED
        ? ""
        : this.session.state.notificationConfig?.subject?.text ?? "";
    }
    this.session.state.signoffRoles = this.validSignoffRolesFor(this.session.state.notificationConfig?.signOffRoles ?? []);
    this.recipients.applyRecipientDefaultsFrom(this.session.state.notificationConfig, !sameConfig && this.userPickedEmailType);
    this.syncQueryValues({
      [StoredValue.CONFIG_ID]: this.configQueryValue(this.session.state.notificationConfig),
      [StoredValue.LIST_ID]: this.session.state.recipientMode === RecipientMode.ENTIRE_LIST ? this.session.state.selectedListId?.toString() ?? null : null,
      [StoredValue.PRE_FILTER]: this.session.state.recipientMode === RecipientMode.SELECTED_MEMBERS ? this.session.state.preFilterKey ?? null : null,
      [StoredValue.EMAIL_TYPE]: this.session.state.recipientMode
    });
    if (this.rememberBranding && this.session.state.notificationConfig?.id) {
      this.uiActions.saveValueFor(StoredValue.COMPOSER_LAST_CONFIG, this.session.state.notificationConfig.id);
    }
    this.refreshTemplateContent();
    this.fragmentEditor.ensureFragmentOrder(this.session.state);
    this.maybeAutoRefreshPreview();
    if (!sameConfig) {
      this.recipients.syncedNotificationBccKey = null;
    }
    this.recipients.syncNotificationConfigBccIntoBcc();
  }

  protected composerRoleDefaultsHelp(): string {
    if (this.session.state.notificationConfig?.composerRoleDefaults === ComposerRoleDefaults.CURRENT_USER) {
      return "Sender and sign-off start from your committee role. Reply-To starts blank so replies go to the From address unless you set one.";
    } else if (this.session.state.notificationConfig?.composerRoleDefaults === ComposerRoleDefaults.SELECT_AT_SEND) {
      return "Choose the sender from any mapped committee member, then choose Reply-To and sign-off roles for this email.";
    } else {
      return "Reply-To and Sign-off start from Mail Settings. Click Select All As Me if you want sign-off to use your roles instead.";
    }
  }

  protected forcedMemberLabel(): string {
    const member = this.recipientSources.memberById(this.recipients.forcedMemberId);
    if (!member) {
      return "the selected member";
    } else {
      const name = this.memberFullName(member);
      return member.email && this.mayViewMemberAddresses() ? `${name} (${member.email})` : name;
    }
  }

  protected mayViewMemberAddresses(): boolean {
    return !this.salesforceEnabled || this.sender.loggedInMemberRecord?.canViewMemberData === true;
  }

  private memberFullName(member: Member): string {
    const fullName = `${member.firstName ?? ""} ${member.lastName ?? ""}`.trim();
    return fullName || member.displayName?.trim() || "the selected member";
  }

  protected memberSendBlockReason(member: Member, pickedByName = false): string | null {
    const rules = this.recipientSources.sendRules();
    const reason = memberSendBlockReason(member, pickedByName ? {...rules, respectHeadOfficeConsent: false} : rules);
    return reason ? MEMBER_SEND_BLOCK_REASON_LABELS[reason] : null;
  }

  private unavailableRecipientsSnapshot: UnavailableRecipientsSnapshot | null = null;
  private unavailableRecipients(): UnavailableRecipientsSnapshot {
    return this.recipientSources.workflowRemovesRecipients() ? NO_UNAVAILABLE_RECIPIENTS : this.unavailableSendRecipients();
  }

  private unavailableSendRecipients(): UnavailableRecipientsSnapshot {
    const entries = [...this.recipientResolution.uniqueSendEntries(), ...this.copiedMemberEntries()];
    const committeeEmails = this.recipients.committeeCcEmails();
    const key = [this.recipientSources.respectsBlocks(), this.recipientSources.respectsDoNotEmail(), this.recipientSources.respectsHeadOfficeConsent(),
      this.recipientSources.unsubscribeReferenceListId(), committeeEmails.join(",")].join("|");
    const snapshot = this.unavailableRecipientsSnapshot;
    if (!snapshot || snapshot.entries !== entries || snapshot.key !== key) {
      const blocked = this.blockedSelectedMembers(entries, committeeEmails, this.recipients.committeeRoleEmails());
      const unavailable = uniqBy(blocked, entry => entry.member.id || entry.member.email);
      this.unavailableRecipientsSnapshot = {
        entries,
        key,
        unavailable,
        reasons: Object.fromEntries(blocked.flatMap(entry => [entry.member.email, entry.email]
          .filter((email): email is string => !!email)
          .map(email => [email.toLowerCase(), entry.reason])))
      };
    }
    return this.unavailableRecipientsSnapshot;
  }

  private unavailableSelectedMembers(): UnavailableRecipient[] {
    return this.unavailableRecipients().unavailable;
  }

  protected unavailableRecipientReasons(): Record<string, string> {
    return this.unavailableRecipients().reasons;
  }

  private copiedMemberEntries(): EmailComposerRecipientEntry[] {
    const copied = [...(this.session.state.ccRecipients ?? []), ...(this.session.state.bccRecipients ?? [])]
      .filter(recipient => !!recipient.email?.trim() && !recipient.committeeRoleType);
    return copied.length > 0 ? this.recipientResolution.uniqueEntriesFrom(copied) : [];
  }

  private blockedSelectedMembers(entries: EmailComposerRecipientEntry[], committeeCcEmails: string[], committeeRoleEmails: string[]): UnavailableRecipient[] {
    const committeeEmails = new Set(committeeCcEmails);
    const roleEmails = new Set(committeeRoleEmails);
    const notCurrent = MEMBER_SEND_BLOCK_REASON_LABELS[MemberSendBlockReason.NOT_CURRENT_MEMBER];
    const blocked: UnavailableRecipient[] = entries
      .filter(entry => !!entry.member)
      .map(entry => ({entry, reason: this.memberSendBlockReason(entry.member as Member, !!entry.external && !entry.external.fromBulkAudience) ?? ""}))
      .filter(item => !!item.reason && !(this.committeeAddressSentAsTyped(item.entry, committeeEmails)
        && (item.reason !== notCurrent || roleEmails.has((item.entry.external?.email || "").toLowerCase()))))
      .map(item => ({member: item.entry.member as Member, email: item.entry.external?.email, reason: item.reason}));
    return blocked;
  }

  private committeeAddressSentAsTyped(entry: EmailComposerRecipientEntry, committeeEmails: Set<string>): boolean {
    const recipient = entry.external;
    const typed = !!recipient && !recipient.memberId
      && (!!recipient.exactAddress || this.session.state.brandingMode === BrandingMode.UNBRANDED);
    return !!recipient && committeeEmails.has((recipient.email || "").toLowerCase()) && (!!recipient.committeeRoleType || typed);
  }

  protected clearForcedMember(): void {
    this.recipients.forcedMemberId = null;
    this.syncQueryValues({[StoredValue.MEMBER]: null});
  }

  protected postSendActionWarningVisible(): boolean {
    return (this.recipientSources.bulkDeletionPending() || this.recipientSources.memberDisablePending()) && !this.postSendActionWarningDismissed;
  }

  protected dismissPostSendActionWarning(): void {
    this.postSendActionWarningDismissed = true;
  }

  protected siteMemberLabel(): string {
    return siteMemberLabel(this.session.systemConfig);
  }

  protected bulkDeletionMemberCount(): number {
    if (this.session.state.recipientMode === RecipientMode.ENTIRE_LIST && this.session.state.selectedListId !== null) {
      const list = this.recipientSources.availableLists().find(item => item.id === this.session.state.selectedListId);
      return list ? this.recipientSources.subscribedMemberCount(list) : 0;
    } else {
      return this.session.state.selectedMemberIds?.length ?? 0;
    }
  }

  protected showRecipientSourceRadios(): boolean {
    return !this.recipients.forcedMemberId && !this.session.state.notificationConfig;
  }

  protected async refreshTemplateContent(): Promise<void> {
    const config = this.session.state.notificationConfig;
    const templateName = config?.templateName;
    if (!templateName) {
      this.templateContentFetching = false;
      this.templateContentHtml = null;
      this.templateContentError = null;
      this.lastTemplateContentTemplateName = null;
      this.applyTemplateContentFragmentPresence();
    } else {
      if (this.lastTemplateContentTemplateName === templateName && this.templateContentHtml) {
        this.applyTemplateContentFragmentPresence();
      } else {
        this.templateContentFetching = true;
        this.templateContentHtml = null;
        this.templateContentError = null;
        try {
          const response = await this.mailService.localTemplateContent(templateName);
          if (this.session.state.notificationConfig === config) {
            this.templateContentHtml = response?.htmlContent ?? null;
            this.lastTemplateContentTemplateName = templateName;
            this.applyTemplateContentFragmentPresence();
          }
        } catch (error) {
          this.logger.error("localTemplateContent failed:", error);
          if (this.session.state.notificationConfig === config) {
            this.templateContentError = "Could not load template content.";
            this.templateContentHtml = null;
          }
        } finally {
          if (this.session.state.notificationConfig === config) {
            this.templateContentFetching = false;
          }
        }
      }
    }
  }

  protected templateBodyHasContent(config: NotificationConfig): boolean {
    return notificationBodyHasContent(config?.body);
  }

  private templateHasTopBottomPlaceholders(): boolean {
    if (!this.templateContentHtml) {
      return false;
    } else {
      return this.templateContentHtml.includes("BODY_CONTENT_TOP") || this.templateContentHtml.includes("BODY_CONTENT_BOTTOM");
    }
  }

  private applyTemplateContentFragmentPresence(): void {
    if (this.templateHasTopBottomPlaceholders() || notificationBodyHasContent(this.session.state.notificationConfig?.body)) {
      this.ensureTemplateContentFragment();
    } else {
      this.removeTemplateContentFragment();
    }
  }

  private ensureTemplateContentFragment(): void {
    const order = this.session.state.fragmentOrder ?? [];
    if (!(order.some(f => f.kind === ComposerFragmentKind.TEMPLATE_CONTENT))) {
      const introIdx = order.findIndex(f => f.kind === ComposerFragmentKind.INTRO);
      const insertAt = introIdx >= 0 ? introIdx + 1 : 0;
      const newFragment: ComposerFragment = {
        kind: ComposerFragmentKind.TEMPLATE_CONTENT,
        id: "template-content",
        dividerAfter: SectionDividerStyle.NONE
      };
      this.session.state.fragmentOrder = [...order.slice(0, insertAt), newFragment, ...order.slice(insertAt)];
    }
  }

  private removeTemplateContentFragment(): void {
    if (!(!this.session.state.fragmentOrder)) {
      this.session.state.fragmentOrder = this.session.state.fragmentOrder.filter(f => f.kind !== ComposerFragmentKind.TEMPLATE_CONTENT);
    }
  }

  protected onSignoffRolesChanged(): void {
    this.session.state.signoffRoles = this.validSignoffRolesFor(this.session.state.signoffRoles ?? []);
  }

  private validSignoffRolesFor(roles: string[]): string[] {
    const committeeRoles = this.recipientSources.committeeReferenceData?.committeeMembers() ?? [];
    return roles.filter(role => {
      const member = committeeRoles.find((candidate: any) => candidate.type === role);
      if (!member) {
        return false;
      } else {
        const fullNameText = (member.fullName ?? "").toLowerCase();
        const nameAndDescriptionText = (member.nameAndDescription ?? "").toLowerCase();
        const vacantByText = fullNameText.includes("vacant") || nameAndDescriptionText.includes("vacant");
        return !member.vacant && !vacantByText;
      }
    });
  }

  private configQueryValue(config: NotificationConfig | null): string | null {
    return config ? config.subject?.text || config.id || null : null;
  }

  private configMatchesSlug(config: NotificationConfig, slug: string): boolean {
    const text = this.configQueryValue(config);
    return config.id === slug || (!!text && (kebabValue(text) === slug || this.stringUtils.kebabCase(text) === slug));
  }

  private resolveConfigIdFromSlug(slug: string | null): string | null {
    let resolved: string | null = null;
    if (slug) {
      const configs = this.recipientSources.mailMessagingConfig?.notificationConfigs ?? [];
      const matched = configs.find(config => this.configMatchesSlug(config, slug));
      if (matched) {
        resolved = matched.id ?? null;
      } else if (/^[a-f0-9]{24}$/i.test(slug)) {
        resolved = slug;
      }
    }
    return resolved;
  }

  bannerImageSource(): string {
    if (!this.session.state.notificationConfig) {
      return "";
    } else {
      return this.mailMessagingService.bannerImageSource(this.session.state.notificationConfig, true);
    }
  }

  recipientCountSummary(includeChannel = true): string {
    const toHasExtraPeople = (this.session.state.externalRecipients ?? []).some(recipient => !recipient.listId);
    const campaignListId = this.recipientResolution.campaignListId();
    const campaignList = campaignListId === null
      ? null
      : this.recipientSources.availableLists().find(item => item.id === campaignListId);
    if (this.recipientResolution.sendingAsCampaign() && campaignList) {
      return includeChannel
        ? `${this.recipientSources.listNameAndCount(campaignList)} (campaign)`
        : this.recipientSources.listNameAndCount(campaignList);
    } else if (this.session.state.recipientMode === RecipientMode.ENTIRE_LIST && !this.recipientResolution.unbrandedListExpanded() && !toHasExtraPeople) {
      const list = this.recipientSources.availableLists().find(item => item.id === this.session.state.selectedListId);
      if (!list) {
        return "no list chosen";
      } else {
        return this.recipientSources.listNameAndCount(list);
      }
    } else {
      const people = composerRecipientCount(this.session.state.externalRecipients ?? []);
      const ccCount = composerRecipientCount(this.session.state.ccRecipients ?? []);
      const bccCount = composerRecipientCount(this.session.state.bccRecipients ?? []);
      const peopleSummary = this.stringUtils.pluraliseWithCount(people, "member");
      const extra: string[] = [];
      if (ccCount > 0)
        extra.push(`${ccCount} cc`);
      if (bccCount > 0)
        extra.push(`${bccCount} bcc`);
      if (extra.length === 0) {
        return peopleSummary;
      } else if (people === 0) {
        return extra.join(" + ");
      } else {
        return `${peopleSummary} + ${extra.join(" + ")}`;
      }
    }
  }

  protected campaignQueueNotice(): CampaignOverflowNotice | null {
    if (!this.recipientResolution.sendingAsCampaign()) {
      return null;
    } else {
      return campaignOverflowNotice(this.recipientResolution.totalRecipientCount(), this.recipientSources.mailMessagingConfig?.brevo?.account, this.campaignAutomaticReleaseEnabled());
    }
  }

  private campaignAutomaticReleaseEnabled(): boolean | null {
    return this.automaticCampaignReleaseTaskEnabled;
  }

  private async loadCampaignReleaseTaskState(): Promise<void> {
    try {
      const task = (await this.scheduledTaskService.tasks()).find(item => item.id === ScheduledTaskId.BREVO_CAMPAIGN_RELEASE);
      this.automaticCampaignReleaseTaskEnabled = task?.enabled ?? null;
    } catch (error) {
      this.logger.error("loadCampaignReleaseTaskState failed:", error);
      this.automaticCampaignReleaseTaskEnabled = null;
    }
  }

  estimatedSendTime(): string {
    const count = this.session.state.brandingMode === BrandingMode.UNBRANDED
      ? 1
      : this.recipientResolution.sendEntryCount();
    if (count === 0) {
      return "0s";
    } else {
      const seconds = Math.max(1, Math.ceil(count * 0.4));
      if (seconds < 60) {
        return `${seconds}s`;
      } else {
        const minutes = Math.ceil(seconds / 60);
        return `${minutes} min`;
      }
    }
  }

  protected attachmentsSummary(): string | null {
    const attachments = (this.session.state.attachments ?? []).filter(attachment => !!attachment?.url);
    if (attachments.length === 0) {
      return null;
    } else if (!this.recipientResolution.sendingAsCampaign()) {
      return attachments.map(attachment => attachment.name).join(", ");
    } else if (attachments.length === 1) {
      return campaignAttachmentSentName(attachments, this.session.state.subject);
    } else {
      return `${campaignAttachmentSentName(attachments, this.session.state.subject)}, a zip file of ${campaignAttachmentZipEntryNames(attachments).join(", ")}`;
    }
  }

  sendingChannelLabel(): string {
    if (this.recipientResolution.sendingAsCampaign()) {
      return "to the whole list";
    } else if (this.recipientAddressesArePrivate()) {
      return "to each member individually";
    } else if (this.recipientResolution.sendEntryCount() === 1) {
      return "one email using To, Cc and Bcc";
    } else if (this.contentIsPersonalised()) {
      return "to each member individually";
    } else if (this.session.state.brandingMode === BrandingMode.UNBRANDED) {
      return "one email using To, Cc and Bcc";
    } else {
      return "to each member individually";
    }
  }

  recipientsStepErrors(): string[] {
    const errors: string[] = [];
    if (this.session.state.brandingMode === BrandingMode.UNBRANDED && !this.recipientResolution.unbrandedListsAllowed()) {
      errors.push(UNBRANDED_RECIPIENT_LIST_ERROR);
    }
    if (this.session.state.recipientMode === RecipientMode.ENTIRE_LIST) {
      if (this.recipientSources.nonEmptyLists().length === 0) {
        errors.push("No mailing lists configured - set them up in Mail Settings before sending to a whole list");
      } else if (this.session.state.selectedListId == null
        || !this.recipientSources.nonEmptyLists().some(list => list.id === this.session.state.selectedListId)) {
        errors.push("Choose which mailing list to send to");
      }
    } else {
      if ((this.session.state.externalRecipients ?? []).length === 0) {
        errors.push("Add at least one To recipient");
      }
      const blockedMembers = this.unavailableSelectedMembers();
      const reasons = Array.from(new Set(blockedMembers.map(entry => entry.reason)));
      errors.push(...reasons.map(reason => {
        const names = blockedMembers.filter(entry => entry.reason === reason).map(entry => this.memberFullName(entry.member));
        return names.length === 1
          ? `${names[0]} ${reason} and cannot be emailed — remove this member from the recipients to continue`
          : `${names.join(", ")} ${this.pluralReason(reason)} and cannot be emailed — remove these members from the recipients to continue`;
      }));
    }
    return errors;
  }

  private pluralReason(reason: string): string {
    return reason.replace(/^has /, "have ").replace(/^is /, "are ");
  }

  recipientsStepValid(): boolean {
    return this.recipientsStepErrors().length === 0;
  }

  protected recipientsAllowCompose(): boolean {
    return this.recipientsStepValid()
      || (this.session.state.brandingMode === BrandingMode.UNBRANDED && this.unavailableSelectedMembers().length === 0);
  }

  recipientsStepValidationMessage(): string {
    return this.recipientsStepErrors().join("; ");
  }

  private committeeRolesReady(): boolean {
    return !!this.recipientSources.committeeReferenceData;
  }

  protected unbrandedSenderCheckReady(): boolean {
    return !!this.recipientSources.committeeReferenceData && !!this.recipientSources.mailMessagingConfig;
  }

  templateStepErrors(): ValidationError[] {
    const errors: ValidationError[] = [];
    if (this.session.state.brandingMode === BrandingMode.UNBRANDED) {
      if (this.unbrandedSenderCheckReady() && !this.sender.unbrandedSenderInfo().email) {
        errors.push("You are not linked to a committee role with a valid email on this site. Emails are sent from a committee role address, so a site administrator needs to map your member record to a committee role before you can send.");
      }
    } else if (!this.session.state.notificationConfig) {
      errors.push("Choose an email type");
    } else if (!this.committeeRolesReady()) {
      return errors;
    } else {
      if (!this.session.state.notificationConfig.templateName)
        errors.push(this.errorWithMailSettingsLink("This email type has no template configured - choose another or set one up in ", "Mail Settings"));
      if (this.sender.brandedSenderIdentities().length === 0) {
        errors.push("You need a committee role address before you can send.");
      }
      if (!this.senderExists)
        errors.push(this.errorWithMailSettingsLink("The sender address is not registered in Brevo - configure it in ", "Mail Settings"));
      if (!this.session.state.notificationConfig.senderRole)
        errors.push("Sender is missing from the email type configuration");
      const committeeRoles = this.recipientSources.committeeReferenceData?.committeeMembers() ?? [];
      const roleExists = (role: string | undefined) => !!role && committeeRoles.some((member: any) => member.type === role);
      const roleHasEmail = (role: string | undefined) => !!role && committeeRoles.some((member: any) => member.type === role && !!member.email);
      const roleDescription = (role: string | undefined) => {
        const match = committeeRoles.find((member: any) => member.type === role);
        return match?.description || role || "";
      };
      const senderLabel = roleDescription(this.session.state.notificationConfig.senderRole);
      const replyToLabel = roleDescription(this.session.state.notificationConfig.replyToRole);
      if (this.session.state.notificationConfig.senderRole && !roleExists(this.session.state.notificationConfig.senderRole)) {
        errors.push(this.errorWithMailSettingsLink(`Sender role "${senderLabel}" is not a committee member - pick a different role below, or assign someone to it in `, "Mail Settings"));
      } else if (this.session.state.notificationConfig.senderRole && !roleHasEmail(this.session.state.notificationConfig.senderRole)) {
        errors.push(this.errorWithMailSettingsLink(`Sender role "${senderLabel}" has no email address - pick a different role below, or set an email for it in `, "Mail Settings"));
      }
      if (this.session.state.notificationConfig.replyToRole && !roleExists(this.session.state.notificationConfig.replyToRole)) {
        errors.push(this.errorWithMailSettingsLink(`Reply-to role "${replyToLabel}" is not a committee member - pick a different role below, or assign someone to it in `, "Mail Settings"));
      } else if (this.session.state.notificationConfig.replyToRole && !roleHasEmail(this.session.state.notificationConfig.replyToRole)) {
        errors.push(this.errorWithMailSettingsLink(`Reply-to role "${replyToLabel}" has no email address - pick a different role below, or set an email for it in `, "Mail Settings"));
      }
    }
    return errors;
  }

  private errorWithMailSettingsLink(before: string, linkText: string): ValidationErrorWithLink {
    return {
      before,
      linkText,
      linkRouterLink: "/" + AdminPath.MAIL_SETTINGS,
      linkQueryParams: this.mailSettingsQueryParams(),
      linkTarget: "_blank"
    };
  }

  private mailSettingsQueryParams(): Params {
    const config = this.session.state.notificationConfig;
    const text = config ? config.subject?.text || config.id : null;
    return encodedQueryParams({
      [StoredValue.TAB]: "email-configurations",
      [StoredValue.CONFIGURATION]: text || null
    }, LINKED_PAGE_QUERY_SPECS);
  }

  protected isPlainError(error: ValidationError): error is string {
    return isString(error);
  }

  protected templateStepErrorPlainText(error: ValidationError): string {
    return isString(error) ? error : `${error.before}${error.linkText}${error.after ?? ""}`;
  }

  unmatchedSignOffRoles(): string[] {
    if (!this.session.state.notificationConfig) {
      return [];
    } else {
      const committeeRoles = this.recipientSources.committeeReferenceData?.committeeMembers() ?? [];
      const roleExists = (role: string) => committeeRoles.some((member: any) => member.type === role);
      return (this.session.state.notificationConfig.signOffRoles ?? []).filter(role => !roleExists(role));
    }
  }

  matchedSignOffRoles(): string[] {
    if (!this.session.state.notificationConfig) {
      return [];
    } else {
      const committeeRoles = this.recipientSources.committeeReferenceData?.committeeMembers() ?? [];
      const roleExists = (role: string) => committeeRoles.some((member: any) => member.type === role);
      return (this.session.state.notificationConfig.signOffRoles ?? []).filter(role => roleExists(role));
    }
  }

  templateStepValid(): boolean {
    const errorsEmpty = this.templateStepErrors().length === 0;
    let valid = errorsEmpty;
    if (this.session.state.brandingMode === BrandingMode.UNBRANDED) {
      if (this.sender.unbrandedSenderInfo().email) {
        valid = errorsEmpty;
      } else if (!this.unbrandedSenderCheckReady()) {
        valid = false;
      } else {
        valid = errorsEmpty;
      }
    } else if (this.session.state.brandingMode === BrandingMode.BRANDED && this.session.state.notificationConfig && !this.committeeRolesReady()) {
      valid = false;
    }
    return valid;
  }

  templateStepValidationMessage(): string {
    let message = this.templateStepErrors().join("; ");
    if (this.session.state.brandingMode === BrandingMode.UNBRANDED && !this.sender.unbrandedSenderInfo().email && !this.unbrandedSenderCheckReady()) {
      message = "Loading committee roles…";
    } else if (this.session.state.brandingMode === BrandingMode.BRANDED && this.session.state.notificationConfig && !this.committeeRolesReady()) {
      message = "Loading committee roles…";
    }
    return message;
  }

  composeStepErrors(): string[] {
    const errors: string[] = [];
    if (!this.session.state.subject?.trim()) {
      errors.push(COMPOSER_SUBJECT_REQUIRED_MESSAGE);
    } else if (this.subjectStartsWithCopyOf()) {
      errors.push("Change the copied subject before continuing");
    } else if (this.subjectUnchangedFromDefault()) {
      errors.push("Change the automatic subject before continuing");
    }
    return errors;
  }

  eventsStepErrors(): string[] {
    const errors: string[] = [];
    if (this.session.state.eventInclusion === EventInclusionMode.AUTO_INCLUDE && this.events.selectedGroupEventCount() === 0
      && !this.session.state.programme?.markdown?.trim()) {
      errors.push("Either select at least one event or choose 'No events'");
    }
    return errors;
  }

  protected composeStepOmitted(): boolean {
    return !!this.session.state.notificationConfig?.omitComposeStep;
  }

  protected eventsStepOmitted(): boolean {
    return this.session.eventsStepOmitted();
  }

  eventsStepValid(): boolean {
    return this.eventsStepOmitted() || this.eventsStepErrors().length === 0;
  }

  composeStepValid(): boolean {
    return this.composeStepOmitted() || this.composeStepErrors().length === 0;
  }

  composeStepValidationMessage(): string {
    return this.composeStepErrors().join("; ");
  }

  composeStepNextDisabledMessage(): string {
    const parts: string[] = [];
    if (!this.composeStepValid())
      parts.push(this.composeStepValidationMessage());
    if (!this.recipientsStepValid())
      parts.push(this.recipientsStepValidationMessage());
    if (!this.templateStepValid())
      parts.push(this.templateStepValidationMessage());
    return parts.filter(p => p).join("; ");
  }

  protected canGoToFollowingStep(): boolean {
    const visible = this.visibleStepperSteps();
    const idx = visible.findIndex(step => step.key === this.stepperActiveTab);
    const following = idx >= 0 ? visible[idx + 1] : null;
    return !!following && this.canAccessStep(following.key);
  }

  recycledTrackingUrlsInState(): string[] {
    const sources = [this.session.state.introMarkdown, this.session.state.signoffTextMarkdown];
    (this.session.state.articleBlocks ?? []).forEach(block => {
      sources.push(block.markdown);
      sources.push(block.buttonUrl);
    });
    const found = new Set<string>();
    sources.forEach(source => findRecycledTrackingUrls(source).forEach(url => found.add(url)));
    return Array.from(found);
  }

  private autoResolveTrackingInProgress = false;

  protected async autoResolveTrackingUrls(): Promise<void> {
    if (!(this.autoResolveTrackingInProgress)) {
      const trackingUrls = this.recycledTrackingUrlsInState();
      if (trackingUrls.length === 0) {
      } else {
        this.autoResolveTrackingInProgress = true;
        try {
          const results = await Promise.all(trackingUrls.map(async (url) => {
            try {
              return await this.sendService.resolveTrackingUrl(url);
            } catch (error: any) {
              return {originalUrl: url, resolvedUrl: null, error: error?.message ?? String(error)} as const;
            }
          }));
          const replacements = new Map<string, string>();
          const failedUrls: string[] = [];
          for (const result of results) {
            if (result.resolvedUrl) {
              replacements.set(result.originalUrl, result.resolvedUrl);
            } else {
              failedUrls.push(result.originalUrl);
              this.logger.warn("auto-resolve tracking url failed - stripping link", result.originalUrl, result.error);
            }
          }
          this.session.state.introMarkdown = this.rewriteTrackingUrls(this.session.state.introMarkdown, replacements, failedUrls);
          this.session.state.signoffTextMarkdown = this.rewriteTrackingUrls(this.session.state.signoffTextMarkdown, replacements, failedUrls);
          (this.session.state.articleBlocks ?? []).forEach(block => {
            block.markdown = this.rewriteTrackingUrls(block.markdown, replacements, failedUrls);
            block.buttonUrl = this.rewriteTrackingUrls(block.buttonUrl, replacements, failedUrls);
          });
        } finally {
          this.autoResolveTrackingInProgress = false;
        }
      }
    }
  }

  private rewriteTrackingUrls(content: string | null | undefined, replacements: Map<string, string>, failedUrls: string[]): string {
    if (!content) {
      return content ?? "";
    } else {
      let next = content;
      for (const [from, to] of replacements) {
        next = next.split(from).join(to);
      }
      for (const url of failedUrls) {
        next = this.stripTrackingLink(next, url);
      }
      return next;
    }
  }

  private stripTrackingLink(content: string, url: string): string {
    if (!content || !url) {
      return content;
    } else {
      const escaped = url.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const markdownLink = new RegExp(`\\[([^\\]]+)\\]\\(${escaped}\\)`, "g");
      let next = content.replace(markdownLink, "$1");
      const htmlLink = new RegExp(`<a\\b[^>]*href=["']${escaped}["'][^>]*>([\\s\\S]*?)<\\/a>`, "gi");
      next = next.replace(htmlLink, "$1");
      next = next.split(url).join("");
      return next;
    }
  }

  canAccessStep(stepKey: EmailComposerStepKey): boolean {
    if (stepKey === EmailComposerStepKey.EVENTS && this.eventsStepOmitted()) {
      return false;
    } else {
      if (stepKey === EmailComposerStepKey.COMPOSE && this.composeStepOmitted()) {
        return false;
      } else {
        if (stepKey === EmailComposerStepKey.TEMPLATE) {
          return true;
        } else {
          if (stepKey === EmailComposerStepKey.RECIPIENTS) {
            return this.templateStepValid();
          } else {
            if (stepKey === EmailComposerStepKey.COMPOSE) {
              return this.templateStepValid() && this.recipientsAllowCompose();
            } else {
              if (stepKey === EmailComposerStepKey.EVENTS) {
                return this.templateStepValid() && this.recipientsStepValid() && this.composeStepValid();
              } else {
                if (stepKey === EmailComposerStepKey.REVIEW) {
                  return this.templateStepValid() && this.recipientsStepValid() && this.composeStepValid();
                } else {
                  if (stepKey === EmailComposerStepKey.SEND) {
                    return this.templateStepValid() && this.recipientsStepValid() && this.composeStepValid();
                  } else {
                    return false;
                  }
                }
              }
            }
          }
        }
      }
    }
  }

  protected currentStepTitle(): string {
    return this.visibleStepperSteps().find(step => step.key === this.stepperActiveTab)?.label
      ?? EMAIL_COMPOSER_STEPS.find(step => step.key === this.stepperActiveTab)?.label
      ?? "";
  }

  protected visibleStepperSteps(): typeof EMAIL_COMPOSER_STEPS {
    return EMAIL_COMPOSER_STEPS.filter(step => {
      if (step.key === EmailComposerStepKey.EVENTS && this.eventsStepOmitted()) {
        return false;
      } else {
        if (step.key === EmailComposerStepKey.COMPOSE && this.composeStepOmitted()) {
          return false;
        } else {
          return true;
        }
      }
    }).map(step => step.key === EmailComposerStepKey.TEMPLATE && this.session.state.brandingMode === BrandingMode.UNBRANDED
      ? {...step, label: "Sender"}
      : step);
  }

  protected isStepVisible(key: EmailComposerStepKey): boolean {
    return this.visibleStepperSteps().some(step => step.key === key);
  }

  protected goToStepKey(key: EmailComposerStepKey, focusComposeBody = true): void {
    if (!(this.sendInProgress)) {
      if (this.canAccessStep(key)) {
        this.setActiveStepperTab(key);
        if (key === EmailComposerStepKey.COMPOSE || key === EmailComposerStepKey.REVIEW) {
          this.autoResolveTrackingUrls().catch(error => this.logger.warn("auto-resolve tracking urls failed", error));
        }
        if (key === EmailComposerStepKey.COMPOSE && focusComposeBody) {
          this.focusComposeEditor();
        }
        if (key === EmailComposerStepKey.REVIEW) {
          this.flushComposerEditors();
          this.refreshPreview().catch(error => this.logger.error("preview refresh failed", error));
        }
      }
    }
  }

  private focusComposeEditor(): void {
    const introFragment = (this.session.state.fragmentOrder ?? []).find(fragment => fragment.kind === ComposerFragmentKind.INTRO);
    if (!(!introFragment)) {
      this.fragmentEditor.expandedFragmentIds.add(introFragment.id);
      if (this.introEditorRef) {
        queueMicrotask(() => this.introEditorRef?.focusAtStart());
      } else {
        this.pendingIntroFocus = true;
      }
    }
  }

  protected emptyWorkflowNextConfig(): NotificationConfig | null {
    const config = this.session.state.notificationConfig;
    const next = this.configById(config?.nextNotificationConfigId);
    const state = this.session.state;
    return this.stepperActiveTab === EmailComposerStepKey.RECIPIENTS
      && state.brandingMode === BrandingMode.BRANDED
      && state.recipientMode === RecipientMode.SELECTED_MEMBERS
      && !!config?.defaultMemberSelection && state.preFilterKey === config.defaultMemberSelection
      && state.selectedMemberIds.length === 0
      && [state.externalRecipients, state.ccRecipients, state.bccRecipients].every(recipients => !recipients?.length)
      && next?.id !== config.id ? next : null;
  }

  protected goNext(): void {
    const nextConfig = this.emptyWorkflowNextConfig();
    if (nextConfig) {
      void this.continueToNextConfig(nextConfig);
    } else {
      const visible = this.visibleStepperSteps();
      const idx = visible.findIndex(step => step.key === this.stepperActiveTab);
      if (!(idx === -1 || idx >= visible.length - 1)) {
        this.goToStepKey(visible[idx + 1].key);
      }
    }
  }

  protected goPrev(): void {
    const visible = this.visibleStepperSteps();
    const idx = visible.findIndex(step => step.key === this.stepperActiveTab);
    if (!(idx <= 0)) {
      this.goToStepKey(visible[idx - 1].key);
    }
  }

  onStepperValueChange(value: unknown): void {
    const key = value as EmailComposerStepKey;
    if (key && this.canAccessStep(key)) {
      const scrollY = window.scrollY;
      this.setActiveStepperTab(key);
      this.changeDetector.detectChanges();
      if (key === EmailComposerStepKey.COMPOSE) {
        this.focusComposeEditor();
      }
      if (key === EmailComposerStepKey.REVIEW) {
        this.refreshPreview().catch(error => this.logger.error("preview refresh failed", error));
      }
      requestAnimationFrame(() => {
        window.scrollTo(0, scrollY);
      });
    } else if (key) {
      this.stepperRef?.value.set(this.stepperActiveTab as unknown as number);
    }
  }

  private syncQueryValues(queryValues: QueryParamValues): Promise<boolean> {
    return this.session.syncStateToUrl(queryValues, EMAIL_COMPOSER_QUERY_SPECS);
  }

  private setActiveStepperTab(key: EmailComposerStepKey, queryValues: QueryParamValues = {}): void {
    this.releaseComposerChangeDetection("step");
    this.stepperActiveTab = key;
    this.session.activeStep = key;
    if (key === EmailComposerStepKey.REVIEW || key === EmailComposerStepKey.SEND) {
      void this.prepareDefaultEventCards();
    } else {
      this.captureDefaultEventCards = false;
    }
    void this.syncQueryValues({...queryValues, [StoredValue.TAB]: key});
  }

  stepHint(key: EmailComposerStepKey): string {
    const fallback = EMAIL_COMPOSER_STEPS.find(step => step.key === key)?.hint ?? "";
    switch (key) {
      case EmailComposerStepKey.RECIPIENTS: {
        const to = this.session.state.externalRecipients ?? [];
        const listOnTo = this.session.state.brandingMode !== BrandingMode.UNBRANDED
          && this.session.state.recipientMode === RecipientMode.ENTIRE_LIST
          && to.some(recipient => recipient.listId === this.session.state.selectedListId);
        if (listOnTo) {
          const list = this.recipientSources.availableLists().find(item => item.id === this.session.state.selectedListId);
          return list ? this.recipientSources.listNameAndCount(list) : fallback;
        } else {
          const total = composerRecipientCount(to)
            + composerRecipientCount(this.session.state.ccRecipients ?? [])
            + composerRecipientCount(this.session.state.bccRecipients ?? []);
          return total > 0 ? this.recipientCountSummary() : fallback;
        }
      }
      case EmailComposerStepKey.TEMPLATE: {
        const branding = this.session.state.brandingMode === BrandingMode.UNBRANDED ? "Unbranded" : "Branded";
        const template = this.session.state.brandingMode === BrandingMode.UNBRANDED
          ? null
          : this.session.state.notificationConfig?.subject?.text;
        return template ? `${branding} · ${template}` : branding;
      }
      case EmailComposerStepKey.COMPOSE: {
        const subject = this.session.state.subject?.trim();
        if (!subject) {
          return fallback;
        } else {
          return subject.length > 50 ? `${subject.slice(0, 50)}…` : subject;
        }
      }
      default:
        return fallback;
    }
  }

  exitComposer(): void {
    if (this.sendComplete() || this.confirmLeaveComposer("Exit composer")) {
      this.leaveComposer();
    }
  }

  private confirmLeaveComposer(action: string, consequence = "discard and leave"): boolean {
    if (this.warnUnsaved && this.shouldWarnAboutUnsavedChanges() && !this.cancelArmed) {
      this.cancelArmed = true;
      this.session.notify.warning({
        title: "Discard email content?",
        message: `You have unsent email content. Click ${action} again to ${consequence}.`
      });
      return false;
    } else {
      return true;
    }
  }

  protected startNewEmail(): void {
    if (this.warnUnsaved && this.shouldWarnAboutUnsavedChanges() && !this.newArmed) {
      this.newArmed = true;
      this.session.notify.warning({
        title: "Discard email content?",
        message: "You have unsent email content. Click New again to discard this email and start a new one."
      });
    } else {
      this.newComposition();
    }
  }

  private leaveComposer(): void {
    const currentPath = this.pathOf(this.router.url);
    const previous = [...this.routerHistory.pageHistory].reverse().find(url => this.pathOf(url) !== currentPath && !this.isComposerPath(url));
    if (previous) {
      void this.router.navigateByUrl(previous);
    } else if (emailComposerQueryValue(this.route.snapshot.queryParamMap, StoredValue.THREAD)) {
      this.navigateToInbox();
    } else {
      void this.router.navigateByUrl("/" + (last(this.pageService.relativePages())?.href || ""));
    }
  }

  private pathOf(url: string): string {
    return url.split(/[?#]/)[0].replace(/\/$/, "");
  }

  private isComposerPath(url: string): boolean {
    const path = this.pathOf(url);
    return path === "/" + AdminPath.EMAIL_COMPOSER || path === "/" + AdminPath.SEND_NOTIFICATION || path.endsWith("/" + PathSegment.EMAIL_COMPOSER);
  }

  private navigateToInbox(): void {
    const maximised = emailComposerQueryValue(this.route.snapshot.queryParamMap, StoredValue.MAXIMISE) === "true";
    const thread = emailComposerQueryValue(this.route.snapshot.queryParamMap, StoredValue.THREAD);
    this.router.navigate(["/" + AdminPath.INBOX], {
      queryParams: encodedQueryParams({
        [StoredValue.THREAD]: thread,
        [StoredValue.MAXIMISE]: maximised ? true : null
      }, EMAIL_COMPOSER_QUERY_SPECS),
      replaceUrl: true
    });
  }

  protected cancelArmed: boolean = false;
  protected newArmed: boolean = false;
  protected sendConfirm = new Confirm();

  private hasUnsavedChanges(): boolean {
    return !!this.session.state.subject?.trim()
      || !!this.session.state.programme?.markdown?.trim()
      || !!this.session.state.programme?.documentMarkdown?.trim()
      || !!this.session.state.programme?.layout
      || !!this.session.state.introMarkdown?.trim()
      || !!this.session.state.signoffTextMarkdown?.trim()
      || (this.session.state.articleBlocks ?? []).length > 0
      || (this.session.state.selectedMemberIds ?? []).length > 0
      || (this.session.state.externalRecipients ?? []).length > 0
      || (this.session.state.ccRecipients ?? []).length > 0
      || (this.session.state.bccRecipients ?? []).length > 0
      || !!this.session.state.selectedListId;
  }

  private shouldWarnAboutUnsavedChanges(): boolean {
    return !this.sendSuccessfullyCompleted() && this.userHasEditedComposer && this.hasUnsavedChanges();
  }

  private sendSuccessfullyCompleted(): boolean {
    return this.campaignSendComplete || this.batchProgress?.status === BatchSendStatus.COMPLETED;
  }

  protected hasContentToDraft(): boolean {
    return this.hasUnsavedChanges();
  }

  protected async refreshDrafts(): Promise<void> {
    try {
      const all = await this.compositionsService.listSummaries();
      this.drafts = all.filter(c => c.status === EmailCompositionStatus.Draft);
      this.sentEmails = all.filter(c => c.status === EmailCompositionStatus.Sent);
      void this.recipientSources.ensureMembers(all.map(composition => composition.ownerMemberId).filter((id): id is string => !!id));
    } catch (error) {
      this.logger.error("refreshDrafts failed:", error);
      this.drafts = [];
      this.sentEmails = [];
    }
  }

  protected async openSavedComposition(id: string): Promise<void> {
    if (this.draftsPanelOpen) {
      await this.loadDraft(id);
    } else {
      await this.useAsTemplate(id);
    }
  }

  protected toggleDraftsPanel(): void {
    this.draftsPanelOpen = !this.draftsPanelOpen;
    if (this.draftsPanelOpen) {
      this.sentEmailsPanelOpen = false;
      this.refreshDrafts().catch(error => this.logger.error("refreshDrafts failed:", error));
    }
  }

  protected toggleSentEmailsPanel(): void {
    this.sentEmailsPanelOpen = !this.sentEmailsPanelOpen;
    if (this.sentEmailsPanelOpen) {
      this.draftsPanelOpen = false;
      this.refreshDrafts().catch(error => this.logger.error("refreshDrafts failed:", error));
    }
  }

  protected compositionOwnerName(composition: EmailCompositionSummary): string | null {
    const owner = this.recipientSources.memberById(composition.ownerMemberId);
    if (!owner) {
      return null;
    } else {
      const name = `${owner.firstName ?? ""} ${owner.lastName ?? ""}`.trim();
      return name || null;
    }
  }

  protected async useAsTemplate(id: string): Promise<void> {
    try {
      const sent = await this.compositionsService.load(id);
      if (!(!sent)) {
        const restored: any = JSON.parse(JSON.stringify(sent.state));
        const selectedGroupEventIds = this.applyRestoredStateDefaults(restored);
        this.session.state = restored as EmailComposerState;
        this.session.state.inboxReplyContext = null;
        this.session.inboxReplyContext = null;
        if (this.session.state.subject)
          this.session.state.subject = `Copy of ${this.session.state.subject}`;
        this.session.currentDraftId = null;
        this.lastSavedAt = null;
        this.currentComposition = null;
        this.composeShared = false;
        this.sentEmailsPanelOpen = false;
        this.routeCompositionKey = `copy-of:${id}`;
        this.userPickedEmailType = !!this.session.state.notificationConfig?.id;
        this.syncQueryValues({[StoredValue.DRAFT_ID]: null, [StoredValue.COPY_OF]: id});
        await this.rehydrateAfterLoad(selectedGroupEventIds);
        this.session.notify.success({title: "Loaded as template", message: "Edit and save as a new draft"});
      }
    } catch (error) {
      this.logger.error("useAsTemplate failed:", error);
      this.session.notify.error({title: "Use as template failed", message: this.session.errorMessage(error)});
    }
  }

  protected toggleComposerSettings(event: MouseEvent): void {
    event.stopPropagation();
    this.setComposerSettingsOpen(!this.composerSettingsOpen);
  }

  private setComposerSettingsOpen(open: boolean): void {
    this.composerSettingsOpen = open;
    this.syncQueryValues({[StoredValue.CONFIGURE]: open ? true : null});
  }

  protected saveMenuItems(): ButtonDropdownItem[] {
    return [
      {id: ComposerSaveAction.PRIVATE, label: "Save privately", icon: this.faLock},
      {id: ComposerSaveAction.SHARE, label: "Save and share with committee", icon: this.faUsers}
    ];
  }

  protected showMenuItems(): ButtonDropdownItem[] {
    return [
      {id: ComposerShowAction.DRAFTS, label: `${this.draftsPanelOpen ? "Hide drafts" : "Drafts"} (${this.drafts.length})`, icon: this.faFolderOpen},
      {id: ComposerShowAction.SENT, label: `${this.sentEmailsPanelOpen ? "Hide sent" : "Sent"} (${this.sentEmails.length})`, icon: this.faPaperPlane}
    ];
  }

  protected onSaveMenu(action: string): void {
    if (action === ComposerSaveAction.SHARE) {
      void this.saveDraft(true);
    } else {
      void this.saveDraft(false);
    }
  }

  protected onShowMenu(action: string): void {
    if (action === ComposerShowAction.DRAFTS) {
      this.toggleDraftsPanel();
    } else if (action === ComposerShowAction.SENT) {
      this.toggleSentEmailsPanel();
    }
  }

  protected addSectionItems(): ButtonDropdownItem[] {
    const branded = this.state.brandingMode !== BrandingMode.UNBRANDED;
    return [
      {id: ComposerAddSectionAction.INTRO, label: this.state.brandingMode === BrandingMode.UNBRANDED ? "Message" : "Intro", icon: this.faPlus, disabled: this.fragmentEditor.hasFragmentKindAtTopLevel(this.state, ComposerFragmentKind.INTRO)},
      {id: ComposerAddSectionAction.ARTICLE, label: "Article block", icon: this.faPlus, hidden: !branded},
      {id: ComposerAddSectionAction.EVENTS, label: "Events", icon: this.faPlus, hidden: !branded, disabled: this.fragmentEditor.hasFragmentKindAtTopLevel(this.state, ComposerFragmentKind.EVENTS)},
      {id: ComposerAddSectionAction.SIGNOFF, label: "Signoff", icon: this.faPlus, hidden: !branded, disabled: this.fragmentEditor.hasFragmentKindAtTopLevel(this.state, ComposerFragmentKind.SIGNOFF)},
      {id: ComposerAddSectionAction.COMMITTEE_FILE, label: "Committee file", icon: this.faFile},
      {id: ComposerAddSectionAction.DIVIDER, label: "Divider", icon: this.faPlus},
      {id: "section-columns", type: ButtonDropdownItemType.DIVIDER, hidden: !branded},
      {id: ComposerAddSectionAction.TWO_COLUMN, label: "2-column row", icon: this.faTableColumns, hidden: !branded},
      {id: ComposerAddSectionAction.THREE_COLUMN, label: "3-column row", icon: this.faTableColumns, hidden: !branded}
    ];
  }

  protected onAddSection(action: string): void {
    if (action === ComposerAddSectionAction.INTRO) {
      this.fragmentEditor.addIntroFragment(this.state);
    } else if (action === ComposerAddSectionAction.ARTICLE) {
      this.fragmentEditor.addArticleFragment(this.state, []);
    } else if (action === ComposerAddSectionAction.EVENTS) {
      this.events.addEventsFragment();
    } else if (action === ComposerAddSectionAction.SIGNOFF) {
      this.fragmentEditor.addSignoffFragment(this.state);
    } else if (action === ComposerAddSectionAction.COMMITTEE_FILE) {
      this.documents.onAddCommitteeFileFragmentClicked();
    } else if (action === ComposerAddSectionAction.DIVIDER) {
      this.fragmentEditor.addDividerFragment(this.state, []);
    } else if (action === ComposerAddSectionAction.TWO_COLUMN) {
      this.fragmentEditor.addMultiColumnFragment(this.state, 2);
    } else if (action === ComposerAddSectionAction.THREE_COLUMN) {
      this.fragmentEditor.addMultiColumnFragment(this.state, 3);
    }
  }

  protected defaultNewEmailTypeHint(): string {
    const candidates = this.composeEmailTypeCandidates();
    const namedDefault = candidates.find(config => config.defaultListing)?.subject?.text?.trim();
    const firstTitle = candidates[0]?.subject?.text?.trim();
    if (namedDefault) {
      return namedDefault;
    } else if (firstTitle) {
      return `the first email type (${firstTitle})`;
    } else {
      return "the first email type";
    }
  }

  private composeEmailTypeCandidates(): NotificationConfig[] {
    const listing = this.session.state.notificationConfigListing;
    if (listing) {
      return this.mailMessagingService.notificationConfigs(listing);
    } else if (this.recipientSources.mailMessagingConfig) {
      return this.mailMessagingService.notificationConfigs({
        mailMessagingConfig: this.recipientSources.mailMessagingConfig,
        includeWorkflowRelatedConfigs: false
      });
    } else {
      return [];
    }
  }

  protected restoreComposerMessages(): void {
    this.messagePreferences.restore();
    this.unbrandedListSendWarningDismissed = false;
    this.unbrandedSenderAlertDismissed = false;
    this.recipientAddressesPrivateAlertDismissed = false;
    this.postSendActionWarningDismissed = false;
  }

  private loadComposerPrefs(): void {
    this.messagePreferences.blocking = () => !this.templateStepValid() || !this.recipientsStepValid() || !this.composeStepValid();
    this.rememberBranding = this.uiActions.initialBooleanValueFor(StoredValue.COMPOSER_REMEMBER_BRANDING, false);
    this.confirmSend = this.uiActions.initialBooleanValueFor(StoredValue.COMPOSER_CONFIRM_SEND, true);
    this.warnUnsaved = this.uiActions.initialBooleanValueFor(StoredValue.COMPOSER_WARN_UNSAVED, true);
  }

  protected setRememberBranding(value: boolean): void {
    this.rememberBranding = value;
    this.uiActions.saveValueFor(StoredValue.COMPOSER_REMEMBER_BRANDING, value);
  }

  protected setConfirmSend(value: boolean): void {
    this.confirmSend = value;
    this.uiActions.saveValueFor(StoredValue.COMPOSER_CONFIRM_SEND, value);
    if (!value) {
      this.sendConfirm.clear();
    }
  }

  protected setWarnUnsaved(value: boolean): void {
    this.warnUnsaved = value;
    this.uiActions.saveValueFor(StoredValue.COMPOSER_WARN_UNSAVED, value);
  }

  confirmNavigationAway(): boolean {
    if (this.sendInProgress || this.sendComplete()) {
      return true;
    } else {
      return this.confirmLeaveComposer("navigate away");
    }
  }

  protected async saveDraft(shareWithCommittee?: boolean): Promise<boolean> {
    this.flushComposerEditors();
    if (isBoolean(shareWithCommittee)) {
      this.composeShared = shareWithCommittee;
    }
    if (!this.hasUnsavedChanges() && !isBoolean(shareWithCommittee)) {
      return true;
    } else {
      try {
        this.recipients.syncSelectedMembersToHeaders();
        const draft = await this.compositionsService.save(this.session.state, this.session.currentDraftId, this.composeShared);
        this.session.currentDraftId = draft.id;
        this.lastSavedAt = draft.savedAt;
        this.currentComposition = draft;
        this.userHasEditedComposer = false;
        this.routeCompositionKey = `draft:${draft.id}`;
        this.syncQueryValues({[StoredValue.DRAFT_ID]: draft.id, [StoredValue.COPY_OF]: null});
        await this.refreshDrafts();
        this.session.notify.success({
          title: this.composeShared ? "Draft saved and shared" : "Draft saved",
          message: this.draftStatusDetail(draft.title, true)
        });
        return true;
      } catch (error) {
        this.logger.error("saveDraft failed:", error);
        this.session.notify.error({title: "Save draft failed", message: this.session.errorMessage(error)});
        return false;
      }
    }
  }

  private markBatchJobLost(): void {
    this.batchJobLost = true;
    if (this.batchProgress) {
      this.batchProgress = {
        ...this.batchProgress,
        status: BatchSendStatus.FAILED,
        errorMessage: BATCH_SEND_JOB_LOST_MESSAGE
      };
    }
  }

  protected async saveDraftAndRestartComposerSession(): Promise<void> {
    const saved = await this.saveDraft();
    if (saved) {
      this.restartComposerSession();
    }
  }

  protected restartComposerSession(): void {
    const queryParams = {
      ...encodedQueryParams({[StoredValue.DRAFT_ID]: this.session.currentDraftId || null}, EMAIL_COMPOSER_QUERY_SPECS),
      ...pickBy(this.route.snapshot.queryParams, value => !!value)
    };
    const url = this.router.serializeUrl(this.router.createUrlTree(["/" + AdminPath.SEND_NOTIFICATION], {queryParams}));
    globalThis.location.assign(url);
  }

  private draftStatusDetail(title: string, saved: boolean): string {
    const unbranded = this.session.state.brandingMode === BrandingMode.UNBRANDED;
    if (saved && this.composeShared) {
      if (unbranded) {
        return "Visible to the committee.";
      } else {
        return `${title} is visible to the committee.`;
      }
    } else if (unbranded) {
      return "";
    } else {
      return title;
    }
  }

  protected async revertToSavedDraft(): Promise<void> {
    if (!(!this.session.currentDraftId)) {
      await this.loadDraft(this.session.currentDraftId);
    }
  }

  protected async loadDraft(id: string): Promise<void> {
    try {
      const draft = await this.compositionsService.load(id);
      if (!(!draft)) {
        const restored: any = JSON.parse(JSON.stringify(draft.state));
        const selectedGroupEventIds = this.applyRestoredStateDefaults(restored);
        this.session.state = restored as EmailComposerState;
        this.session.inboxReplyContext = this.session.state.inboxReplyContext ?? null;
        this.session.currentDraftId = draft.id;
        this.lastSavedAt = draft.savedAt;
        this.currentComposition = draft;
        this.userHasEditedComposer = false;
        this.composeShared = draft.shared;
        this.draftsPanelOpen = false;
        this.routeCompositionKey = `draft:${draft.id}`;
        this.userPickedEmailType = !!this.session.state.notificationConfig?.id;
        await this.rehydrateAfterLoad(selectedGroupEventIds);
        this.syncQueryValues({
          [StoredValue.DRAFT_ID]: draft.id,
          [StoredValue.COPY_OF]: null,
          [StoredValue.CONFIG_ID]: this.configQueryValue(this.session.state.notificationConfig),
          [StoredValue.BRANDING]: this.session.state.brandingMode,
          [StoredValue.EMAIL_TYPE]: this.session.state.recipientMode,
          [StoredValue.LIST_ID]: this.session.state.recipientMode === RecipientMode.ENTIRE_LIST
            ? this.session.state.selectedListId?.toString() ?? null
            : null
        });
      }
    } catch (error) {
      this.logger.error("loadDraft failed:", error);
      this.session.notify.error({title: "Load draft failed", message: this.session.errorMessage(error)});
    }
  }

  private restoredMediaIndexById: Record<string, number> = {};

  private restoredDateValue(stored: {
    value?: number;
  } | null | undefined): DateValue | null {
    return isNumber(stored?.value) ? this.dateUtils.asDateValue(stored!.value) : null;
  }

  private applyRestoredStateDefaults(restored: any): string[] {
    const selectedGroupEventIds: string[] = restored.selectedGroupEventIds ?? [];
    this.restoredMediaIndexById = restored.groupEventMediaIndexById ?? {};
    delete restored.selectedGroupEventIds;
    delete restored.groupEventMediaIndexById;
    restored.groupEvents = [];
    restored.notificationConfigListing = this.session.state.notificationConfigListing
      ? {
        ...this.session.state.notificationConfigListing,
        forceIncludeConfigIds: [
          ...(this.session.state.notificationConfigListing.forceIncludeConfigIds ?? []),
          restored.notificationConfig?.id
        ].filter((id): id is string => !!id)
      }
      : this.session.state.notificationConfigListing;
    restored.brandingMode = restored.brandingMode ?? BrandingMode.BRANDED;
    restored.showTitle = restored.showTitle !== false;
    restored.unbrandedSenderRoleType = restored.unbrandedSenderRoleType ?? null;
    restored.unbrandedSenderEmail = restored.unbrandedSenderEmail ?? null;
    restored.brandedSenderEmail = restored.brandedSenderEmail ?? null;
    restored.recipientAddressMode = restored.recipientAddressMode === RecipientAddressMode.COMMITTEE_ROLE
      ? RecipientAddressMode.COMMITTEE_ROLE
      : RecipientAddressMode.PERSONAL;
    this.recipients.recipientAddressModeTouched = true;
    restored.externalRecipients = composerRecipientsFromStorage(restored.externalRecipients, restored.narrowListId);
    restored.ccRecipients = composerRecipientsFromStorage(restored.ccRecipients, restored.narrowListId);
    restored.bccRecipients = composerRecipientsFromStorage(restored.bccRecipients, restored.narrowListId);
    restored.selectedMemberIds = restored.selectedMemberIds ?? [];
    restored.signoffRoles = restored.signoffRoles ?? [];
    restored.attachments = restored.attachments ?? [];
    restored.fragmentOrder = restored.fragmentOrder ?? [];
    restored.inboxReplyContext = restored.inboxReplyContext ?? null;
    restored.articleBlocks = restored.articleBlocks ?? [];
    restored.compositionKind = restored.compositionKind ?? EmailCompositionKind.STANDARD;
    restored.newsletter = restored.compositionKind === EmailCompositionKind.NEWSLETTER
      ? {...defaultNewsletterSettings(), ...(restored.newsletter ?? {})}
      : null;
    restored.releaseNoteUpdate = restored.compositionKind === EmailCompositionKind.RELEASE_NOTE_UPDATE
      ? releaseNoteUpdateSettingsFrom(restored.releaseNoteUpdate)
      : restored.releaseNoteUpdate ?? defaultReleaseNoteUpdateSettings();
    if (restored.groupEventsFilter) {
      restored.groupEventsFilter.fromDate = this.restoredDateValue(restored.groupEventsFilter.fromDate);
      restored.groupEventsFilter.toDate = this.restoredDateValue(restored.groupEventsFilter.toDate);
    }
    if (restored.brandingMode === BrandingMode.UNBRANDED && restored.recipientMode === RecipientMode.ENTIRE_LIST) {
      restored.recipientMode = RecipientMode.SELECTED_MEMBERS;
      restored.sendingChannel = SendingChannel.TRANSACTIONAL_BATCH;
    }
    if (restored.recipientMode === RecipientMode.ENTIRE_LIST) {
      restored.preFilterKey = null;
    }
    if (restored.selectedListId === undefined) {
      restored.selectedListId = null;
    }
    if (restored.narrowListId === undefined) {
      restored.narrowListId = null;
    }
    return selectedGroupEventIds;
  }

  private async rehydrateAfterLoad(selectedGroupEventIds: string[]): Promise<void> {
    await this.mailMessagingService.refreshNotificationConfigs();
    if (!this.session.state.notificationConfigListing) {
      this.session.state.notificationConfigListing = {
        mailMessagingConfig: this.recipientSources.mailMessagingConfig,
        includeWorkflowRelatedConfigs: false,
        forceIncludeConfigIds: this.forcedIncludeConfigIds()
      };
    } else {
      this.session.state.notificationConfigListing = {
        ...this.session.state.notificationConfigListing,
        mailMessagingConfig: this.session.state.notificationConfigListing.mailMessagingConfig ?? this.recipientSources.mailMessagingConfig,
        forceIncludeConfigIds: this.forcedIncludeConfigIds()
      };
    }
    const storedConfigId = (this.session.state.notificationConfig as any)?.id;
    const storedBannerId = this.session.state.bannerId
      ?? (this.session.state.notificationConfig as {bannerId?: string | null} | null)?.bannerId
      ?? null;
    if (storedConfigId) {
      const liveConfig = this.configById(storedConfigId)
        ?? this.mailMessagingService.notificationConfigs(this.session.state.notificationConfigListing)
          .find(config => config.id === storedConfigId);
      if (liveConfig) {
        this.session.state.notificationConfig = cloneDeep(liveConfig);
        this.session.state.notificationConfig.bannerId = storedBannerId ?? this.session.state.notificationConfig.bannerId ?? null;
        this.session.state.bannerId = this.session.state.notificationConfig.bannerId;
      }
    }
    if (!this.session.state.notificationConfig && this.session.state.brandingMode !== BrandingMode.UNBRANDED) {
      this.autoSelectNotificationConfig();
    }
    this.recipients.syncSelectedMembersToHeaders();
    this.session.state.externalRecipients = this.recipients.expandListChipsWhenMixedWithPeople(this.session.state.externalRecipients ?? []);
    this.recipients.syncNotificationConfigBccIntoBcc();
    if (this.session.state.eventInclusion === EventInclusionMode.AUTO_INCLUDE && this.session.state.groupEventsFilter) {
      await this.events.populateGroupEvents();
      const selectedSet = new Set(selectedGroupEventIds);
      this.session.state.groupEvents = this.session.state.groupEvents.map(event => {
        const restored = {...event, selected: event.id ? selectedSet.has(event.id) : false} as GroupEventSummary;
        const savedIndex = event.id ? this.restoredMediaIndexById[event.id] : undefined;
        if (isNumber(savedIndex)) {
          applyMediaSelection(restored, clampMediaIndex(restored, savedIndex));
        }
        return restored;
      });
    }
    if (this.session.state.eventInclusion === EventInclusionMode.SINGLE_EVENT) {
      const storedSingleId = (this.session.state.singleEvent as any)?.id;
      if (storedSingleId) {
        await this.events.loadSingleEvent(storedSingleId);
      }
    }
    if (this.releaseNoteUpdateMode() && this.session.state.releaseNoteUpdate?.fromMillis && this.session.state.releaseNoteUpdate?.toMillis) {
      this.updateSettings.applyReleaseNoteUpdateDates(this.session.state, this.session.currentDraftId, {
        fromMillis: this.session.state.releaseNoteUpdate.fromMillis,
        toMillis: this.session.state.releaseNoteUpdate.toMillis,
        continuesPreviousWindow: false
      });
    }
    const allIds = this.documents.allFragmentCommitteeFileIds();
    if (allIds.length > 0) {
      if (this.documents.allCommitteeFiles.length === 0) {
        await this.documents.loadAllCommitteeFiles();
      }
      await this.documents.resolveCommitteeFiles(allIds);
    }
    this.recipients.syncRecipientAddressMode();
    this.expandFragmentsWithContent();
    this.introEditor?.syncValue(this.session.state.introMarkdown ?? "");
  }

  private expandFragmentsWithContent(): void {
    this.fragmentEditor.ensureFragmentOrder(this.session.state);
    this.fragmentEditor.expandedFragmentIds = new Set(fragmentIdsWithContent(this.session.state));
    if (this.session.state.brandingMode === BrandingMode.UNBRANDED) {
      this.fragmentEditor.ensureUnbrandedMessage(this.session.state);
    }
  }

  protected async onCompositionsDeleted(ids: string[]): Promise<void> {
    if (this.session.currentDraftId && ids.includes(this.session.currentDraftId)) {
      this.session.currentDraftId = null;
      this.lastSavedAt = null;
      this.routeCompositionKey = null;
      this.syncQueryValues({[StoredValue.DRAFT_ID]: null});
    }
    await this.refreshDrafts();
    }

  protected newComposition(config: NotificationConfig | null = null): void {
    this.recipients.forcedMemberId = null;
    this.routeCompositionKey = null;
    this.unbrandedSenderAlertDismissed = false;
    this.session.state = defaultEmailComposerState();
    this.composeSettingsExpanded = false;
    this.currentComposition = null;
    this.pendingForwardedHeaderLines = [];
    this.templateContentHtml = null;
    this.templateContentError = null;
    this.lastTemplateContentTemplateName = null;
    this.session.inboxReplyContext = null;
    this.replyQuotedMarkdown = null;
    this.signatureOffered = false;
    this.drafting.resetForNewComposition();
    this.fragmentEditor.expandedFragmentIds.clear();
    this.recipients.narrowMembersExpanded = true;
    this.recipients.recipientAddressModeTouched = false;
    this.userPickedEmailType = !!config;
    this.recipients.userPickedRecipientMode = false;
    this.recipients.unbrandedPopulateField = RecipientField.TO;
    this.recipients.expandedRecipientListIds.clear();
    this.recipients.expandedRecipientFilterKeys.clear();
    this.recipients.expandedEveryoneSet = false;
    this.recipients.syncedNotificationBccKey = null;
    if (!config && this.rememberBranding) {
      const storedBranding = this.uiActions.initialValueFor(StoredValue.BRANDING, BrandingMode.BRANDED);
      if (storedBranding === BrandingMode.UNBRANDED) {
        this.setBrandingMode(BrandingMode.UNBRANDED, true);
      }
    }
    if (this.recipientSources.mailMessagingConfig) {
      this.session.state.notificationConfigListing = {
        mailMessagingConfig: this.recipientSources.mailMessagingConfig,
        includeWorkflowRelatedConfigs: false,
        forceIncludeConfigIds: this.forcedConfigId ? [this.forcedConfigId] : []
      };
      if (!config) {
        this.autoSelectNotificationConfig();
      }
    }
    this.session.currentDraftId = null;
    this.userHasEditedComposer = false;
    this.cancelArmed = false;
    this.newArmed = false;
    this.lastSavedAt = null;
    this.composeShared = false;
    this.draftsPanelOpen = false;
    this.clearBatchProgress();
    this.batchJobLost = false;
    this.campaignSendComplete = false;
    this.nextConfigAfterSend = null;
    this.documents.committeeFiles = new Map();
    this.documents.committeeFileUrlInput = "";
    this.documents.committeeFileUrlError = null;
    this.documents.committeeFileUrlAllowedIds = null;
    this.sendConfirm.clear();
    this.session.notify.hide();
    if (config) {
      this.applyNotificationConfig(config);
    }
    const tabParams: QueryParamValues = {
      [StoredValue.MEMBER]: null,
      [StoredValue.DRAFT_ID]: null,
      [StoredValue.COPY_OF]: null,
      [StoredValue.EVENT_INCLUSION]: null,
      [StoredValue.DATE_FROM]: null,
      [StoredValue.DATE_TO]: null,
      [StoredValue.DATE_RANGE_PRESET]: null,
      [StoredValue.THREAD]: null,
      [StoredValue.FORWARD]: null,
      [StoredValue.REPLY_ALL]: null,
      [StoredValue.MESSAGE]: null,
      [StoredValue.EVENT]: null,
      [StoredValue.COMMITTEE_FILE]: null,
      [StoredValue.AUDIENCE]: null
    };
    if (!config) {
      tabParams[StoredValue.PRE_FILTER] = null;
    }
    this.setActiveStepperTab(EmailComposerStepKey.TEMPLATE, tabParams);
  }

  protected lastSavedDescription(): string {
    if (!this.currentComposition) {
      return "";
    } else {
      const owner = this.recipientSources.memberById(this.currentComposition!.ownerMemberId);
      const ownerName = owner ? `${owner.firstName ?? ""} ${owner.lastName ?? ""}`.trim() : null;
      const when = this.dateUtils.displayDateAndTime(this.currentComposition.savedAt);
      const verb = this.currentComposition.status === "sent" ? "Sent" : "Created";
      if (ownerName) {
        return `${this.currentComposition.title} ${verb} by ${ownerName} on ${when}`;
      } else {
        return `${this.currentComposition.title} ${verb} on ${when}`;
      }
    }
  }

  private autoPreviewAttempts = 0;

  private refreshReviewAfterContentChange(): void {
    if (this.stepperActiveTab === EmailComposerStepKey.REVIEW) {
      this.changeDetector.detectChanges();
      if (this.listingPreview === EventListingPreview.EMAIL) {
        this.refreshPreview().catch(error => this.logger.error("preview refresh after content change failed", error));
      }
    }
  }

  private maybeAutoRefreshPreview(): void {
    if (!(!this.autoPreviewPending)) {
      if (this.stepperActiveTab !== EmailComposerStepKey.REVIEW) {
      } else if (this.listingPreview !== EventListingPreview.EMAIL) {
      } else {
        if (!this.session.state.notificationConfig?.templateName) {
        } else {
          this.autoPreviewPending = false;
          this.autoPreviewAttempts = 0;
          const tryRender = () => {
            if (this.emailPreview) {
              this.refreshPreview().catch(error => this.logger.error("auto preview refresh failed", error));
            } else {
              this.autoPreviewAttempts += 1;
              if (this.autoPreviewAttempts > 20) {
              } else {
                setTimeout(tryRender, 100);
              }
            }
          };
          setTimeout(tryRender, 100);
        }
      }
    }
  }

  protected previewRecipients(): Member[] {
    return this.previewEntries()
      .map(entry => entry.member)
      .filter((m): m is Member => !!m);
  }

  protected previewEntries(): {
    name: string;
    member?: Member;
    external?: ComposerExternalRecipient;
  }[] {
    return this.recipientResolution.previewSendEntries();
  }

  private previewLoadedMember: Member | null = null;

  protected previewRecipientCount(): number {
    return this.previewEntries().length;
  }

  protected previewRecipientLabel(): string {
    const entries = this.previewEntries();
    const count = entries.length;
    if (count === 0) {
      return "No recipients";
    } else {
      const current = Math.min(this.previewRecipientIndex + 1, count);
      const entry = entries[this.previewRecipientIndex] ?? null;
      const name = entry?.name || (entry?.member?.id === this.previewLoadedMember?.id && this.previewLoadedMember ? this.memberFullName(this.previewLoadedMember) : "");
      return name ? `${current} of ${count} - ${name}` : `${current} of ${count}`;
    }
  }

  protected onListingPreviewChange(preview: EventListingPreview): void {
    this.flushComposerEditors();
    this.listingPreview = preview;
    if (preview === EventListingPreview.EMAIL) {
      this.autoPreviewPending = true;
      this.maybeAutoRefreshPreview();
    }
  }

  protected onProgrammeDocumentChange(markdown: string): void {
    if (this.listingPreview === EventListingPreview.DOCUMENT) {
      this.programme.updateDocumentMarkdown(markdown);
    }
  }

  protected onDocumentLayoutChange(layout: CommitteeDocumentLayout): void {
    this.programme.selectLayout(layout);
  }

  protected canStepPreview(direction: PreviewStepDirection): boolean {
    const count = this.previewRecipientCount();
    if (count <= 1) {
      return false;
    } else {
      if (direction === PreviewStepDirection.First || direction === PreviewStepDirection.Prev) {
        return this.previewRecipientIndex > 0;
      } else {
        return this.previewRecipientIndex < count - 1;
      }
    }
  }

  protected stepPreview(direction: PreviewStepDirection): void {
    const count = this.previewRecipientCount();
    if (!(count === 0)) {
      if (direction === PreviewStepDirection.First)
        this.previewRecipientIndex = 0;
      else if (direction === PreviewStepDirection.Last)
        this.previewRecipientIndex = count - 1;
      else if (direction === PreviewStepDirection.Prev)
        this.previewRecipientIndex = Math.max(0, this.previewRecipientIndex - 1);
      else
        this.previewRecipientIndex = Math.min(count - 1, this.previewRecipientIndex + 1);
      this.refreshPreview().catch(error => this.logger.error("preview step failed", error));
    }
  }

  protected async refreshListingPreview(): Promise<void> {
    await this.programme.applySavedFormatIfNeeded(true);
    if (this.listingPreview === EventListingPreview.EMAIL) {
      await this.refreshPreview();
    }
  }

  async refreshPreview(): Promise<void> {
    await this.programme.applySavedFormatIfNeeded();
    const isUnbranded = this.session.state.brandingMode === BrandingMode.UNBRANDED;
    if (!isUnbranded && !this.session.state.notificationConfig?.templateName) {
      this.emailPreview?.showError("Choose a template to render the preview.");
    } else {
      try {
        await this.prepareDefaultEventCards();
        await this.documents.resolveCommitteeFileLinksForSend();
      } catch (error) {
        this.logger.error("refreshPreview committee file link resolution failed", error);
        this.emailPreview?.showError(this.session.errorMessage(error), "Committee document can't be linked");
        return;
      }
      const {top, bottom, combined} = this.composedBodyParts();
      const entries = this.previewEntries();
      if (entries.length === 0) {
        this.emailPreview?.showError("Add at least one To recipient to preview this email.");
      } else {
      if (this.previewRecipientIndex >= entries.length) {
        this.previewRecipientIndex = entries.length - 1;
      }
      const entry = entries[this.previewRecipientIndex];
      const memberId = entry?.member?.id ?? null;
      const member = memberId ? await this.memberService.getById(memberId) : null;
      this.previewLoadedMember = member;
      const params = this.mailMessagingService.createSendSmtpEmailParams(member, this.session.state.notificationConfig as NotificationConfig, combined, this.session.state.subject, "", top, bottom);
      if ((combined || "").includes("volunteerMergeFields")) {
        await this.ensureVolunteerSnapshot();
      }
      if (this.volunteerSnapshot) {
        params.volunteerMergeFields = volunteerMergeFieldsFor(memberId, this.volunteerSnapshot.assignments, this.volunteerSnapshot.parishes, this.recipientSources.members(), value => this.dateUtils.displayDate(value));
      }
      params.messageMergeFields.subject = isUnbranded ? this.session.state.subject : this.applySubjectAffixes(this.session.state.subject, params);
      const request: TemplateRenderRequest = isUnbranded
        ? {htmlContent: combined, params, brandingMode: BrandingMode.UNBRANDED}
        : {
          templateName: this.session.state.notificationConfig!.templateName,
          templateOverrides: this.session.state.notificationConfig!.templateOverrides,
          body: this.editableBodyForSend(),
          htmlContent: combined,
          params,
          showTitle: this.session.state.showTitle
        };
      await this.emailPreview.render(request);
      }
    }
  }

  private editableBodyForSend(): string {
    return this.session.state.context?.source === EmailComposerContextSource.VOLUNTEER ? "" : this.session.state.notificationConfig!.body;
  }

  private addresseePlaceholder(): string {
    const addresseeType = defaultAddresseeTypeForBranding(this.session.state.brandingMode, this.session.state.addresseeType);
    return ADDRESSEE_OPTIONS.find(option => option.key === addresseeType)?.placeholder ?? "";
  }

  private applySubjectAffixes(subject: string, params: SendSmtpEmailParams): string {
    const subjectConfig = this.session.state.notificationConfig?.subject;
    const resolve = (path: string | null | undefined): string | null => {
      if (!path) {
        return null;
      } else {
        const value = path.split(".").reduce<any>((acc, key) => acc?.[key], params);
        return isString(value) && value ? value : null;
      }
    };
    const prefix = resolve(subjectConfig?.prefixParameter);
    const suffix = resolve(subjectConfig?.suffixParameter);
    return joinNotificationSubject([prefix, subject, suffix]);
  }

  private composedBodyParts(): {
    top: string;
    bottom: string;
    combined: string;
  } {
    const fragments = this.fragmentEditor.fragmentsForRender(this.session.state);
    const articleBlocksById = new Map((this.session.state.articleBlocks ?? []).map(block => [block.id, block]));
    const renderFragment = (fragment: ComposerFragment): string => {
      switch (fragment.kind) {
        case ComposerFragmentKind.INTRO:
          return this.rendering.markdownToHtml(this.session.state.introMarkdown);
        case ComposerFragmentKind.SIGNOFF: {
          const textHtml = this.rendering.markdownToHtml(this.session.state.signoffTextMarkdown);
          const renderableRoles = this.session.state.brandingMode === BrandingMode.UNBRANDED
            ? []
            : this.validSignoffRolesFor(this.session.state.signoffRoles ?? []);
          const namesHtml = renderableRoles.length > 0
            ? this.mailMessagingService.signoffNames(renderableRoles)
            : "";
          return [textHtml, namesHtml].filter(s => s && s.trim()).join("\n");
        }
        case ComposerFragmentKind.EVENTS:
          return this.renderedEventsHtml();
        case ComposerFragmentKind.COMMITTEE_FILE:
          return this.renderedCommitteeFileHtmlForFragment(fragment);
        case ComposerFragmentKind.TEMPLATE_CONTENT:
          return "";
        case ComposerFragmentKind.DIVIDER:
          return dividerHtml(fragment.dividerAfter ?? SectionDividerStyle.THIN_ROSYCHEEKS);
        case ComposerFragmentKind.ARTICLE: {
          const block = articleBlocksById.get(fragment.id);
          if (!block) {
            return "";
          } else {
            return this.rendering.renderArticleBlocksAsList([block], block.position).join("");
          }
        }
        case ComposerFragmentKind.MULTI_COLUMN:
          return renderMultiColumn(fragment);
        default:
          return "";
      }
    };
    const renderColumn = (columnFragments: ComposerFragment[]): string => this.rendering.joinSectionsWithPerSectionDividers(columnFragments.map(f => ({
      content: renderFragment(f),
      dividerAfter: f.kind === ComposerFragmentKind.DIVIDER ? SectionDividerStyle.NONE : (f.dividerAfter ?? SectionDividerStyle.THIN_YELLOW)
    })));
    const renderMultiColumn = (fragment: ComposerFragment): string => {
      const columns = fragment.columns ?? [];
      if (columns.length === 0) {
        return "";
      } else {
        const widthPct = (100 / columns.length).toFixed(4);
        const gap = fragment.columnGapPx ?? DEFAULT_COLUMN_GAP_PX;
        const cells = columns.map(columnFragments => `<td valign="top" width="${widthPct}%" style="padding:0;vertical-align:top;">${renderColumn(columnFragments)}</td>`).join("");
        return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;border-spacing:${gap}px 0;table-layout:fixed;width:100%;"><tr>${cells}</tr></table>`;
      }
    };
    const templateContentIndex = fragments.findIndex(f => f.kind === ComposerFragmentKind.TEMPLATE_CONTENT);
    const beforeFragments = templateContentIndex >= 0 ? fragments.slice(0, templateContentIndex) : fragments;
    const afterFragments = templateContentIndex >= 0 ? fragments.slice(templateContentIndex + 1) : [];
    const templateContentFragment = templateContentIndex >= 0 ? fragments[templateContentIndex] : null;
    const toSections = (list: ComposerFragment[]) => list.map(f => ({
      content: renderFragment(f),
      dividerAfter: f.kind === ComposerFragmentKind.DIVIDER ? SectionDividerStyle.NONE : (f.dividerAfter ?? SectionDividerStyle.THIN_YELLOW)
    }));
    const hasTemplateContent = templateContentIndex >= 0;
    const renderedTop = this.rendering.joinSectionsWithPerSectionDividers(toSections(beforeFragments), hasTemplateContent);
    const renderedBottom = this.rendering.joinSectionsWithPerSectionDividers(toSections(afterFragments));
    const leadingBottomDivider = hasTemplateContent && templateContentFragment && renderedBottom.trim().length > 0
      ? dividerHtml(templateContentFragment.dividerAfter ?? SectionDividerStyle.THIN_YELLOW)
      : "";
    const bottom = leadingBottomDivider ? `${leadingBottomDivider}\n${renderedBottom}` : renderedBottom;
    const renderedCombined = this.rendering.joinSectionsWithPerSectionDividers(toSections(fragments));
    const salutationHtml = this.salutationHtml();
    const top = salutationHtml ? `${salutationHtml}\n${renderedTop}` : renderedTop;
    const combined = salutationHtml ? `${salutationHtml}\n${renderedCombined}` : renderedCombined;
    return {
      top: personaliseGuestMeetingLinksInHtml(top),
      bottom: personaliseGuestMeetingLinksInHtml(bottom),
      combined: personaliseGuestMeetingLinksInHtml(combined)
    };
  }

  private salutationHtml(): string {
    const placeholder = this.addresseePlaceholder();
    return placeholder ? `<p>${placeholder}</p>` : "";
  }

  sendDisabled(): boolean {
    return this.sendInProgress || !this.canAccessStep(EmailComposerStepKey.SEND);
  }

  sendDisabledReason(): string {
    if (this.sendInProgress) {
      return "Sending in progress";
    } else {
      if (this.unbrandedListSendBlocked()) {
        return `Unbranded sends to more than ${UNBRANDED_HARD_CAP_RECIPIENTS} recipients are blocked - switch to Branded mode or reduce the recipient count.`;
      } else {
        if (!this.recipientsStepValid()) {
          return this.recipientsStepValidationMessage();
        } else {
          if (!this.templateStepValid()) {
            return this.templateStepValidationMessage();
          } else {
            if (!this.composeStepValid()) {
              return this.composeStepValidationMessage();
            } else {
              return "";
            }
          }
        }
      }
    }
  }

  protected subjectStartsWithCopyOf(): boolean {
    return !!this.session.state.subject?.trim().toLowerCase().startsWith("copy of ");
  }

  protected subjectUnchangedFromDefault(): boolean {
    const subjectConfig = this.session.state.notificationConfig?.subject;
    const newsletterSubject = this.session.state.compositionKind === EmailCompositionKind.NEWSLETTER
      ? this.drafting.newsletterSubject()
      : null;
    return this.session.state.brandingMode !== BrandingMode.UNBRANDED && subjectNeedsPersonalising(
      this.session.state.subject ?? "",
      subjectConfig?.text ?? "",
      !!subjectConfig?.placeholder,
      [newsletterSubject, this.drafting.lastAppliedNewsletterSubject].filter((subject): subject is string => !!subject)
    );
  }

  protected hasSendBlockers(): boolean {
    return !this.composeStepValid() || this.unbrandedListSendBlocked() || !!this.sendRefusalMessage();
    }

  protected recipientAddressesArePrivate(): boolean {
    const toCount = this.recipientResolution.totalRecipientCount();
    const state = this.session.state;
    const hasUnbrandedCopyRecipients = state.brandingMode === BrandingMode.UNBRANDED
      && (state.ccRecipients?.length > 0 || state.bccRecipients?.length > 0);
    return !this.session.inboxReplyContext && composerRecipientAddressesArePrivate(
      toCount + (hasUnbrandedCopyRecipients ? 1 : 0),
      this.canShareRecipientAddressesOnTo()
    );
  }

  protected canShareRecipientAddressesOnTo(): boolean {
    return composerSharesRecipientHeaders(this.session.state, this.contentIsPersonalised(), this.recipientResolution.committeeOnlyAudience())
      && this.recipientResolution.totalRecipientCount() > 0;
  }

  protected sendRefusalMessage(): string | null {
    const useCampaign = this.recipientResolution.sendingAsCampaign();
    const decision = useCampaign ? this.sendStatus?.campaign : this.sendStatus?.transactional;
    return decision && !decision.allowed ? decision.message : null;
  }

  private async loadSendStatus(): Promise<void> {
    try {
      this.sendStatus = await this.mailService.sendStatus();
    } catch (error) {
      this.logger.error("failed to load send status", error);
      this.sendStatus = null;
    }
    this.changeDetector.markForCheck();
  }

  protected unbrandedListSendBlocked(): boolean {
    return this.session.state.brandingMode === BrandingMode.UNBRANDED
      && this.recipientResolution.totalRecipientCount() > UNBRANDED_HARD_CAP_RECIPIENTS;
  }

  protected unbrandedListSendSignals(): {
    pulledFromList: boolean;
    notAReply: boolean;
    longBody: boolean;
    promotionalLanguage: boolean;
  } {
    const pulledFromListRuleEnabled = false;
    const notAReplyRuleEnabled = false;
    const longBodyRuleEnabled = false;
    const pulledFromList = pulledFromListRuleEnabled && ((this.session.state.selectedMemberIds?.length ?? 0) > 0
      || !!this.session.state.preFilterKey
      || !!this.session.state.narrowListId);
    const subject = this.session.state.subject ?? "";
    const subjectIsAReplyOrForward = subject.trim().length > 0 && REPLY_OR_FORWARD_SUBJECT_PATTERN.test(subject);
    const bodyText = `${this.session.state.introMarkdown ?? ""}\n${this.session.state.signoffTextMarkdown ?? ""}`;
    const bodyIsLong = bodyText.length >= UNBRANDED_LONG_BODY_CHAR_THRESHOLD;
    const promotionalLanguage = PROMOTIONAL_LANGUAGE_PATTERN.test(bodyText);
    const notAReply = notAReplyRuleEnabled && !subjectIsAReplyOrForward;
    const longBody = longBodyRuleEnabled && bodyIsLong;
    return {pulledFromList, notAReply, longBody, promotionalLanguage};
  }

  protected unbrandedListSendWarningReasons(): string[] {
    const signals = this.unbrandedListSendSignals();
    const reasons: string[] = [];
    if (signals.notAReply) {
      reasons.push("Subject does not start with \"Re:\" or \"Fwd:\", so this is not a reply or forward");
    }
    if (signals.longBody) {
      reasons.push(`Body is ${this.unbrandedBodyTextLength()} characters - longer than the ${UNBRANDED_LONG_BODY_CHAR_THRESHOLD}-character threshold for a short reply`);
    }
    if (signals.promotionalLanguage) {
      reasons.push("Body contains marketing-style language (e.g. donate, fundraise, charity, appeal, sponsor, volunteer, register)");
    }
    return reasons;
  }

  private unbrandedBodyTextLength(): number {
    return (this.session.state.introMarkdown ?? "").length + 1 + (this.session.state.signoffTextMarkdown ?? "").length;
  }

  protected showUnbrandedListSendWarning(): boolean {
    if (this.recipientSources.mailMessagingConfig?.mailConfig?.showUnbrandedBroadcastWarning !== true) {
      return false;
    } else if (this.session.state.brandingMode !== BrandingMode.UNBRANDED) {
      return false;
    } else if (this.unbrandedListSendBlocked()) {
      return false;
    } else if (this.unbrandedListSendWarningDismissed) {
      return false;
    } else {
      const trimmedBody = (this.session.state.introMarkdown ?? "").trim();
      if (trimmedBody.length < 50) {
        return false;
      } else {
        const signals = this.unbrandedListSendSignals();
        const triggered = [signals.pulledFromList, signals.notAReply, signals.longBody, signals.promotionalLanguage].filter(Boolean).length;
        return triggered >= 2;
      }
    }
  }

  protected dismissUnbrandedListSendWarning(): void {
    this.unbrandedListSendWarningDismissed = true;
  }

  protected dismissUnbrandedSenderAlert(): void {
    this.unbrandedSenderAlertDismissed = true;
  }

  protected dismissRecipientAddressesPrivateAlert(): void {
    this.recipientAddressesPrivateAlertDismissed = true;
  }

  protected switchToBrandedFromWarning(): void {
    this.setBrandingMode(BrandingMode.BRANDED);
  }

  protected goToCompose(): void {
    this.sendConfirm.clear();
    this.pendingIntroFocus = false;
    this.pendingSubjectFocus = true;
    this.goToStepKey(EmailComposerStepKey.COMPOSE, false);
  }

  protected armSend(): void {
    if (!this.hasSendBlockers()) {
      if (this.confirmSend) {
        this.sendConfirm.as(ConfirmType.SEND_NOTIFICATION);
      } else {
        void this.executeSend();
      }
    }
  }

  protected cancelSendConfirm(): void {
    this.sendConfirm.clear();
  }

  async confirmAndSend(): Promise<void> {
    if (this.hasSendBlockers()) {
      this.sendConfirm.clear();
    } else if (!this.sendConfirm.notificationsOutstanding()) {
      this.armSend();
    } else {
      await this.executeSend();
    }
  }

  private async executeSend(): Promise<void> {
    this.flushComposerEditors();
    this.sendConfirm.clear();
    this.goToStepKey(EmailComposerStepKey.SEND);
    this.sendInProgress = true;
    try {
      this.session.state.brandedSenderEmail = this.sender.resolvedBrandedSenderEmail() || null;
      const useCampaign = this.recipientResolution.sendingAsCampaign();
      if (useCampaign) {
        await this.sendCampaign();
      } else {
        await this.startBatchTransactionalSend();
      }
    } catch (error) {
      this.logger.error("send failed", error);
      this.session.notify.error({title: "Send failed", message: this.session.errorMessage(error)});
      this.sendInProgress = false;
    }
  }

  private async sendCampaign(): Promise<void> {
    await this.loadCampaignReleaseTaskState();
    const groupMembers = await this.memberService.privilegedFields(this.memberService.filterFor.GROUP_MEMBERS);
    await this.mailListUpdaterService.updateMailLists(this.session.notify, groupMembers);
    const member = await this.memberService.getById(this.memberLoginService.loggedInMember().memberId);
    await this.prepareDefaultEventCards();
    await this.documents.resolveCommitteeFileLinksForSend();
    const {top, bottom, combined} = this.composedBodyParts();
    const campaignTop = toCampaignContactTokens(top);
    const campaignBottom = toCampaignContactTokens(bottom);
    const campaignCombined = toCampaignContactTokens(combined);
    const overflowNotice = this.campaignQueueNotice();
    const params = this.mailMessagingService.createSendSmtpEmailParams(member, this.session.state.notificationConfig!, campaignCombined, this.session.state.subject, "", campaignTop, campaignBottom);
    const campaignListId = this.recipientResolution.campaignListId();
    if (campaignListId === null) {
      throw new Error("Choose a mailing list before sending as a campaign");
    } else {
      const roleMembers = this.recipientResolution.useCommitteeRoleAddresses() ? this.recipients.campaignRoleAddressMembers() : [];
      const exclusionListId = await this.campaignExclusionListId(roleMembers.map(member => member.email).filter((email): email is string => !!email));
      const request: CreateCampaignRequest = {
        createAsDraft: false,
        templateName: this.session.state.notificationConfig!.templateName,
        templateOverrides: this.session.state.notificationConfig!.templateOverrides,
        body: this.editableBodyForSend(),
        showTitle: this.session.state.showTitle,
        htmlContent: campaignCombined,
        attachmentUrl: this.session.state.attachments?.[0]?.url,
        attachments: this.session.state.attachments ?? [],
        inlineImageActivation: false,
        mirrorActive: true,
        name: this.session.state.subject,
        tag: NGX_BREVO_CAMPAIGN_TAG,
        params,
        recipients: {
          listIds: [campaignListId],
          ...(exclusionListId !== null ? {exclusionListIds: [exclusionListId]} : {})
        },
        replyTo: this.session.state.notificationConfig!.replyToRole?.trim()
          ? this.recipientSources.committeeReferenceData?.contactUsField(this.session.state.notificationConfig!.replyToRole, "email") || ""
          : "",
        sender: this.sender.brandedCampaignSender(),
        subject: this.session.state.subject
      };
      const created: StatusMappedResponseSingleInput = await this.mailService.createCampaign(request);
      const campaignId: number = created?.responseBody?.id;
      if (!created?.success || !isNumber(campaignId)) {
        throw new Error(`Brevo did not create the campaign${created?.message ? `: ${created.message}` : ""}`);
      }
      const sent: StatusMappedResponseSingleInput = await this.mailService.sendCampaign({campaignId});
      if (!sent?.success) {
        throw new Error(`Brevo did not accept campaign ${campaignId} for sending${sent?.message ? `: ${sent.message}` : ""}`);
      }
      const postSendSummary = await this.applyCampaignPostSendActions();
      const roleMemberIds = roleMembers.map(member => member.id).filter((id): id is string => !!id);
      if (roleMemberIds.length > 0) {
        await this.startBatchTransactionalSend(roleMemberIds);
      } else {
        this.campaignSendComplete = true;
        this.offerNextConfigAfterSend();
        this.sendInProgress = false;
        await this.recordSentToHistory();
        this.session.notify.hide();
        this.session.notify.success({
          title: "Campaign sent",
          message: (overflowNotice ? `Campaign submitted to Brevo. ${overflowNotice.title} ${overflowNotice.message}` : `successfully to ${this.recipientCountSummary(false)}`) + postSendSummary
        });
      }
    }
  }

  private async applyCampaignPostSendActions(): Promise<string> {
    const postSendActions = this.session.state.notificationConfig?.postSendActions ?? [];
    const campaignListId = this.recipientResolution.campaignListId();
    if (postSendActions.length === 0 || campaignListId === null) {
      return "";
    } else {
      const listMemberIds = await this.recipientSources.listMemberIdsForList(campaignListId);
      this.logger.info("applyCampaignPostSendActions: resolved", listMemberIds.length, "list members subscribed to list", campaignListId, "for post-send actions", postSendActions);
      if (listMemberIds.length === 0) {
        this.session.notify.warning({
          title: "Post-send actions",
          message: `The campaign was sent, but no members were found subscribed to the list for the configured post-send action - nothing was deleted or disabled.`
        });
        return "";
      } else {
        try {
          const result = await this.memberService.applyPostSendActions(listMemberIds, postSendActions);
          await this.refreshMembersAfterPostSendActions();
          const parts: string[] = [];
          if (result.deleted) {
            parts.push(`${this.stringUtils.pluraliseWithCount(result.deleted, "member")} removed`);
          }
          if (result.disabled) {
            parts.push(`${this.stringUtils.pluraliseWithCount(result.disabled, "member")} disabled`);
          }
          return parts.length ? ` ${parts.join(" and ")} after the send.` : "";
        } catch (error) {
          this.logger.error("applyCampaignPostSendActions failed:", error);
          this.session.notify.warning({
            title: "Post-send actions",
            message: `The campaign was sent, but applying post-send actions failed: ${this.session.errorMessage(error)}`
          });
          return "";
        }
      }
    }
  }

  private async recordSentToHistory(recipientCount?: number): Promise<void> {
    try {
      this.recipients.syncSelectedMembersToHeaders();
      const saved = await this.compositionsService.save(this.session.state, this.session.currentDraftId, this.composeShared);
      this.session.currentDraftId = saved.id;
      this.lastSavedAt = saved.savedAt;
      await this.compositionsService.markSent(saved.id, recipientCount);
    } catch (error) {
      this.logger.error("recordSentToHistory failed:", error);
    }
    if (this.session.state.brandingMode === BrandingMode.UNBRANDED && this.session.state.externalRecipients?.length) {
      void this.loadSavedExternalRecipients();
    }
  }

  private async startBatchTransactionalSend(memberIds: string[] | null = null): Promise<void> {
    await this.prepareDefaultEventCards();
    await this.documents.resolveCommitteeFileLinksForSend();
    const {top, bottom, combined} = this.composedBodyParts();
    const isUnbranded = this.session.state.brandingMode === BrandingMode.UNBRANDED;
    const selection = this.recipientResolution.batchRecipientSelection();
    const toRecipients = selection.externalRecipients;
    const ccRecipients = selection.ccRecipients;
    const bccRecipients = selection.bccRecipients;
    const request: BatchTransactionalSendRequest = {
      recipientListIds: this.recipientResolution.recipientListIds(),
      preFilterKey: this.session.state.preFilterKey,
      notificationConfigId: isUnbranded ? undefined : this.session.state.notificationConfig!.id!,
      bannerId: isUnbranded ? null : this.session.state.bannerId,
      subject: this.session.state.subject,
      showTitle: this.session.state.showTitle,
      addresseeType: AddresseeType.NONE,
      signoffRoles: isUnbranded ? [] : this.session.state.signoffRoles,
      htmlBody: combined,
      htmlBodyTop: top,
      htmlBodyBottom: bottom,
      audiences: memberIds === null ? selection.audiences : null,
      memberIds: memberIds ?? selection.memberIds,
      narrowListId: this.session.state.narrowListId,
      externalRecipients: memberIds === null && toRecipients.length ? toRecipients : undefined,
      ccRecipients: ccRecipients.length ? ccRecipients : undefined,
      bccRecipients: bccRecipients.length ? bccRecipients : undefined,
      senderRoleOverride: isUnbranded ? undefined : this.session.state.notificationConfig!.senderRole,
      replyToRoleOverride: isUnbranded ? undefined : this.session.state.notificationConfig!.replyToRole,
      bccRolesOverride: isUnbranded ? [] : this.recipients.remainingNotificationBccRoleTypes(),
      brandingMode: this.session.state.brandingMode,
      recipientMode: this.session.state.recipientMode,
      compositionKind: this.session.state.compositionKind,
      unbrandedSenderRoleType: isUnbranded ? this.sender.resolvedUnbrandedRole()?.type : undefined,
      unbrandedSenderEmail: isUnbranded ? this.sender.resolvedUnbrandedSenderEmail() || undefined : undefined,
      senderEmailOverride: isUnbranded ? undefined : this.sender.resolvedBrandedSenderIdentity()?.email,
      senderNameOverride: isUnbranded ? this.sender.unbrandedSenderInfo().name : this.sender.resolvedBrandedSenderIdentity()?.name,
      useCommitteeRoleAddresses: this.recipientResolution.useCommitteeRoleAddresses(),
      sharedToRecipients: this.canShareRecipientAddressesOnTo(),
      inboxReplyContext: this.session.inboxReplyContext ?? undefined,
      attachments: this.session.state.attachments?.length ? this.session.state.attachments : undefined
    };
    const start = await this.sendService.startBatch(request);
    this.resumedBatchSend = false;
    this.batchSendJobId = start.jobId;
    this.batchJobLost = false;
    this.batchProgress = {
      jobId: start.jobId,
      status: BatchSendStatus.RUNNING,
      totalRecipients: start.totalRecipients,
      sentCount: 0,
      failedCount: 0,
      skippedCount: 0,
      startedAt: 0,
      entries: []
    };
    this.pollBatchStatus(start.jobId);
    void this.syncQueryValues({[StoredValue.BATCH_SEND_JOB_ID]: start.jobId})
      .catch(error => this.logger.error("could not add the send to the page address:", error));
  }

  private clearBatchProgress(): void {
    if (this.batchSendJobId) {
      void this.syncQueryValues({[StoredValue.BATCH_SEND_JOB_ID]: null});
    }
    this.pollSubscription?.unsubscribe();
    this.pollSubscription = null;
    this.batchSendJobId = null;
    this.batchProgress = null;
    this.resumedBatchSend = false;
    this.batchDetailsExpanded = false;
  }

  private pollBatchStatus(jobId: string): void {
    this.pollSubscription?.unsubscribe();
    this.pollSubscription = this.sendService.batchEvents(jobId)
      .subscribe({
        next: progress => {
          this.batchProgress = progress;
          if (this.resumedBatchSend) {
            this.setActiveStepperTab(EmailComposerStepKey.SEND);
          }
          if (this.batchSendComplete()) {
            this.sendInProgress = false;
            this.userHasEditedComposer = progress.status === BatchSendStatus.COMPLETED ? false : this.userHasEditedComposer;
            this.pollSubscription?.unsubscribe();
            this.pollSubscription = null;
            if (progress.status === BatchSendStatus.FAILED) {
              this.session.notify.error({
                title: "Send failed",
                message: progress.errorMessage || "The send stopped before it finished."
              });
            } else {
              this.session.notify.hide();
              if (!this.resumedBatchSend) {
                void this.recordSentToHistory(this.batchProgress?.totalRecipients);
              }
              this.postSendRefresh = this.refreshMembersAfterPostSendActions();
              if (progress.status === BatchSendStatus.COMPLETED || progress.status === BatchSendStatus.COMPLETED_WITH_ERRORS) {
                this.offerNextConfigAfterSend();
              }
            }
          }
        },
        error: error => {
          this.logger.error("batch poll failed", error);
          this.sendInProgress = false;
          this.pollSubscription?.unsubscribe();
          this.pollSubscription = null;
          if (batchSendJobWasLost(error)) {
            this.markBatchJobLost();
          } else {
            const message = this.session.errorMessage(error) || "The send stopped and the server did not report what happened.";
            if (this.batchProgress) {
              this.batchProgress = {
                ...this.batchProgress,
                status: BatchSendStatus.FAILED,
                errorMessage: message
              };
            }
            this.session.notify.error({
              title: "Send failed",
              message
            });
          }
        }
      });
  }

  batchProgressPercent(): number {
    if (!this.batchProgress || this.batchProgress.totalRecipients === 0) {
      return 0;
    } else {
      return Math.round(this.batchProcessedCount() * 100 / this.batchProgress.totalRecipients);
    }
  }

  batchProcessedCount(): number {
    if (!this.batchProgress) {
      return 0;
    } else {
      return this.batchProgress.sentCount + this.batchProgress.failedCount + (this.batchProgress.skippedCount ?? 0);
    }
  }

  sendProgressDescription(): string {
    const currentEntry = this.batchProgress?.currentEntry ?? this.batchProgress?.entries.find(entry => entry.status === BatchSendEntryStatus.Pending);
    return composerSendProgressDescription({
      sendingAsCampaign: this.recipientResolution.sendingAsCampaign(),
      oneCombinedEmail: this.canShareRecipientAddressesOnTo(),
      hasBatchProgress: !!this.batchProgress,
      totalRecipients: this.batchProgress?.totalRecipients ?? 0,
      processedCount: this.batchProcessedCount(),
      currentRecipientLabel: currentEntry?.fullName || currentEntry?.email || null
    });
  }

  batchProgressBarClass(): string {
    if (this.batchProgress?.status === BatchSendStatus.FAILED) {
      return "bg-danger";
    } else {
      if (this.batchProgress?.status === BatchSendStatus.COMPLETED_WITH_ERRORS) {
        return "bg-warning";
      } else {
        return "bg-success";
      }
    }
  }

  batchSendComplete(): boolean {
    if (!this.batchProgress) {
      return false;
    } else {
      return [BatchSendStatus.COMPLETED, BatchSendStatus.COMPLETED_WITH_ERRORS, BatchSendStatus.FAILED, BatchSendStatus.CANCELLED].includes(this.batchProgress.status);
    }
  }

  sendComplete(): boolean {
    return this.campaignSendComplete || this.batchSendComplete();
  }

}
