import { Component, inject, Input, OnDestroy, OnInit } from "@angular/core";
import { Subscription } from "rxjs";
import { FontAwesomeModule } from "@fortawesome/angular-fontawesome";
import { faCircleExclamation, faEnvelope, faSave, faSpinner } from "@fortawesome/free-solid-svg-icons";
import { AdminAlertsService } from "../../../../services/admin-alerts.service";
import { EmailComposerAudienceService } from "../../../../services/email-composer/email-composer-audience.service";
import { CommitteeConfigService } from "../../../../services/committee/commitee-config.service";
import { composerCommitteeRecipients, composerRecipientKeepsOwnAddress, composerRecipientsForAddressMode, composerRecipientsHoldCommitteeRole, composerRecipientsLinkedToMembers } from "../../../../functions/email-composer";
import { CommitteeAddressModeComponent } from "../../../../modules/common/recipient-field/committee-address-mode";
import { MemberService } from "../../../../services/member/member.service";
import { Member } from "../../../../models/member.model";
import { CommitteeMember } from "../../../../models/committee.model";
import { StringUtilsService } from "../../../../services/string-utils.service";
import { RecipientFieldComponent } from "../../../../modules/common/recipient-field/recipient-field";
import { ComposerExternalRecipient, RecipientAddressMode } from "../../../../models/email-composer.model";
import { ADMIN_ALERT_AUDIENCES, AdminAlertAudience, AdminAlertAudienceRecipients, AdminAlertRecipient } from "../../../../models/admin-alerts.model";
import { AlertTarget } from "../../../../models/alert-target.model";
import { AlertInstance, NotifierService } from "../../../../services/notifier.service";
import { extractErrorMessage } from "../../../../functions/strings";
import { AlertTargetMessageComponent } from "../../../../modules/common/alert-panel/alert-target-message";

@Component({
  selector: "app-admin-alert-emails",
  imports: [FontAwesomeModule, RecipientFieldComponent, CommitteeAddressModeComponent, AlertTargetMessageComponent],
  template: `
    <div class="row thumbnail-heading-frame">
      <div class="thumbnail-heading">{{ detail.heading }}</div>
      <div class="col-sm-12">
        <p class="mb-3">{{ detail.description }}</p>
        <div class="d-flex flex-wrap align-items-center gap-2 mb-3">
          <span class="badge d-inline-flex align-items-center gap-1"
                [class.text-bg-success]="savedRecipients.length > 0"
                [class.text-bg-secondary]="savedRecipients.length === 0">
            <fa-icon [icon]="faEnvelope"/>
            @if (savedRecipients.length > 0) {
              Alerts on · {{ stringUtils.pluraliseWithCount(savedRecipients.length, "recipient") }}
            } @else {
              Alerts off · no recipients
            }
          </span>
          @if (dirty) {
            <span class="badge text-bg-warning">Unsaved changes</span>
          }
        </div>
        @if (loading) {
          <p class="text-muted mb-3">
            <fa-icon [icon]="faSpinner" animation="spin" class="me-2"/>
            Loading alert recipients...
          </p>
        } @else {
          @if (draftRecipients.length === 0) {
            <div class="alert alert-warning d-flex align-items-start mb-3">
              <fa-icon [icon]="faCircleExclamation" class="me-2"/>
              <div><strong>No alert recipients</strong><p class="mb-0">{{ detail.emptyMessage }}</p></div>
            </div>
          }
          <app-recipient-field [to]="draftRecipients" (toChange)="recipientsChanged($event)"
                               [memberSearch]="memberSearch" [committeeAddresses]="committeeAddresses" [members]="members" [plain]="true"/>
          @if (committeeAddressOffered()) {
            <app-committee-address-mode [inputId]="audience + '-alert-role-addresses'" [mode]="draftAddressMode"
                                        help="People who hold a committee role get alerts at that mailbox when this is on. Leave this off to use their personal addresses."
                                        (modeChange)="addressModeChanged($event)"/>
          }
        }
        <div class="d-flex flex-wrap align-items-center gap-3 mt-3">
          <button type="button" class="btn btn-primary" [disabled]="busy || loading || !dirty" (click)="save()">
            <fa-icon [icon]="busy ? faSpinner : faSave" [animation]="busy ? 'spin' : null"/>
            Save alert emails
          </button>
          <button type="button" class="btn btn-quiet" [disabled]="busy || loading || !dirty"
                  (click)="resetDraft()">
            Discard changes
          </button>
        </div>
        <app-alert-target-message class="d-block mt-3" [target]="notifyTarget"/>
      </div>
    </div>
  `
})
export class AdminAlertEmailsComponent implements OnInit, OnDestroy {
  private service = inject(AdminAlertsService);
  private audienceService = inject(EmailComposerAudienceService);
  private committeeConfigService = inject(CommitteeConfigService);
  private memberService = inject(MemberService);
  protected members: Member[] = [];
  private committeeRoles: CommitteeMember[] = [];
  protected draftAddressMode = RecipientAddressMode.COMMITTEE_ROLE;
  private savedAddressMode = RecipientAddressMode.COMMITTEE_ROLE;
  private subscriptions: Subscription[] = [];
  protected committeeAddresses: ComposerExternalRecipient[] = [];
  protected readonly memberSearch = (search: string): Promise<ComposerExternalRecipient[]> => this.audienceService.searchRecipients(search);
  protected stringUtils = inject(StringUtilsService);
  protected readonly faEnvelope = faEnvelope;
  protected readonly faCircleExclamation = faCircleExclamation;
  protected readonly faSave = faSave;
  protected readonly faSpinner = faSpinner;
  protected loading = true;
  protected busy = false;
  protected notifyTarget: AlertTarget = {};
  private notify: AlertInstance = inject(NotifierService).createAlertInstance(this.notifyTarget);
  protected draftRecipients: ComposerExternalRecipient[] = [];
  protected savedRecipients: AdminAlertRecipient[] = [];
  @Input() audience: AdminAlertAudience = AdminAlertAudience.OPERATIONS;

