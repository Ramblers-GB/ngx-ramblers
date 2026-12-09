import { Component, inject, Input, OnDestroy, OnInit } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { FontAwesomeModule } from "@fortawesome/angular-fontawesome";
import { faCircleExclamation, faSave, faSpinner } from "@fortawesome/free-solid-svg-icons";
import { Subscription } from "rxjs";
import { ScheduledTaskSummary } from "../../../../models/scheduled-task.model";
import {
  DEFAULT_TEAM_EMAILS_MEMBER_SYNC_SETTINGS,
  DEFAULT_WITHOUT_EMAIL_ACTIONS,
  TEAM_EMAILS_MEMBER_SYNC_LIMITS,
  TeamEmailsMemberSyncSettings
} from "../../../../models/team-emails-member-sync.model";
import { NotificationConfig } from "../../../../models/mail.model";
import { normalisedTeamEmailsMemberSyncSettings } from "../../../../functions/team-emails-member-sync";
import { notificationConfigChain } from "../../../../functions/notification-config-chain";
import { workflowRemovesRecipients } from "../../../../functions/email-composer-audience";
import { ScheduledTaskService } from "../../../../services/scheduled-task.service";
import { MailMessagingService } from "../../../../services/mail/mail-messaging.service";
import { NotificationConfigSelectComponent } from "../mail/notification-config-select";
import { AdminAlertAudience } from "../../../../models/admin-alerts.model";
import { AdminAlertEmailsComponent } from "./admin-alert-emails";
import { MemberSelectionActionsComponent } from "../mail/member-selection-actions";
import { AlertTarget } from "../../../../models/alert-target.model";
import { AlertInstance, NotifierService } from "../../../../services/notifier.service";
import { extractErrorMessage } from "../../../../functions/strings";
import { AlertTargetMessageComponent } from "../../../../modules/common/alert-panel/alert-target-message";

@Component({
  selector: "app-team-emails-member-sync-task-settings",
  imports: [FormsModule, FontAwesomeModule, NotificationConfigSelectComponent, AdminAlertEmailsComponent, MemberSelectionActionsComponent, AlertTargetMessageComponent],
  template: `
    <div>
      <div class="row thumbnail-heading-frame mx-0 pt-3">
        <div class="thumbnail-heading">What happens after each load</div>
        <div class="col-sm-12">
          <div class="row g-3">
            <div class="col-md-6">
              <label class="form-label" for="team-emails-welcome-config">Welcome email</label>
              <app-notification-config-select none inputId="team-emails-welcome-config" [disable]="busy" [(value)]="settings.welcomeNotificationConfigId"/>
            </div>
            <div class="col-md-6">
              <label class="form-label" for="team-emails-expiry-config">Membership expiry email</label>
              <app-notification-config-select none inputId="team-emails-expiry-config" [disable]="busy" [(value)]="settings.expiryNotificationConfigId"/>
            </div>
          </div>
          <div class="form-text">Who receives each email, when, and what happens after sending come from its email configuration.</div>
          <div class="form-check mt-3">
            <input id="team-emails-without-email" class="form-check-input" type="checkbox"
                   [ngModel]="!!settings.withoutEmail" (ngModelChange)="toggleWithoutEmail($event)" [disabled]="busy">
            <label class="form-check-label" for="team-emails-without-email">Also act on members without emailing them</label>
          </div>
          @if (settings.withoutEmail) {
            <div class="mt-2">
              <app-member-selection-actions [settings]="settings.withoutEmail" idPrefix="team-emails-without-email" postSendLabel="Action" [disable]="busy"/>
            </div>
          }
          <div class="form-check mt-3">
            <input id="team-emails-email-summary" class="form-check-input" type="checkbox"
                   [(ngModel)]="settings.emailSummaryWhenChanged" [disabled]="busy">
            <label class="form-check-label" for="team-emails-email-summary">Email a summary when something changes</label>
          </div>
          <div class="form-text">Lists new, updated and removed members, and who was sent which email. Goes to the membership alert emails below.</div>
          @if (removingConfigLabels().length > 0) {
            <div class="alert alert-warning d-flex align-items-start mt-3 mb-0">
              <fa-icon [icon]="faCircleExclamation" class="me-2 mt-1"/>
              <div>
                <strong>Members will be removed automatically</strong>
                <div>Removed by: {{ removingConfigLabels().join(", ") }}. Members added by hand, and members with admin or committee access, are never removed automatically.</div>
              </div>
            </div>
          }
        </div>
      </div>
      <div class="row thumbnail-heading-frame mx-0 pt-3">
        <div class="thumbnail-heading">Safeguards</div>
        <div class="col-sm-12">
          <div class="row g-3 align-items-end">
            <div class="col-md-4">
              <label class="form-label" for="team-emails-drop">Largest drop (%)</label>
              <input id="team-emails-drop" class="form-control" type="number"
                     [min]="limits.maximumDropPercent.minimum" [max]="limits.maximumDropPercent.maximum"
                     [(ngModel)]="settings.maximumDropPercent" [disabled]="busy">
            </div>
            <div class="col-md-4">
              <label class="form-label" for="team-emails-removal-share">Most removed per load (%)</label>
              <input id="team-emails-removal-share" class="form-control" type="number"
                     [min]="limits.maximumRemovalPercent.minimum" [max]="limits.maximumRemovalPercent.maximum"
                     [(ngModel)]="settings.maximumRemovalPercent" [disabled]="busy">
            </div>
            <div class="col-md-4">
              <label class="form-label" for="team-emails-failed-share">Most failed saves per load (%)</label>
              <input id="team-emails-failed-share" class="form-control" type="number"
                     [min]="limits.maximumFailedPercent.minimum" [max]="limits.maximumFailedPercent.maximum"
                     [(ngModel)]="settings.maximumFailedPercent" [disabled]="busy">
            </div>
          </div>
          <div class="form-check mt-3">
            <input id="team-emails-allow-large-change" class="form-check-input" type="checkbox"
                   [(ngModel)]="settings.allowNextLargeChange" [disabled]="busy">
            <label class="form-check-label" for="team-emails-allow-large-change">Allow one large change</label>
          </div>
          @if (settings.allowNextLargeChange) {
            <div class="alert alert-warning d-flex align-items-start mt-3 mb-0">
              <fa-icon [icon]="faCircleExclamation" class="me-2 mt-1"/>
              <div>
                <strong>Safeguards off for one load</strong>
                <div>The next load ignores the drop and removal limits, then this switches itself off.</div>
              </div>
            </div>
          }
        </div>
      </div>
      <div class="d-flex align-items-center gap-3 mt-3">
        <button type="button" class="btn btn-primary" [disabled]="busy || !task" (click)="save()">
          <fa-icon [icon]="busy ? faSpinner : faSave" [animation]="busy ? 'spin' : null"/> Save member sync settings
        </button>
      </div>
      <app-alert-target-message class="d-block mt-3" [target]="notifyTarget"/>
      <app-admin-alert-emails class="d-block mt-3" [audience]="AdminAlertAudience.MEMBERSHIP"/>
    </div>
  `
})
export class TeamEmailsMemberSyncTaskSettingsComponent implements OnInit, OnDestroy {
  private service = inject(ScheduledTaskService);
  private mailMessagingService = inject(MailMessagingService);
  protected readonly AdminAlertAudience = AdminAlertAudience;
  private subscriptions: Subscription[] = [];
  protected readonly faSave = faSave;
  protected readonly faSpinner = faSpinner;
  protected readonly faCircleExclamation = faCircleExclamation;
  protected readonly limits = TEAM_EMAILS_MEMBER_SYNC_LIMITS;
  protected task: ScheduledTaskSummary | null = null;
  protected settings: TeamEmailsMemberSyncSettings = {...DEFAULT_TEAM_EMAILS_MEMBER_SYNC_SETTINGS};
  protected notificationConfigs: NotificationConfig[] = [];
  protected busy = false;
  protected notifyTarget: AlertTarget = {};
  private notify: AlertInstance = inject(NotifierService).createAlertInstance(this.notifyTarget);

