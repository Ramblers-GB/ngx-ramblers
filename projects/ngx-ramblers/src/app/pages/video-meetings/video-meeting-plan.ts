import { AfterViewInit, Component, inject, OnDestroy, OnInit, ViewChild } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { ActivatedRoute, Params, Router } from "@angular/router";
import { FontAwesomeModule } from "@fortawesome/angular-fontawesome";
import { faCircleCheck, faEllipsis, faFileLines, faFloppyDisk, faPaperPlane, faRightToBracket, faSpinner, faTrash } from "@fortawesome/free-solid-svg-icons";
import { ButtonDropdownComponent } from "../../modules/common/button-dropdown/button-dropdown";
import { NgxLoggerLevel } from "ngx-logger";
import { Logger, LoggerFactory } from "../../services/logger-factory.service";
import { DateUtilsService } from "../../services/date-utils.service";
import { VideoMeetingsService } from "../../services/video-meetings/video-meetings.service";
import { MemberLoginService } from "../../services/member/member-login.service";
import { WalkProgrammeCalendarComponent } from "../walks/walk-programme-calendar/walk-programme-calendar";
import { CalendarEntry } from "../../models/walk-programme.model";
import { DraggableModalComponent } from "../../modules/common/draggable-modal/draggable-modal";
import { TimePicker } from "../../date-and-time/time-picker";
import { MailingListRadiosComponent } from "../../modules/common/mail/mailing-list-radios";
import { MailMessagingService } from "../../services/mail/mail-messaging.service";
import { MemberService } from "../../services/member/member.service";
import { AiService } from "../../services/ai/ai.service";
import { CommitteeConfigService } from "../../services/committee/commitee-config.service";
import { CommitteeFileService } from "../../services/committee/committee-file.service";
import { DocumentConversionService } from "../../services/committee/document-conversion.service";
import { ListInfo, MailMessagingConfig, NotificationConfig } from "../../models/mail.model";
import { Member } from "../../models/member.model";
import { CommitteeFile, CommitteeFileMeeting, CommitteeFileMeetingRole, CommitteeFileType, CommitteeMeetingFormat, CommitteeMeetingType, CommitteeMember, OTHER_MEETING_CATEGORY, meetingHasVenue, meetingIsOnline } from "../../models/committee.model";
import { Venue, VenueWithUsageStats } from "../../models/event-venue.model";
import { VenueAutocompleteComponent } from "../walks/walk-venue/venue-autocomplete";
import { NextCommitteeMeetingBannerComponent } from "./next-committee-meeting-banner";
import { SortableTableComponent } from "../../modules/common/sortable-table/sortable-table.component";
import { SortableTableCellDirective } from "../../modules/common/sortable-table/sortable-table-cell.directive";
import { SortableTableColumn, SortableTableSortState } from "../../modules/common/sortable-table/sortable-table.model";
import { ThumbnailHeadingFrameComponent } from "../../modules/common/thumbnail-heading-frame/thumbnail-heading-frame";
import { LabelledFieldRowComponent } from "../../modules/common/labelled-field-row/labelled-field-row";
import { LabelledFieldComponent } from "../../modules/common/labelled-field-row/labelled-field";
import { AlertPanelComponent } from "../../modules/common/alert-panel/alert-panel";
import { AlertPanelVariant } from "../../models/alert-panel.model";
import { RecipientFieldComponent } from "../../modules/common/recipient-field/recipient-field";
import { CommitteeAddressModeComponent } from "../../modules/common/recipient-field/committee-address-mode";
import { EmailComposerAudienceService } from "../../services/email-composer/email-composer-audience.service";
import { composerCommitteeRecipients } from "../../functions/email-composer";
import { ExternalRecipientService } from "../../services/external-recipient/external-recipient.service";
import { ExternalRecipient } from "../../models/external-recipient.model";
import {
  AddresseeType,
  BrandingMode,
  ComposerExternalRecipient,
  RecipientAddressMode
} from "../../models/email-composer.model";
import { CommitteeDisplayService } from "../committee/committee-display.service";
import { Subscription } from "rxjs";
import {
  DEFAULT_GUEST_INSTRUCTIONS,
  MeetingInviteSection,
  UpcomingBookedMeeting,
  VideoMeetingCancellationPerson,
  VideoMeetingInviteHandoff,
  VideoMeetingInviteMoreAction,
  VideoMeetingInviteRecipient,
  VideoMeetingPlanAction,
  VideoMeetingRsvpPerson,
  VideoMeetingRsvpTableColumn
} from "../../models/video-meeting.model";
import { SectionToggle } from "../../shared/components/section-toggle";
import { SectionToggleTab } from "../../models/section-toggle.model";
import { AdminPath } from "../../models/admin-route-paths.model";
import { videoMeetingCancellationPeople } from "../../functions/video-meeting-cancellation";
import { videoMeetingRsvpLabel, videoMeetingRsvpPeople } from "../../functions/video-meeting-rsvp";
import { ASCENDING, DESCENDING } from "../../models/table-filtering.model";
import { encodedQueryParams, QUERY_DATE, QUERY_ID, QUERY_KEBAB, QUERY_TEXT, queryEnum, QueryParamSpecs } from "../../functions/query-params";
import { sortDirectionFromParam, sortDirectionParam } from "../../functions/sort-direction";
import { StoredValue } from "../../models/ui-actions.model";
import { ButtonDropdownItem } from "../../models/button-dropdown.model";
import { UiActionsService } from "../../services/ui-actions.service";
import { UIDateFormat } from "../../models/date-format.model";
import { suggestedVideoMeetingTitle, videoMeetingDateSlug } from "../../functions/video-meeting-join";
import { meetingInviteBodyMarkdown, personaliseGuestMeetingLinksInHtml } from "../../functions/video-meeting-invite";
import { memberHoldsCommitteeRole } from "../../functions/committee-members";
import { EmailComposerSendService } from "../../services/email-composer/email-composer-send.service";
import { EmailComposerRenderingService } from "../../services/email-composer/email-composer-rendering.service";
import { MailListUpdaterService } from "../../services/mail/mail-list-updater.service";
import { StringUtilsService } from "../../services/string-utils.service";
import { extractErrorMessage } from "../../functions/strings";
import { isString } from "es-toolkit/compat";
import { committeeMeetingAgendaMarkdown, committeeMeetingLocationLine, numberedAgendaItemsFromGenerated, withCommitteeMeetingDateLine, withCommitteeMeetingLink, withCommitteeMeetingLocationLine } from "../../functions/committee-meeting-agenda";
import { storedMeetingVenue, venueMarkdownLink, venueSearchLabel } from "../../functions/venue";

const QUERY_SPECS: QueryParamSpecs = {
  [StoredValue.CALENDAR_DATE]: QUERY_DATE,
  [StoredValue.COMMITTEE_FILE_ID]: QUERY_ID,
  [StoredValue.DOCUMENT]: QUERY_ID,
  [StoredValue.FILE]: QUERY_ID,
  [StoredValue.INVITE_SECTION]: queryEnum(MeetingInviteSection),
  [StoredValue.MEETING_RSVP_SORT]: queryEnum(VideoMeetingRsvpTableColumn),
  [StoredValue.MEETING_RSVP_SORT_ORDER]: QUERY_KEBAB,
  [StoredValue.MEETING_TITLE]: QUERY_TEXT,
  [StoredValue.MEETING_TYPE]: QUERY_TEXT,
  [StoredValue.PLAN_DATE]: QUERY_DATE
};

