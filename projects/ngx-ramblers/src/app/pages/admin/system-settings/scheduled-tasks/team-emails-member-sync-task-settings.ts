import { Component, inject, Input, OnDestroy, OnInit } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { FontAwesomeModule } from "@fortawesome/angular-fontawesome";
import { faCircleExclamation, faSave, faSpinner } from "@fortawesome/free-solid-svg-icons";
import { Subscription } from "rxjs";
import { ScheduledTaskSummary } from "../../../../models/scheduled-task.model";
import {
  DEFAULT_TEAM_EMAILS_MEMBER_SYNC_SETTINGS,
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
import { AdminAlertsService } from "../../../../services/admin-alerts.service";
import { AdminAlertRecipient } from "../../../../models/admin-alerts.model";

@Component({
  selector: "app-team-emails-member-sync-task-settings",
  imports: [FormsModule, FontAwesomeModule, NotificationConfigSelectComponent],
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
          @if (removingConfigLabels().length > 0) {
            <div class="alert alert-warning d-flex align-items-start mt-3 mb-0">
              <fa-icon [icon]="faCircleExclamation" class="me-2 mt-1"/>
              <div>
                <strong>Members will be removed automatically</strong>
                <div>{{ removingConfigLabels().join(", ") }} removes members after sending. Members with admin or committee access are never removed automatically.</div>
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
      <div class="row thumbnail-heading-frame mx-0 pt-3">
        <div class="thumbnail-heading">Alerts</div>
        <div class="col-sm-12">
          @if (alertRecipients.length > 0) {
            <p class="mb-0">When a safeguard stops a load, an email goes to {{ alertRecipientNames() }}. Change who receives it in Admin alert emails at the top of this page.</p>
          } @else {
            <div class="alert alert-warning d-flex align-items-start mb-0">
              <fa-icon [icon]="faCircleExclamation" class="me-2 mt-1"/>
              <div>
                <strong>Nobody will be alerted</strong>
                <div>Add recipients in Admin alert emails at the top of this page so someone hears when a safeguard stops a load.</div>
              </div>
            </div>
          }
        </div>
      </div>
      <div class="d-flex align-items-center gap-3 mt-3">
        <button type="button" class="btn btn-primary" [disabled]="busy || !task" (click)="save()">
          <fa-icon [icon]="busy ? faSpinner : faSave" [animation]="busy ? 'spin' : null"/> Save member sync settings
        </button>
        @if (saved) {
          <span class="text-success">Saved</span>
        }
        @if (error) {
          <span class="text-danger">{{ error }}</span>
        }
      </div>
    </div>
  `
})
export class TeamEmailsMemberSyncTaskSettingsComponent implements OnInit, OnDestroy {
  private service = inject(ScheduledTaskService);
  private mailMessagingService = inject(MailMessagingService);
  private adminAlertsService = inject(AdminAlertsService);
  protected alertRecipients: AdminAlertRecipient[] = [];
  private subscriptions: Subscription[] = [];
  protected readonly faSave = faSave;
  protected readonly faSpinner = faSpinner;
  protected readonly faCircleExclamation = faCircleExclamation;
  protected readonly limits = TEAM_EMAILS_MEMBER_SYNC_LIMITS;
  protected task: ScheduledTaskSummary | null = null;
  protected settings: TeamEmailsMemberSyncSettings = {...DEFAULT_TEAM_EMAILS_MEMBER_SYNC_SETTINGS};
  protected notificationConfigs: NotificationConfig[] = [];
  protected busy = false;
  protected saved = false;
  protected error: string | null = null;

  @Input() set taskValue(task: ScheduledTaskSummary) {
    this.task = task;
    this.settings = normalisedTeamEmailsMemberSyncSettings(task.settings as Partial<TeamEmailsMemberSyncSettings>);
  }

  ngOnInit(): void {
    this.adminAlertsService.recipients()
      .then(recipients => this.alertRecipients = recipients)
      .catch(() => this.alertRecipients = []);
    this.subscriptions.push(this.mailMessagingService.events().subscribe(mailMessagingConfig => {
      this.notificationConfigs = mailMessagingConfig?.notificationConfigs ?? [];
    }));
  }

  ngOnDestroy(): void {
    this.subscriptions.forEach(subscription => subscription.unsubscribe());
  }

  protected alertRecipientNames(): string {
    return this.alertRecipients.map(recipient => recipient.name || recipient.email).join(", ");
  }

  protected removingConfigLabels(): string[] {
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
      this.saved = false;
      this.error = null;
      try {
        this.taskValue = await this.service.setSettings(this.task.id, normalisedTeamEmailsMemberSyncSettings(this.settings));
        this.saved = true;
      } catch (error: any) {
        this.error = error?.message || "Unable to save member sync settings";
      } finally {
        this.busy = false;
      }
    }
  }
}