  protected get detail() {
    return ADMIN_ALERT_AUDIENCES[this.audience];
  }

  ngOnInit(): void {
    void this.load();
    void this.loadMembers();
    this.subscriptions.push(this.committeeConfigService.committeeConfigEvents().subscribe(config => {
      this.committeeRoles = config?.roles ?? [];
      this.committeeAddresses = composerCommitteeRecipients(this.committeeRoles);
      this.linkSavedRecipients();
    }));
  }

  ngOnDestroy(): void {
    this.subscriptions.forEach(subscription => subscription.unsubscribe());
  }

  protected get dirty(): boolean {
    return this.serialised(this.draftRecipients) !== this.serialised(this.savedRecipients) || this.draftAddressMode !== this.savedAddressMode;
  }

  private serialised(recipients: ComposerExternalRecipient[]): string {
    return recipients.map(recipient => `${recipient.email.toLowerCase()}|${recipient.name || ""}`).join("\n");
  }

  private showSaved(saved: AdminAlertAudienceRecipients): void {
    this.savedRecipients = saved.recipients;
    this.savedAddressMode = saved.recipientAddressMode;
    this.draftAddressMode = saved.recipientAddressMode;
    this.draftRecipients = saved.recipients.map(recipient => ({...recipient}));
    this.linkSavedRecipients();
  }

  private async loadMembers(): Promise<void> {
    try {
      this.members = await this.memberService.all();
      this.linkSavedRecipients();
    } catch (error) {
      this.notify.error({title: "Members not loaded", message: extractErrorMessage(error), continue: true});
    }
  }

  protected committeeAddressOffered(): boolean {
    return composerRecipientsHoldCommitteeRole(this.draftRecipients, this.members, this.committeeRoles);
  }

  protected addressModeChanged(mode: RecipientAddressMode): void {
    this.notify.hide();
    this.draftAddressMode = mode;
    this.applyAddressMode();
  }

  private linkSavedRecipients(): void {
    this.draftRecipients = composerRecipientsLinkedToMembers(this.draftRecipients, this.members, this.committeeRoles);
    this.applyAddressMode();
  }

  private applyAddressMode(): void {
    this.draftRecipients = composerRecipientsForAddressMode(this.draftRecipients, this.members, this.committeeRoles, this.draftAddressMode);
  }

  private async load(): Promise<void> {
    this.loading = true;
    this.notify.hide();
    try {
      this.showSaved(await this.service.recipients(this.audience));
    } catch (error) {
      this.notify.error({title: "Alert emails not loaded", message: extractErrorMessage(error), continue: true});
    }
    this.loading = false;
  }

  protected recipientsChanged(recipients: ComposerExternalRecipient[]): void {
    this.notify.hide();
    this.draftRecipients = recipients;
    this.applyAddressMode();
  }

  protected resetDraft(): void {
    this.showSaved({recipients: this.savedRecipients, recipientAddressMode: this.savedAddressMode});
    this.notify.hide();
  }

  protected async save(): Promise<void> {
    this.busy = true;
    this.notify.hide();
    try {
      this.showSaved(await this.service.setRecipients(this.draftRecipients.map(recipient => ({
        email: recipient.email,
        name: recipient.name || "",
        ...(composerRecipientKeepsOwnAddress(recipient) ? {exactAddress: true} : {})
      })), this.draftAddressMode, this.audience));
      this.notify.success({title: "Alert emails saved", message: "Alerts go to these recipients from now on."});
    } catch (error) {
      this.notify.error({title: "Alert emails not saved", message: extractErrorMessage(error), continue: true});
    }
    this.busy = false;
  }
}