@Component({
  selector: "app-video-meeting-plan",
  imports: [FormsModule, FontAwesomeModule, WalkProgrammeCalendarComponent, DraggableModalComponent, TimePicker, MailingListRadiosComponent, NextCommitteeMeetingBannerComponent, ThumbnailHeadingFrameComponent, RecipientFieldComponent, CommitteeAddressModeComponent, AlertPanelComponent, LabelledFieldRowComponent, LabelledFieldComponent, ButtonDropdownComponent, SortableTableComponent, SortableTableCellDirective, SectionToggle, VenueAutocompleteComponent],
  styleUrls: ["./video-meeting-plan.sass"],
  template: `
    @if (sendNotice) {
      <app-alert-panel class="mb-3" title="Invite sent" [variant]="AlertPanelVariant.SUCCESS" [icon]="faCircleCheck">
        {{ sendNotice }}
      </app-alert-panel>
    }
    <app-next-committee-meeting-banner (plan)="openBannerMeeting($event)"/>
    <app-walk-programme-calendar [selectMode]="true" [includeCommitteeEvents]="true"
                                 (dateSelected)="onDateSelected($event)"
                                 (committeeEventSelected)="onCommitteeEventSelected($event)"
                                 (committeeEventDeleted)="onCommitteeEventDeleted($event)"/>
    @if (pendingDeleteEntry) {
      <app-draggable-modal [open]="true" [showCloseButton]="false" (closed)="cancelDelete()">
        <span modalTitle>Delete this meeting?</span>
        <div modalBody>
          <app-alert-panel title="This cannot be undone">
            <p class="mb-2"><strong>{{ pendingDeleteEntry.title }}</strong> on
              <strong>{{ pendingDeleteWhen() }}</strong> will be removed from the calendar and the committee documents page.</p>
            @if (cancellationPeople.length > 0) {
              <div class="form-check mb-0">
                <input class="form-check-input" type="checkbox" id="email-invitees" [(ngModel)]="emailInviteesOnDelete">
                <label class="form-check-label" for="email-invitees">Also email the cancellation to the people who were invited</label>
              </div>
              @if (emailInviteesOnDelete) {
                <ul class="cancellation-people">
                  @for (person of cancellationPeople; track person.key) {
                    <li>{{ person.name }}</li>
                  }
                </ul>
              }
            }
          </app-alert-panel>
          @if (deleteError) {
            <app-alert-panel class="mt-3" title="Meeting not deleted" [variant]="AlertPanelVariant.DANGER">
              {{ deleteError }}
            </app-alert-panel>
          }
        </div>
        <button modalFooter type="button" class="btn btn-quiet btn-sm" [disabled]="working" (click)="cancelDelete()">
          Cancel
        </button>
        <button modalFooter type="button" class="btn btn-danger btn-sm" [disabled]="working" (click)="confirmDelete()">
          <fa-icon [icon]="deleteWorking() ? faSpinner : faTrash" [animation]="deleteWorking() ? 'spin' : null" class="me-2"/>
          {{ deleteWorking() ? workingMessage : "Delete meeting" }}
        </button>
      </app-draggable-modal>
    }

    @if (showInvite) {
    <app-draggable-modal [open]="true" [showCloseButton]="false" (closed)="cancel()">
      <span modalTitle>{{ isEditing() ? "Edit meeting" : "New meeting invite" }}</span>
      <div modalBody>
        <p class="fw-bold">{{ selectedDateLabel }}</p>
        <div class="mb-3">
          <app-section-toggle fullWidth stackOnMobile
                              [tabs]="inviteSectionTabs()"
                              [selectedTab]="effectiveInviteSection()"
                              [queryParamKey]="StoredValue.INVITE_SECTION"
                              (selectedTabChange)="inviteSection = $event"/>
        </div>

        @if (showingInviteSection(MeetingInviteSection.DETAILS) && meetingTypes.length) {
          <app-thumbnail-heading-frame heading="Meeting type" [compact]="true">
            @for (type of meetingTypes; track type.description) {
              <div class="form-check">
                <input class="form-check-input" type="radio" name="plan-type" [id]="'plan-type-' + type.description"
                       [checked]="meetingType === type.description" (change)="onMeetingTypeChange(type.description)">
                <label class="form-check-label" [for]="'plan-type-' + type.description">{{ type.description }}</label>
              </div>
            }
            @if (selectedAgendaFileType() && !isEditing()) {
              <div class="form-check mt-1">
                <input class="form-check-input" type="checkbox" id="plan-generate-agenda"
                       [(ngModel)]="generateAgenda" [ngModelOptions]="{standalone: true}">
                <label class="form-check-label" for="plan-generate-agenda">Generate draft agenda</label>
              </div>
            }
            @if (selectedAgendaFileType()) {
              <div class="form-check mt-1">
                <input class="form-check-input" type="checkbox" id="plan-include-agenda"
                       [(ngModel)]="includeAgendaInInvite" [ngModelOptions]="{standalone: true}">
                <label class="form-check-label" for="plan-include-agenda">Include agenda items in the invite</label>
              </div>
            }
          </app-thumbnail-heading-frame>
        }

        @if (showingInviteSection(MeetingInviteSection.DETAILS)) {
        <app-thumbnail-heading-frame heading="Meeting details" [compact]="true">
          <div class="mb-2">
            <div class="form-check form-check-inline">
              <input class="form-check-input" type="radio" name="plan-format" id="plan-format-in-person"
                     [checked]="format === CommitteeMeetingFormat.IN_PERSON" (change)="format = CommitteeMeetingFormat.IN_PERSON">
              <label class="form-check-label" for="plan-format-in-person">In person</label>
            </div>
            <div class="form-check form-check-inline">
              <input class="form-check-input" type="radio" name="plan-format" id="plan-format-online"
                     [checked]="format === CommitteeMeetingFormat.ONLINE" (change)="format = CommitteeMeetingFormat.ONLINE">
              <label class="form-check-label" for="plan-format-online">Online</label>
            </div>
            <div class="form-check form-check-inline">
              <input class="form-check-input" type="radio" name="plan-format" id="plan-format-hybrid"
                     [checked]="format === CommitteeMeetingFormat.HYBRID" (change)="format = CommitteeMeetingFormat.HYBRID">
              <label class="form-check-label" for="plan-format-hybrid">Hybrid</label>
            </div>
          </div>
          <app-labelled-field-row>
            <app-labelled-field label="Time" controlId="plan-time">
              <div app-time-picker id="plan-time"
                   [value]="startDateTime" (timeChange)="onTimeChange($event)"></div>
            </app-labelled-field>
            <app-labelled-field label="Meeting title" controlId="plan-title" [grow]="true">
              <input id="plan-title" class="form-control input-sm flex-grow-1" [(ngModel)]="title"
                     placeholder="e.g. Committee meeting">
            </app-labelled-field>
          </app-labelled-field-row>
          <div class="mt-2">
            <label for="plan-invite-note">Invite note (optional)</label>
            <textarea id="plan-invite-note" class="form-control" rows="2" [(ngModel)]="inviteNote"
                      placeholder="A short note for the invite, if the title is not enough"></textarea>
          </div>
          @if (hasVenue()) {
            <div class="mt-2">
              <label for="plan-location">Location</label>
              <app-venue-autocomplete id="plan-location"
                                      placeholder="Village hall, postcode or place"
                                      [initialVenue]="meetingVenue"
                                      (venueSelected)="onMeetingVenueSelected($event)"/>
            </div>
          }
          @if (isOnline()) {
            <p class="small text-muted mb-0 mt-2">A video link is created and added to the {{ selectedAgendaFileType() ? "agenda and invite" : "invite" }}.</p>
          }
        </app-thumbnail-heading-frame>
        }

        @if (showingInviteSection(MeetingInviteSection.PEOPLE)) {
        <app-thumbnail-heading-frame heading="Include a list (optional)" [compact]="true">
          <app-mailing-list-radios
            [lists]="lists"
            [members]="members"
            groupName="plan-list"
            idPrefix="plan-list"
            [selectedId]="selectedListId"
            noneLabel="No list"
            (selectedIdChange)="onSelectedListIdChange($event)"/>
          @if (committeeRoleSendOffered()) {
            <app-committee-address-mode inputId="plan-send-to-role-addresses" [mode]="sendToRoleAddressesMode()"
                                        help="Everyone on this invite is a committee member. Leave this off to use their personal addresses. Turn it on to use each person's committee role address instead."
                                        (modeChange)="onSendToRoleAddressesChange($event)"/>
          }
        </app-thumbnail-heading-frame>
        <app-thumbnail-heading-frame heading="Specific members (optional)" [compact]="true">
          <app-recipient-field [to]="guestRecipientsField" (toChange)="onGuestRecipientsChange($event)"
                               [savedRecipients]="previousRecipients" [members]="members" [memberSearch]="memberSearch"
                               [committeeAddresses]="committeeAddresses" [plain]="true"/>
        </app-thumbnail-heading-frame>
        }
        @if (showingInviteSection(MeetingInviteSection.REPLIES) && isEditing() && rsvpPeople().length) {
          <app-thumbnail-heading-frame heading="Replies" [compact]="true">
            <app-sortable-table
              [columns]="rsvpColumns"
              [rows]="rsvpPeople()"
              [defaultSortKey]="rsvpSortKey"
              [defaultSortDirection]="rsvpSortDirection"
              [trackBy]="trackRsvpPerson"
              emptyMessage="No invitations sent yet"
              (sortChange)="onRsvpSortChange($event)">
              <ng-template [appSortableTableCell]="VideoMeetingRsvpTableColumn.NAME" let-row>{{ row.name }}</ng-template>
              <ng-template [appSortableTableCell]="VideoMeetingRsvpTableColumn.EMAIL" let-row>{{ row.email }}</ng-template>
              <ng-template [appSortableTableCell]="VideoMeetingRsvpTableColumn.REPLY" let-row>{{ rsvpLabel(row.status) }}</ng-template>
            </app-sortable-table>
          </app-thumbnail-heading-frame>
        }
        @if (existingLoadError) {
          <app-alert-panel class="mt-3" title="Could not load this meeting" [variant]="AlertPanelVariant.DANGER">
            {{ existingLoadError }}
          </app-alert-panel>
        }
        @if (sendError) {
          <app-alert-panel class="mt-3" [title]="isEditing() ? 'Meeting not saved' : 'Invite not sent'">
            {{ sendError }}
          </app-alert-panel>
        }
        @if (editingCreatedByName) {
          <p class="small text-muted mb-0 mt-2">Planned by {{ editingCreatedByName }}</p>
        }
      </div>
      <button modalFooter type="button" class="btn btn-quiet btn-sm" [disabled]="working" (click)="cancel()">
        Close
      </button>
      <app-button-dropdown modalFooter compact dropup label="More actions" [icon]="faEllipsis"
                          buttonClass="btn btn-quiet btn-sm"
                          [class.d-none]="!isEditing()"
                          [disabled]="working"
                          [items]="moreActionItems()"
                          (itemSelect)="onMoreAction($event)"/>
      <button modalFooter type="button" class="btn btn-primary btn-sm" [class.d-none]="!isEditing()"
              [disabled]="working || !existingReady" (click)="saveChanges()">
        <fa-icon [icon]="saveWorking() ? faSpinner : faFloppyDisk" [animation]="saveWorking() ? 'spin' : null" class="me-2"/>
        {{ saveWorking() ? workingMessage : "Save changes" }}
      </button>
      <button modalFooter type="button" class="btn btn-quiet btn-sm" [class.d-none]="!confirmingSend"
              [disabled]="working" (click)="cancelSend()">Cancel</button>
      <button modalFooter type="button" class="btn btn-sunset btn-sm" [class.d-none]="!confirmingSend"
              [disabled]="working" (click)="sendNow()">
        <fa-icon [icon]="sendWorking() ? faSpinner : faPaperPlane" [animation]="sendWorking() ? 'spin' : null" class="me-2"/>
        {{ sendWorking() ? workingMessage : "Confirm send" }}
      </button>
      <button modalFooter type="button" class="btn btn-primary btn-sm" [class.d-none]="confirmingSend"
              [disabled]="working || !canSendNow()" (click)="requestSend()">
        <fa-icon [icon]="faPaperPlane" class="me-2"/>
        Send now
      </button>
    </app-draggable-modal>
    }`
})
export class VideoMeetingPlanComponent implements OnInit, AfterViewInit, OnDestroy {