  @Input() set taskValue(task: ScheduledTaskSummary) {
    this.task = task;
    this.settings = normalisedTeamEmailsMemberSyncSettings(task.settings as Partial<TeamEmailsMemberSyncSettings>);
  }

  ngOnInit(): void {
    this.subscriptions.push(this.mailMessagingService.events().subscribe(mailMessagingConfig => {
      this.notificationConfigs = mailMessagingConfig?.notificationConfigs ?? [];
    }));
  }

  ngOnDestroy(): void {
    this.subscriptions.forEach(subscription => subscription.unsubscribe());
  }

  protected toggleWithoutEmail(enabled: boolean): void {
    this.settings = {...this.settings, withoutEmail: enabled ? {...DEFAULT_WITHOUT_EMAIL_ACTIONS} : null};
  }

  protected removingConfigLabels(): string[] {
    const withoutEmailLabels = workflowRemovesRecipients(this.settings.withoutEmail) ? ["Acting without emailing"] : [];
    return [...withoutEmailLabels, ...this.configRemovingLabels()];
  }

  private configRemovingLabels(): string[] {
    return [this.settings.welcomeNotificationConfigId, this.settings.expiryNotificationConfigId]
      .map(configId => this.notificationConfigs.find(config => config.id === configId))
      .filter(config => !!config)
      .flatMap(config => notificationConfigChain(config, this.notificationConfigs))
      .filter(config => workflowRemovesRecipients(config))
      .map(config => config.subject?.text || config.id);
  }

  protected async save(): Promise<void> {
    if (this.task) {
      this.busy = true;
      this.notify.hide();
      try {
        this.taskValue = await this.service.setSettings(this.task.id, normalisedTeamEmailsMemberSyncSettings(this.settings));
        this.notify.success({title: "Member sync settings saved", message: "The next load uses these settings."});
      } catch (error) {
        this.notify.error({title: "Member sync settings not saved", message: extractErrorMessage(error), continue: true});
      } finally {
        this.busy = false;
      }
    }
  }
}