  @ViewChild(WalkProgrammeCalendarComponent) calendar: WalkProgrammeCalendarComponent;
  @ViewChild(NextCommitteeMeetingBannerComponent) banner: NextCommitteeMeetingBannerComponent;
  @ViewChild(TimePicker) timePicker: TimePicker;

  private logger: Logger = inject(LoggerFactory).createLogger("VideoMeetingPlanComponent", NgxLoggerLevel.ERROR);
  private router = inject(Router);
  private activatedRoute = inject(ActivatedRoute);
  private dateUtils = inject(DateUtilsService);
  private uiActions = inject(UiActionsService);
  private videoMeetingsService = inject(VideoMeetingsService);
  private memberLoginService = inject(MemberLoginService);
  private mailMessagingService = inject(MailMessagingService);
  private memberService = inject(MemberService);
  private aiService = inject(AiService);
  private committeeConfigService = inject(CommitteeConfigService);
  private committeeFileService = inject(CommitteeFileService);
  private committeeDisplayService = inject(CommitteeDisplayService);
  private documentConversionService = inject(DocumentConversionService);
  private externalRecipientService = inject(ExternalRecipientService);
  private sendService = inject(EmailComposerSendService);
  private rendering = inject(EmailComposerRenderingService);
  private mailListUpdaterService = inject(MailListUpdaterService);
  private stringUtils = inject(StringUtilsService);
  private audienceService = inject(EmailComposerAudienceService);
  protected committeeAddresses: ComposerExternalRecipient[] = [];
  protected readonly memberSearch = (search: string): Promise<ComposerExternalRecipient[]> => this.audienceService.searchRecipients(search);
  private subscriptions: Subscription[] = [];
  private guestInstructions = DEFAULT_GUEST_INSTRUCTIONS;

  showInvite = false;
  confirmingSend = false;
  existingLoadError: string | null = null;
  existingReady = true;
  editingCreatedByName: string | null = null;
  editingCommitteePath: string | null = null;
  editingMeetingRoom: string | null = null;
  pendingDeleteEntry: CalendarEntry | null = null;
  emailInviteesOnDelete = false;
  cancellationPeople: VideoMeetingCancellationPerson[] = [];
  selectedDate: number;
  selectedDateLabel = "";
  startDateTime: string;
  title = "";
  inviteNote = "";
  format: CommitteeMeetingFormat = CommitteeMeetingFormat.IN_PERSON;
  location = "";
  meetingVenue: Venue | null = null;
  guestRecipientsField: ComposerExternalRecipient[] = [];
  lists: ListInfo[] = [];
  selectedListId: number | null = null;
  sendToRoleAddresses = false;
  members: Member[] = [];
  previousRecipients: ExternalRecipient[] = [];
  meetingTypes: CommitteeMeetingType[] = [];
  meetingType: string | null = null;
  generateAgenda = true;
  includeAgendaInInvite = true;
  working = false;
  workingAction: VideoMeetingPlanAction | null = null;
  workingMessage = "Working…";
  sendNotice: string | null = null;
  sendError: string | null = null;
  deleteError: string | null = null;
  inviteSection: MeetingInviteSection = MeetingInviteSection.DETAILS;

  private generatedTitle = "";
  private sendToRoleAddressesTouched = false;
  private committeeRoles: CommitteeMember[] = [];
  private fileTypes: CommitteeFileType[] = [];
  private aiConnected = false;
  private applyingInviteQuery = false;

  private editingFile: CommitteeFile | null = null;
  private editingCommitteeSlug: string | null = null;
  private editingComposedDocument = false;
  private loadingEntryId: string | null = null;

  protected readonly faCircleCheck = faCircleCheck;
  protected readonly faEllipsis = faEllipsis;
  protected readonly faFileLines = faFileLines;
  protected readonly faFloppyDisk = faFloppyDisk;
  protected readonly faPaperPlane = faPaperPlane;
  protected readonly faRightToBracket = faRightToBracket;
  protected readonly faSpinner = faSpinner;
  protected readonly faTrash = faTrash;
  protected readonly AlertPanelVariant = AlertPanelVariant;
  protected readonly CommitteeMeetingFormat = CommitteeMeetingFormat;
  protected readonly MeetingInviteSection = MeetingInviteSection;
  protected readonly StoredValue = StoredValue;
  protected readonly VideoMeetingRsvpTableColumn = VideoMeetingRsvpTableColumn;
  protected readonly rsvpColumns: SortableTableColumn<VideoMeetingRsvpPerson>[] = [
    {key: VideoMeetingRsvpTableColumn.NAME, label: "Name", sortKey: VideoMeetingRsvpTableColumn.NAME, cellGetter: row => row.name},
    {key: VideoMeetingRsvpTableColumn.EMAIL, label: "Email", sortKey: VideoMeetingRsvpTableColumn.EMAIL, cellGetter: row => row.email},
    {key: VideoMeetingRsvpTableColumn.REPLY, label: "Reply", sortKey: VideoMeetingRsvpTableColumn.REPLY, cellGetter: row => this.rsvpLabel(row.status)}
  ];
  rsvpSortKey: string = VideoMeetingRsvpTableColumn.NAME;
  rsvpSortDirection = ASCENDING;

  isOnline(): boolean {
    return meetingIsOnline(this.format);
  }

  hasVenue(): boolean {
    return meetingHasVenue(this.format);
  }

  async ngOnInit(): Promise<void> {
    this.videoMeetingsService.config()
      .then(config => this.guestInstructions = config?.guestInstructions || DEFAULT_GUEST_INSTRUCTIONS)
      .catch(() => this.guestInstructions = DEFAULT_GUEST_INSTRUCTIONS);
    this.applyInviteSectionFromUrl();
    this.subscriptions.push(this.activatedRoute.queryParams.subscribe(() => {
      this.applyInviteQuery();
    }));
    this.applyRsvpSortFromUrl(
      this.uiActions.queryValue(StoredValue.MEETING_RSVP_SORT, QUERY_SPECS[StoredValue.MEETING_RSVP_SORT]),
      this.uiActions.queryValue(StoredValue.MEETING_RSVP_SORT_ORDER, QUERY_SPECS[StoredValue.MEETING_RSVP_SORT_ORDER])
    );
    this.applyMailLists(this.mailMessagingService.currentConfig());
    this.subscriptions.push(this.mailMessagingService.events().subscribe(config => {
      this.applyMailLists(config);
    }));
    this.subscriptions.push(this.committeeConfigService.committeeConfigEvents().subscribe(committeeConfig => {
      this.fileTypes = committeeConfig?.fileTypes ?? [];
      this.committeeRoles = committeeConfig?.roles ?? [];
      this.committeeAddresses = composerCommitteeRecipients(this.committeeRoles);
      this.meetingTypes = committeeConfig?.meetingTypes ?? [];
      this.meetingType = this.knownMeetingType(this.meetingType);
      if (!this.sendToRoleAddressesTouched) {
        this.sendToRoleAddresses = this.committeeRoleSendOffered();
      }
      if (!this.meetingType && this.meetingTypes.length) {
        this.meetingType = this.defaultMeetingType();
        if (this.selectedDateLabel) {
          this.applySuggestedTitle();
        }
      }
    }));
    try {
      this.members = await this.memberService.privilegedFields(this.memberService.filterFor.GROUP_MEMBERS);
    } catch (error) {
      this.logger.error("failed to load members for list preview", error);
    }
    try {
      this.previousRecipients = await this.externalRecipientService.list();
    } catch (error) {
      this.logger.error("failed to load previous guest recipients", error);
    }
    try {
      this.aiConnected = (await this.aiService.status())?.connected === true;
    } catch (error) {
      this.aiConnected = false;
    }
  }

  ngAfterViewInit(): void {
    this.applyInviteQuery();
  }

  ngOnDestroy(): void {
    this.subscriptions.forEach(subscription => subscription.unsubscribe());
  }

  onDateSelected(value: number): void {
    this.openNewInvite(value, true);
  }

  onCommitteeEventSelected(entry: CalendarEntry): void {
    this.openExistingInvite(entry, true);
  }

  onTimeChange(isoDateTime: string): void {
    if (isString(isoDateTime)) {
      this.startDateTime = isoDateTime;
    }
  }

  onCommitteeEventDeleted(entry: CalendarEntry): void {
    this.closeInvite();
    this.clearEditing();
    this.pendingDeleteEntry = entry;
    this.emailInviteesOnDelete = false;
    this.cancellationPeople = [];
    this.deleteError = null;
    void this.loadCancellationPeople(entry);
  }

  pendingDeleteWhen(): string {
    return this.pendingDeleteEntry ? this.dateUtils.asString(this.pendingDeleteEntry.dateValue, null, UIDateFormat.DISPLAY_DATE_AT_TIME) : "";
  }

  cancelDelete(): void {
    this.pendingDeleteEntry = null;
    this.emailInviteesOnDelete = false;
    this.cancellationPeople = [];
    this.deleteError = null;
  }

  async confirmDelete(): Promise<void> {
    const entry = this.pendingDeleteEntry;
    const committeeFileId = entry?.id;
    if (committeeFileId) {
      this.working = true;
      this.workingAction = VideoMeetingPlanAction.DELETE;
      this.workingMessage = "Deleting meeting…";
      this.deleteError = null;
      try {
        const file = await this.committeeFileService.getById(committeeFileId).catch((error): CommitteeFile | null => {
          this.logger.error("no committee file for calendar entry", error);
          return null;
        });
        if (this.emailInviteesOnDelete && file) {
          await this.sendCancellation(file);
        }
        if (file) {
          await this.committeeFileService.removeFromCommitteeDocumentsPage(file);
          await this.committeeFileService.delete(file);
        }
        await this.calendar?.reloadEntries();
        await this.banner?.reload();
        this.pendingDeleteEntry = null;
        this.emailInviteesOnDelete = false;
        this.cancellationPeople = [];
      } catch (error) {
        this.logger.error("failed to delete committee event", error);
        this.deleteError = extractErrorMessage(error) || "The meeting could not be deleted.";
      } finally {
        this.working = false;
        this.workingAction = null;
        this.workingMessage = "";
      }
    } else {
      this.pendingDeleteEntry = null;
      this.emailInviteesOnDelete = false;
      this.cancellationPeople = [];
    }
  }

  private async loadCancellationPeople(entry: CalendarEntry): Promise<void> {
    try {
      if (!this.members.length) {
        this.members = await this.memberService.privilegedFields(this.memberService.filterFor.GROUP_MEMBERS);
      }
      const file = await this.committeeFileService.getById(entry.id).catch((): CommitteeFile | null => null);
      if (this.pendingDeleteEntry?.id === entry.id) {
        this.cancellationPeople = file ? this.peopleWhoWouldReceiveCancellation(file) : [];
      }
    } catch (error) {
      this.logger.error("failed to load meeting invitees for cancellation", error);
      if (this.pendingDeleteEntry?.id === entry.id) {
        this.cancellationPeople = [];
      }
    }
  }

  private peopleWhoWouldReceiveCancellation(file: CommitteeFile): VideoMeetingCancellationPerson[] {
    const listMembers = file.meeting?.invitedListId == null
      ? []
      : this.mailListUpdaterService.subscribedMembers(this.members, file.meeting.invitedListId);
    return videoMeetingCancellationPeople(listMembers, file.meeting?.invitedRecipients || []);
  }

  private async sendCancellation(file: CommitteeFile): Promise<void> {
    const role = this.senderRole();
    const people = this.peopleWhoWouldReceiveCancellation(file);
    const memberIds = people.map(person => person.memberId).filter((id): id is string => !!id);
    const externalRecipients = people
      .filter(person => !person.memberId)
      .map(person => ({
        email: person.email,
        name: person.name
      }));
    if (role && people.length > 0) {
      const meetingTitle = file.document?.title || file.meeting?.title || "Committee meeting";
      const timeLabel = this.dateUtils.asString(file.eventDate, null, UIDateFormat.RAMBLERS_TIME);
      const dateLabel = this.dateUtils.asString(file.eventDate, null, UIDateFormat.DISPLAY_DATE_NO_DAY);
      const body = `The meeting "${meetingTitle}" on ${dateLabel} at ${timeLabel} has been cancelled.\n\n`
        + `Apologies for any inconvenience.`;
      const htmlBody = this.rendering.markdownToHtml(body);
      const start = await this.sendService.startBatch({
        bannerId: null,
        subject: `Cancelled: ${meetingTitle}`,
        addresseeType: AddresseeType.NONE,
        signoffRoles: [],
        htmlBody,
        htmlBodyTop: htmlBody,
        htmlBodyBottom: "",
        memberIds,
        externalRecipients,
        attachments: [],
        brandingMode: BrandingMode.UNBRANDED,
        unbrandedSenderRoleType: role.type
      });
      this.sendNotice = `A cancellation has been sent to ${this.stringUtils.pluraliseWithCount(start.totalRecipients, "recipient")}.`;
    }
  }

  onMeetingTypeChange(meetingType: string): void {
    this.meetingType = meetingType;
    this.applySuggestedTitle();
  }

  selectedAgendaFileType(): string | null {
    return this.meetingTypes.find(type => type.description === this.meetingType)?.agendaFileType || null;
  }

  private agendaGenerated(): boolean {
    return !!this.selectedAgendaFileType() && this.generateAgenda;
  }

  private agendaIncludedInInvite(): boolean {
    return !!this.selectedAgendaFileType() && this.includeAgendaInInvite;
  }

  private defaultMeetingType(): string | null {
    return this.meetingTypes.find(type => /committee meeting/i.test(type.description))?.description
      || this.meetingTypes[0]?.description
      || null;
  }

  private meetingKind(): string {
    return this.meetingType || "Committee meeting";
  }

  private agendaLocationLine(venue: string): string {
    return committeeMeetingLocationLine(this.format, venueMarkdownLink(this.meetingVenue, venue));
  }

  onMeetingVenueSelected(venue: VenueWithUsageStats | null): void {
    this.meetingVenue = storedMeetingVenue(venue);
    this.location = venueSearchLabel(this.meetingVenue);
  }

  private suggestedTitle(): string {
    return suggestedVideoMeetingTitle(this.meetingKind(), this.selectedDateLabel);
  }

  private applySuggestedTitle(): void {
    const suggested = this.suggestedTitle();
    if (!this.title.trim() || this.title === this.generatedTitle) {
      this.title = suggested;
    }
    this.generatedTitle = suggested;
  }

  openBannerMeeting(meeting: UpcomingBookedMeeting): void {
    const dateValue = this.dateUtils.asValueNoTime(meeting.startTime);
    this.calendar?.showDate(dateValue);
    if (meeting.committeeFileId) {
      this.openExistingInvite({
        id: meeting.committeeFileId,
        title: meeting.title || "",
        isGroupEvent: false,
        isCommitteeEvent: true,
        colour: "",
        time: "",
        dateValue
      }, true);
    } else {
      this.openNewInvite(dateValue, true);
      if (meeting.title) {
        this.meetingType = meeting.title;
      }
    }
  }

  cancel(): void {
    this.closeInvite();
  }

  private inviteSectionValues(): string[] {
    return [
      MeetingInviteSection.ALL,
      MeetingInviteSection.DETAILS,
      MeetingInviteSection.PEOPLE,
      MeetingInviteSection.REPLIES
    ];
  }

  private applyInviteSectionFromUrl(): void {
    const requested = this.uiActions.queryValue(StoredValue.INVITE_SECTION, QUERY_SPECS[StoredValue.INVITE_SECTION]);
    const matched = this.inviteSectionValues().find(section => section === requested);
    if (matched) {
      this.inviteSection = matched as MeetingInviteSection;
    }
  }

  private applyInviteQuery(): void {
    if (!this.applyingInviteQuery) {
    this.applyInviteSectionFromUrl();
    const planDate = this.uiActions.queryValue(StoredValue.PLAN_DATE, QUERY_SPECS[StoredValue.PLAN_DATE]);
    if (!planDate) {
      if (this.showInvite) {
        this.showInvite = false;
        this.clearEditing();
      }
    } else {
      const dateValue = this.dateUtils.asValueNoTime(Number(planDate));
      const committeeFileId = this.uiActions.queryValue(StoredValue.COMMITTEE_FILE_ID, QUERY_SPECS[StoredValue.COMMITTEE_FILE_ID]);
      const meetingType = this.knownMeetingType(this.uiActions.queryValue(StoredValue.MEETING_TYPE, QUERY_SPECS[StoredValue.MEETING_TYPE]));
      this.calendar?.showDate(dateValue);
      if (committeeFileId) {
        if (this.loadingEntryId !== committeeFileId && this.editingFile?.id !== committeeFileId) {
          this.openExistingInvite({
            id: committeeFileId,
            title: meetingType || "",
            isGroupEvent: false,
            isCommitteeEvent: true,
            colour: "",
            time: "",
            dateValue
          }, false);
        } else if (!this.showInvite) {
          this.showInvite = true;
        }
      } else if (!this.showInvite || this.isEditing() || this.selectedDate !== dateValue) {
        this.openNewInvite(dateValue, false);
        if (meetingType) {
          this.meetingType = meetingType;
        }
      }
    }
    }
  }

  private openNewInvite(value: number, writeUrl: boolean): void {
    this.clearEditing();
    this.generateAgenda = true;
    this.includeAgendaInInvite = true;
    this.sendToRoleAddressesTouched = false;
    this.sendToRoleAddresses = false;
    this.format = CommitteeMeetingFormat.IN_PERSON;
    this.location = "";
    this.meetingVenue = null;
    this.selectedDate = value;
    this.selectedDateLabel = this.dateUtils.asString(value, null, UIDateFormat.DISPLAY_DATE_NO_COMMA);
    this.startDateTime = this.dateUtils.isoDateTime(this.dateUtils.asDateTime(value).plus({hours: 19}).toMillis());
    this.title = this.suggestedTitle();
    this.generatedTitle = this.title;
    this.inviteNote = "";
    this.sendError = null;
    this.applyMailLists(this.mailMessagingService.currentConfig());
    void this.mailMessagingService.refreshBrevoLists();
    this.showInvite = true;
    if (writeUrl) {
      this.writeInviteUrl();
    }
  }

  private openExistingInvite(entry: CalendarEntry, writeUrl: boolean): void {
    this.pendingDeleteEntry = null;
    this.existingLoadError = null;
    this.confirmingSend = false;
    this.generateAgenda = false;
    this.existingReady = false;
    this.loadingEntryId = entry.id;
    this.applyCalendarEntryToForm(entry);
    this.showInvite = true;
    void this.loadExistingMeetingIntoForm(entry);
    if (writeUrl) {
      this.writeInviteUrl();
    }
  }

  private closeInvite(): void {
    this.showInvite = false;
    this.clearEditing();
    this.generateAgenda = true;
    this.includeAgendaInInvite = true;
    this.clearInviteQuery();
  }

  private writeInviteUrl(): void {
    const date = this.selectedDate ? this.dateUtils.yearMonthDayWithDashes(this.selectedDate) : null;
    this.applyingInviteQuery = true;
    void this.uiActions.updateQueryValues({
      [StoredValue.PLAN_DATE]: date,
      [StoredValue.CALENDAR_DATE]: date,
      [StoredValue.MEETING_TYPE]: this.meetingType || this.title || null,
      [StoredValue.COMMITTEE_FILE_ID]: this.editingFile?.id || this.loadingEntryId || null
    }, QUERY_SPECS).finally(() => {
      this.applyingInviteQuery = false;
    });
  }

  private clearInviteQuery(): void {
    this.applyingInviteQuery = true;
    void this.uiActions.updateQueryValues({
      [StoredValue.PLAN_DATE]: null,
      [StoredValue.MEETING_TYPE]: null,
      [StoredValue.COMMITTEE_FILE_ID]: null,
      [StoredValue.INVITE_SECTION]: null
    }, QUERY_SPECS).finally(() => {
      this.applyingInviteQuery = false;
    });
  }

  isEditing(): boolean {
    return !!(this.editingFile || this.loadingEntryId);
  }

  moreActionItems(): ButtonDropdownItem[] {
    return [
      {
        id: VideoMeetingInviteMoreAction.JOIN,
        label: "Join",
        icon: this.faRightToBracket,
        hidden: !this.editingMeetingRoom
      },
      {
        id: VideoMeetingInviteMoreAction.COMMITTEE_PAGE,
        label: "Committee page",
        icon: this.faFileLines,
        hidden: !this.editingCommitteePath,
        routerLink: this.editingCommitteePath ? "/" + this.editingCommitteePath : null,
        queryParams: this.existingCommitteeQuery()
      },
      {
        id: VideoMeetingInviteMoreAction.DELETE,
        label: "Delete meeting",
        icon: this.faTrash,
        danger: true
      }
    ];
  }

  onMoreAction(actionId: string): void {
    if (actionId === VideoMeetingInviteMoreAction.JOIN) {
      this.joinFromInvite();
    } else if (actionId === VideoMeetingInviteMoreAction.DELETE) {
      this.deleteFromInvite();
    }
  }

  existingCommitteeQuery(): Params {
    if (!this.editingCommitteeSlug) {
      return {};
    } else if (this.editingComposedDocument) {
      return encodedQueryParams({[StoredValue.DOCUMENT]: this.editingCommitteeSlug}, QUERY_SPECS);
    } else {
      return encodedQueryParams({[StoredValue.FILE]: this.editingCommitteeSlug}, QUERY_SPECS);
    }
  }

  deleteFromInvite(): void {
    const committeeFileId = this.editingFile?.id;
    const title = this.title;
    const startTime = this.editingFile?.eventDate || this.startTimeValue();
    this.cancel();
    if (committeeFileId) {
      this.onCommitteeEventDeleted({
        id: committeeFileId,
        title,
        isGroupEvent: false,
        isCommitteeEvent: true,
        colour: "",
        time: "",
        dateValue: startTime
      });
    }
  }

  joinFromInvite(): void {
    if (this.editingMeetingRoom) {
      this.router.navigate(["/" + AdminPath.MEETING_ROOM, this.editingMeetingRoom], {
        queryParams: encodedQueryParams({[StoredValue.MEETING_TITLE]: this.title}, QUERY_SPECS)
      });
    }
  }

  private clearEditing(): void {
    this.confirmingSend = false;
    this.editingFile = null;
    this.editingCreatedByName = null;
    this.editingCommitteePath = null;
    this.editingCommitteeSlug = null;
    this.editingComposedDocument = false;
    this.editingMeetingRoom = null;
    this.loadingEntryId = null;
    this.existingLoadError = null;
    this.existingReady = true;
  }

  private applyCalendarEntryToForm(entry: CalendarEntry): void {
    this.selectedDate = this.dateUtils.asValueNoTime(entry.dateValue);
    this.selectedDateLabel = this.dateUtils.asString(entry.dateValue, null, UIDateFormat.DISPLAY_DATE_NO_COMMA);
    this.startDateTime = this.dateUtils.isoDateTime(entry.dateValue);
    this.title = entry.title;
    this.generatedTitle = this.title;
    this.inviteNote = "";
    this.selectedListId = null;
    this.sendToRoleAddressesTouched = false;
    this.sendToRoleAddresses = false;
    this.guestRecipientsField = [];
    this.sendError = null;
    this.location = "";
    this.meetingVenue = null;
    this.applyMailLists(this.mailMessagingService.currentConfig());
  }

  private knownMeetingType(value: string | null): string | null {
    return this.meetingTypes.find(type => type.description?.toLowerCase() === value?.toLowerCase())?.description ?? value;
  }

  private meetingTypeFromFile(file: CommitteeFile | null): string | null {
    const matched = this.meetingTypes.find(type => type.agendaFileType === file?.fileType || type.minutesFileType === file?.fileType);
    if (matched) {
      return matched.description;
    } else if (file?.fileType === OTHER_MEETING_CATEGORY) {
      return OTHER_MEETING_CATEGORY;
    } else {
      return null;
    }
  }

  private async loadExistingMeetingIntoForm(entry: CalendarEntry): Promise<void> {
    try {
      if (!this.members.length) {
        this.members = await this.memberService.privilegedFields(this.memberService.filterFor.GROUP_MEMBERS);
      }
      const file = await this.committeeFileService.getById(entry.id).catch((error): CommitteeFile | null => {
        this.logger.error("failed to load committee file for meeting", error);
        return null;
      });
      if (this.loadingEntryId === entry.id && this.showInvite) {
        const meeting = file?.meeting;
        const start = file?.eventDate || entry.dateValue;
        this.editingFile = file;
        this.editingCreatedByName = meeting?.createdByName || null;
        this.editingMeetingRoom = meeting?.room || null;
        this.selectedDate = this.dateUtils.asValueNoTime(start);
        this.selectedDateLabel = this.dateUtils.asString(start, null, UIDateFormat.DISPLAY_DATE_NO_COMMA);
        this.startDateTime = this.dateUtils.isoDateTime(start);
        this.title = file?.document?.title || meeting?.title || entry.title;
        this.generatedTitle = this.title;
        this.inviteNote = meeting?.inviteNote || "";
        this.meetingType = this.meetingTypeFromFile(file) || this.meetingType;
        this.format = meeting?.format || CommitteeMeetingFormat.IN_PERSON;
        this.meetingVenue = meeting?.venue || (meeting?.location ? {name: meeting.location} : null);
        this.location = venueSearchLabel(this.meetingVenue) || meeting?.location || "";
        this.selectedListId = meeting?.invitedListId ?? null;
        this.sendToRoleAddressesTouched = meeting?.useCommitteeRoleAddresses != null;
        this.sendToRoleAddresses = meeting?.useCommitteeRoleAddresses ?? this.committeeRoleSendOffered();
        this.guestRecipientsField = (meeting?.invitedRecipients || []).map(recipient => ({
          email: recipient.email,
          name: recipient.name
        }));
        this.editingCommitteePath = file ? await this.committeeFileService.documentsPagePathFor(file) : null;
        this.editingCommitteeSlug = file ? await this.committeeDisplayService.committeeFileSlugWhenReady(file) : null;
        this.editingComposedDocument = !!(file && this.committeeDisplayService.isComposedDocument(file));
        this.existingReady = true;
      }
    } catch (error) {
      this.logger.error("failed to load existing meeting", error);
      if (this.loadingEntryId === entry.id) {
        this.existingLoadError = extractErrorMessage(error) || "This meeting could not be loaded.";
        this.existingReady = true;
      }
    }
  }

  private guestRecipients(): VideoMeetingInviteRecipient[] {
    return this.guestRecipientsField.map(recipient => ({email: recipient.email, name: recipient.name}));
  }

  inviteSectionTabs(): SectionToggleTab[] {
    const tabs: SectionToggleTab[] = [
      {value: MeetingInviteSection.DETAILS, label: "Meeting"},
      {value: MeetingInviteSection.PEOPLE, label: "People"}
    ];
    if (this.repliesTabVisible()) {
      tabs.push({value: MeetingInviteSection.REPLIES, label: "Replies"});
    }
    tabs.push({value: MeetingInviteSection.ALL, label: "All"});
    return tabs;
  }

  repliesTabVisible(): boolean {
    return this.isEditing() && this.rsvpPeople().length > 0;
  }

  effectiveInviteSection(): MeetingInviteSection {
    if (this.inviteSection === MeetingInviteSection.REPLIES && !this.repliesTabVisible()) {
      return MeetingInviteSection.DETAILS;
    } else {
      return this.inviteSection;
    }
  }

  showingInviteSection(section: MeetingInviteSection): boolean {
    const current = this.effectiveInviteSection();
    return current === MeetingInviteSection.ALL || current === section;
  }

  rsvpPeople(): VideoMeetingRsvpPerson[] {
    const listMembers = this.selectedListId === null
      ? []
      : this.mailListUpdaterService.subscribedMembers(this.members, this.selectedListId);
    return videoMeetingRsvpPeople(listMembers, this.guestRecipients(), this.editingFile?.meeting?.rsvps || []);
  }

  rsvpLabel(status: VideoMeetingRsvpPerson["status"]): string {
    return videoMeetingRsvpLabel(status);
  }

  trackRsvpPerson(_index: number, person: VideoMeetingRsvpPerson): string {
    return person.key;
  }

  onRsvpSortChange(state: SortableTableSortState): void {
    this.rsvpSortKey = state.key || VideoMeetingRsvpTableColumn.NAME;
    this.rsvpSortDirection = state.direction === DESCENDING ? DESCENDING : ASCENDING;
    this.uiActions.updateQueryValues({
      [StoredValue.MEETING_RSVP_SORT]: this.rsvpSortKey,
      [StoredValue.MEETING_RSVP_SORT_ORDER]: sortDirectionParam(this.rsvpSortDirection)
    }, QUERY_SPECS);
  }

  private applyRsvpSortFromUrl(sortParam: string | null, sortOrderParam: string | null): void {
    if (this.rsvpColumns.some(column => column.sortKey && column.sortKey === sortParam)) {
      this.rsvpSortKey = sortParam;
    }
    this.rsvpSortDirection = sortDirectionFromParam(sortOrderParam, this.rsvpSortDirection);
  }

  private applyMailLists(config: MailMessagingConfig): void {
    this.lists = config?.brevo?.lists?.lists ?? [];
  }

  canSendNow(): boolean {
    return this.sendRecipientCount() > 0;
  }

  sendWorking(): boolean {
    return this.working && this.workingAction === VideoMeetingPlanAction.SEND;
  }

  saveWorking(): boolean {
    return this.working && this.workingAction === VideoMeetingPlanAction.SAVE;
  }

  deleteWorking(): boolean {
    return this.working && this.workingAction === VideoMeetingPlanAction.DELETE;
  }

  async saveChanges(): Promise<void> {
    this.sendError = null;
    this.sendNotice = null;
    this.working = true;
    this.workingAction = VideoMeetingPlanAction.SAVE;
    this.workingMessage = "Saving meeting…";
    try {
      const persisted = await this.persistMeeting();
      if (persisted) {
        await this.refreshPlanView();
        this.sendNotice = "Meeting updated.";
        this.closeInvite();
      }
    } catch (error) {
      this.logger.error("failed to save meeting", error);
      this.sendError = extractErrorMessage(error) || "The meeting could not be saved.";
    } finally {
      this.working = false;
      this.workingAction = null;
    }
  }

  requestSend(): void {
    this.sendNotice = null;
    if (!this.senderRole()) {
      this.confirmingSend = false;
      this.sendError = "Sending needs you to be linked to a committee role with an email address. Ask a site administrator if you are not.";
    } else if (!this.canSendNow()) {
      this.confirmingSend = false;
      this.sendError = "Add guests or include a list before sending.";
    } else if (!this.meetingInviteNotificationConfig()) {
      this.confirmingSend = false;
      this.sendError = "Send now needs a Video meeting invite email configuration. Choose one under Mail Settings, Built-in Processes.";
    } else {
      this.sendError = null;
      this.confirmingSend = true;
    }
  }

  cancelSend(): void {
    this.confirmingSend = false;
  }

  async sendNow(): Promise<void> {
    this.sendError = null;
    this.sendNotice = null;
    this.confirmingSend = false;
    this.working = true;
    this.workingAction = VideoMeetingPlanAction.SEND;
    const invite = await this.createMeetingAndInvite();
    if (invite) {
      await this.sendInviteNow(invite);
      await this.refreshPlanView();
    }
    this.working = false;
    this.workingAction = null;
  }

  private sendRecipientCount(): number {
    const guests = this.guestRecipientsField.length;
    const listMembers = this.selectedListId === null
      ? 0
      : this.mailListUpdaterService.subscribedMembers(this.members, this.selectedListId).length;
    return guests + listMembers;
  }

  private senderRole(): CommitteeMember | null {
    const memberId = this.memberLoginService.loggedInMember()?.memberId;
    return this.committeeRoles.find(role => role.memberId === memberId && !!role.email) || null;
  }

  onSelectedListIdChange(listId: number | null): void {
    this.selectedListId = listId;
    this.syncSendToRoleAddresses();
  }

  onGuestRecipientsChange(recipients: ComposerExternalRecipient[]): void {
    this.guestRecipientsField = recipients;
    this.syncSendToRoleAddresses();
  }

  private syncSendToRoleAddresses(): void {
    if (!this.sendToRoleAddressesTouched) {
      this.sendToRoleAddresses = this.committeeRoleSendOffered();
    }
  }

  sendToRoleAddressesMode(): RecipientAddressMode {
    return this.sendToRoleAddresses ? RecipientAddressMode.COMMITTEE_ROLE : RecipientAddressMode.PERSONAL;
  }

  onSendToRoleAddressesChange(mode: RecipientAddressMode): void {
    this.sendToRoleAddressesTouched = true;
    this.sendToRoleAddresses = mode === RecipientAddressMode.COMMITTEE_ROLE;
  }

  committeeRoleSendOffered(): boolean {
    const listMembers = this.selectedListId === null
      ? []
      : this.mailListUpdaterService.subscribedMembers(this.members, this.selectedListId);
    return listMembers.length > 0
      && this.guestRecipientsField.length === 0
      && listMembers.every(member => memberHoldsCommitteeRole(member, this.committeeRoles));
  }

  private useCommitteeRoleAddresses(): boolean {
    return this.committeeRoleSendOffered() && this.sendToRoleAddresses;
  }

  private async createMeetingAndInvite(): Promise<VideoMeetingInviteHandoff | null> {
    this.workingMessage = this.isEditing() ? "Saving meeting…" : "Creating meeting…";
    const persisted = await this.persistMeeting();
    if (!persisted) {
      return null;
    } else {
      return {
        subject: persisted.meetingTitle,
        body: this.inviteMarkdown(
          persisted.startTime,
          persisted.joinUrl,
          venueMarkdownLink(this.meetingVenue, persisted.location),
          this.inviteNote,
          this.agendaIncludedInInvite()
            ? numberedAgendaItemsFromGenerated(persisted.savedFile?.document?.markdown || "") || ""
            : ""
        ),
        joinUrl: persisted.joinUrl || undefined,
        externalRecipients: this.guestRecipients(),
        selectedListId: this.selectedListId ?? undefined,
        useCommitteeRoleAddresses: this.useCommitteeRoleAddresses(),
        attachments: persisted.committeeFileId
          ? [{name: "meeting.ics", url: this.videoMeetingsService.calendarUrl(persisted.committeeFileId)}]
          : [],
        committeeFileSlug: persisted.savedFile ? await this.committeeDisplayService.committeeFileSlugWhenReady(persisted.savedFile) : undefined,
        committeePagePath: persisted.committeePagePath || undefined
      };
    }
  }

  private inviteMarkdown(startTime: number, joinUrl: string, location: string, note: string, agendaItems: string): string {
    const timeLabel = this.dateUtils.asString(startTime, null, UIDateFormat.RAMBLERS_TIME);
    return meetingInviteBodyMarkdown({
      dateLabel: this.selectedDateLabel,
      timeLabel,
      joinUrl,
      location,
      note,
      guestInstructions: this.guestInstructions,
      signoff: this.inviteSignoff(),
      agendaItems,
      meetingKind: this.meetingKind()
    });
  }

  private inviteSignoff(): string {
    const role = this.senderRole();
    const name = role?.fullName || role?.description;
    const roleLine = role?.fullName && role?.description && role.description !== role.fullName
      ? `\n${role.description}`
      : "";
    return name ? `Kind regards\n\n${name}${roleLine}` : "";
  }

  private async persistMeeting(): Promise<{
    startTime: number;
    meetingTitle: string;
    committeeFileId: string | null;
    joinUrl: string;
    location: string;
    savedFile: CommitteeFile | null;
    committeePagePath: string | null;
  } | null> {
    this.timePicker?.commitDisplayedTime();
    const meetingTitle = this.title.trim() || this.suggestedTitle();
    const startTime = this.startTimeValue();
    const dateSlug = videoMeetingDateSlug(this.dateUtils.asString(startTime, null, UIDateFormat.DISPLAY_DATE_NO_DAY));
    const room = this.isOnline()
      ? (this.editingFile?.meeting?.room || this.videoMeetingsService.generateRoomName(meetingTitle, dateSlug))
      : undefined;
    const joinUrl = room ? this.videoMeetingsService.guestUrl(room) : "";
    const storedVenue = this.hasVenue() ? storedMeetingVenue(this.meetingVenue) : null;
    const venue = this.hasVenue() ? (venueSearchLabel(storedVenue) || this.location.trim()) : "";
    const createdFile = !this.editingFile;
    const member = this.memberLoginService.loggedInMember();
    const existing = this.editingFile?.meeting;
    const role = this.senderRole();
    const meeting: CommitteeFileMeeting = {
      ...(existing || {}),
      format: this.format,
      room,
      location: venue || undefined,
      venue: storedVenue || undefined,
      inviteNote: this.inviteNote.trim() || undefined,
      invited: this.guestRecipients().length > 0 || this.selectedListId != null,
      invitedRecipients: this.guestRecipients(),
      invitedListId: this.selectedListId ?? undefined,
      useCommitteeRoleAddresses: this.useCommitteeRoleAddresses(),
      durationMinutes: existing?.durationMinutes,
      createdBy: existing?.createdBy ?? member?.memberId,
      createdByName: existing?.createdByName
        ?? ([member?.firstName, member?.lastName].filter(Boolean).join(" ") || member?.userName),
      organiserEmail: role?.email || existing?.organiserEmail,
      organiserName: role?.fullName || existing?.organiserName,
      rsvps: existing?.rsvps
    };
    const savedFile = this.editingFile
      ? await this.updateCommitteeCalendarEvent(this.editingFile, startTime, meetingTitle, joinUrl, venue, meeting)
      : await this.createCommitteeCalendarEvent(startTime, meetingTitle, joinUrl, venue, meeting);
    if (savedFile && createdFile) {
      this.workingMessage = "Adding agenda to committee events…";
    }
    const committeePagePath = savedFile && createdFile
      ? await this.committeeFileService.addToCommitteeDocumentsPage(savedFile)
      : this.editingCommitteePath;
    this.editingFile = savedFile || this.editingFile;
    this.editingCreatedByName = this.editingFile?.meeting?.createdByName || this.editingCreatedByName;
    this.editingMeetingRoom = this.editingFile?.meeting?.room || null;
    return {startTime, meetingTitle, committeeFileId: this.editingFile?.id || null, joinUrl, location: venue, savedFile, committeePagePath: committeePagePath || null};
  }

  private meetingInviteNotificationConfig(): NotificationConfig | null {
    const mailMessagingConfig = this.mailMessagingService.currentConfig();
    const configId = mailMessagingConfig?.mailConfig?.meetingInviteNotificationConfigId;
    return configId
      ? mailMessagingConfig.notificationConfigs?.find(item => item.id === configId) || null
      : null;
  }

  private async sendInviteNow(invite: VideoMeetingInviteHandoff): Promise<void> {
    const role = this.senderRole();
    const notificationConfig = this.meetingInviteNotificationConfig();
    const memberIds = invite.selectedListId == null
      ? []
      : this.mailListUpdaterService.subscribedMembers(this.members, invite.selectedListId)
        .map(member => member.id)
        .filter((id): id is string => !!id);
    const externalRecipients = (invite.externalRecipients || []).map(recipient => ({
      email: recipient.email,
      name: recipient.name
    }));
    if (!role) {
      this.sendError = "Send now needs you to be linked to a committee role with an email address. Continue in the email composer instead, or ask a site administrator.";
    } else if (memberIds.length === 0 && externalRecipients.length === 0) {
      this.sendError = "Add guests or include a list before sending.";
    } else if (!notificationConfig?.id) {
      this.sendError = "Send now needs a Video meeting invite email configuration. Choose one under Mail Settings, Built-in Processes.";
    } else {
      this.workingMessage = "Sending invite…";
      try {
        const htmlBody = personaliseGuestMeetingLinksInHtml(this.rendering.markdownToHtml(invite.body));
        const signoffRoles = notificationConfig.signOffRoles || [];
        const signoffHtml = signoffRoles.length > 0 ? this.mailMessagingService.signoffNames(signoffRoles) : "";
        const start = await this.sendService.startBatch({
          notificationConfigId: notificationConfig.id,
          bannerId: notificationConfig.bannerId || null,
          subject: invite.subject,
          addresseeType: AddresseeType.NONE,
          signoffRoles,
          htmlBody,
          htmlBodyTop: htmlBody,
          htmlBodyBottom: signoffHtml,
          memberIds,
          externalRecipients,
          attachments: invite.attachments,
          brandingMode: BrandingMode.BRANDED,
          senderRoleOverride: notificationConfig.senderRole,
          replyToRoleOverride: notificationConfig.replyToRole,
          useCommitteeRoleAddresses: invite.useCommitteeRoleAddresses === true
        });
        this.sendNotice = `The invite is being sent to ${this.stringUtils.pluraliseWithCount(start.totalRecipients, "recipient")}.`;
        this.closeInvite();
      } catch (error) {
        this.logger.error("failed to send meeting invite", error);
        this.sendError = extractErrorMessage(error) || "The invite could not be sent.";
      }
    }
  }

  private async refreshPlanView(): Promise<void> {
    await this.calendar?.reloadEntries();
    await this.banner?.reload();
  }

  private async updateCommitteeCalendarEvent(
    file: CommitteeFile,
    startTime: number,
    meetingTitle: string,
    joinUrl: string,
    venue: string,
    meeting: CommitteeFileMeeting
  ): Promise<CommitteeFile | null> {
    this.workingMessage = "Saving meeting…";
    try {
      const timeLabel = this.dateUtils.asString(startTime, null, UIDateFormat.DISPLAY_TIME);
      const dateLine = `${this.selectedDateLabel}, ${timeLabel}`;
      const withDate = withCommitteeMeetingDateLine(file.document?.markdown || "", dateLine);
      const withLocation = withCommitteeMeetingLocationLine(withDate, this.agendaLocationLine(venue));
      const markdown = withCommitteeMeetingLink(withLocation, joinUrl);
      const saved = await this.committeeFileService.createOrUpdate({
        ...file,
        fileType: this.selectedAgendaFileType() || file.fileType,
        eventDate: startTime,
        meeting,
        document: {
          ...(file.document || {}),
          title: meetingTitle,
          markdown
        }
      });
      return saved || null;
    } catch (error) {
      this.logger.error("failed to update committee event", error);
      return null;
    }
  }

  private async createCommitteeCalendarEvent(startTime: number, meetingTitle: string, joinUrl: string, venue: string, meeting: CommitteeFileMeeting): Promise<CommitteeFile | null> {
    const fileType = this.selectedAgendaFileType() || this.meetingKind();
    this.workingMessage = this.agendaGenerated() ? "Drafting agenda…" : "Saving meeting…";
    try {
      const timeLabel = this.dateUtils.asString(this.startTimeValue(), null, UIDateFormat.DISPLAY_TIME);
      const markdown = this.agendaGenerated()
        ? await this.buildAgendaMarkdown(fileType, joinUrl, venue)
        : committeeMeetingAgendaMarkdown({
          heading: this.meetingKind(),
          dateLine: `${this.selectedDateLabel}, ${timeLabel}`,
          location: this.agendaLocationLine(venue),
          joinUrl: joinUrl || undefined,
          itemsMarkdown: ""
        });
      const saved = await this.committeeFileService.createOrUpdate({
        id: null,
        fileType,
        eventDate: startTime,
        createdDate: this.dateUtils.nowAsValue(),
        meeting,
        document: {title: meetingTitle, markdown}
      });
      return saved || null;
    } catch (error) {
      this.logger.error("failed to create committee event", error);
      return null;
    }
  }

  private async buildAgendaMarkdown(agendaType: string, joinUrl: string, venue: string): Promise<string> {
    const previousMinutes = await this.latestMinutesMarkdown(agendaType);
    const generated = (previousMinutes && this.aiConnected)
      ? await this.generateAgendaFromMinutes(agendaType, previousMinutes)
      : null;
    const timeLabel = this.dateUtils.asString(this.startTimeValue(), null, UIDateFormat.DISPLAY_TIME);
    return committeeMeetingAgendaMarkdown({
      heading: this.meetingKind(),
      dateLine: `${this.selectedDateLabel}, ${timeLabel}`,
      location: this.agendaLocationLine(venue),
      joinUrl: joinUrl || undefined,
      itemsMarkdown: numberedAgendaItemsFromGenerated(generated || "") || this.standardAgendaItemsMarkdown(agendaType)
    });
  }

  private async generateAgendaFromMinutes(agendaType: string, previousMinutes: string): Promise<string | null> {
    try {
      const agenda = (await this.aiService.rewrite(previousMinutes, this.agendaSystemPrompt(agendaType)))?.trim();
      return agenda && agenda !== previousMinutes.trim() ? agenda : null;
    } catch (error) {
      this.logger.error("agenda generation failed, using standard agenda", error);
      return null;
    }
  }

  private async latestMinutesMarkdown(agendaType: string): Promise<string | null> {
    try {
      const minutesType = this.minutesTypeFor(agendaType);
      const latest = await this.committeeFileService.all({criteria: {fileType: minutesType}, sort: {eventDate: -1}, limit: 1});
      const minutesFile = latest?.[0];
      if (!minutesFile) {
        return null;
      } else if (minutesFile.document?.markdown?.trim()) {
        return minutesFile.document.markdown;
      } else {
        const converted = await this.documentConversionService.convertCommitteeFile(minutesFile.id);
        return converted?.markdown?.trim() ? converted.markdown : null;
      }
    } catch (error) {
      this.logger.error("failed to read previous minutes", error);
      return null;
    }
  }

  private minutesTypeFor(agendaType: string): string {
    const category = this.meetingTypes.find(type => type.agendaFileType === agendaType);
    const anyMinutes = this.fileTypes.find(fileType => fileType.meetingRole === CommitteeFileMeetingRole.MINUTES);
    return category?.minutesFileType || anyMinutes?.description || "Minutes";
  }

  private agendaSystemPrompt(agendaType: string): string {
    return [
      `You are the secretary of a Ramblers group committee, preparing the agenda for the forthcoming ${agendaType.replace(/\s*agenda\s*$/i, "").trim()} meeting on ${this.selectedDateLabel}.`,
      "The user message contains the markdown minutes of the previous meeting.",
      "Produce only a numbered list of agenda items in GitHub-flavoured markdown.",
      "Do not include a title, date, location or meeting link — those are added separately.",
      "Use standard committee order: apologies for absence; minutes of the previous meeting; matters arising; officer reports; specific topics; any other business; date of next meeting.",
      "Include a 'Matters arising' item listing, as bullet points, any action points, unresolved items or decisions carried over from the previous minutes that need follow-up.",
      "Do not invent items that are not implied by the minutes."
    ].join(" ");
  }

  private standardAgendaItemsMarkdown(agendaType: string): string {
    const items = /agm/i.test(agendaType)
      ? [
        "Welcome and apologies for absence",
        "Minutes of the previous AGM",
        "Matters arising",
        "Chair's annual report",
        "Treasurer's report and adoption of accounts",
        "Election of officers and committee",
        "Any proposals from members",
        "Any other business",
        "Date of next AGM"
      ]
      : [
        "Apologies for absence",
        "Minutes of the previous meeting",
        "Matters arising",
        "Chair's report",
        "Treasurer's report",
        "Walks report",
        "Social report",
        "Membership report",
        "Any other business",
        "Date of next meeting"
      ];
    return items.map((item, index) => `${index + 1}. ${item}`).join("\n");
  }

  private startTimeValue(): number {
    const day = this.dateUtils.asDateTime(this.selectedDate).startOf("day");
    const time = this.startDateTime ? this.dateUtils.asDateTime(this.startDateTime) : day.plus({hours: 19});
    return day.set({
      hour: time.hour,
      minute: time.minute,
      second: 0,
      millisecond: 0
    }).toMillis();
  }
}
