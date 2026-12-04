import { Component, inject, OnDestroy, OnInit } from "@angular/core";
import { MailMessagingConfig } from "../../../../models/mail.model";
import { Logger, LoggerFactory } from "../../../../services/logger-factory.service";
import { NgxLoggerLevel } from "ngx-logger";
import { MailMessagingService } from "../../../../services/mail/mail-messaging.service";
import { Subscription } from "rxjs";
import { ContentTextEditor } from "../../../../modules/common/tiptap-editor/content-text-editor";
import { SystemConfigService } from "../../../../services/system/system-config.service";
import { NotificationConfigSelectComponent } from "./notification-config-select";
import { volunteerManagementEnabled } from "../../../../functions/volunteer-management";

@Component({
    selector: "app-notification-config-to-process-mapping",
    template: `
    @if (mailMessagingConfig) {
      <div class="row thumbnail-heading-frame">
        <div class="thumbnail-heading">Process Mappings</div>
        <div class="col-sm-12 mb-3">
          <app-content-text-editor standalone category="admin" name="mail-settings-process-mappings"/>
        </div>
        <div class="col-sm-12">
          <div class="form-group">
            <label for="process-mapping-contact-us">Contact Us Process Uses Email Configuration</label>
            <app-notification-config-select none inputId="process-mapping-contact-us" [(value)]="mailMessagingConfig.mailConfig.contactUsNotificationConfigId"/>
          </div>
        </div>
        <div class="col-sm-12">
          <div class="form-group">
            <label for="process-mapping-forgot-password">Forgot Password Process Uses Email Configuration</label>
            <app-notification-config-select none inputId="process-mapping-forgot-password" [(value)]="mailMessagingConfig.mailConfig.forgotPasswordNotificationConfigId"/>
          </div>
        </div>
        <div class="col-sm-12">
          <div class="form-group">
            <label for="process-mapping-walk-notification">Walk Changes Notifications Uses Email Configuration</label>
            <app-notification-config-select none inputId="process-mapping-walk-notification" [(value)]="mailMessagingConfig.mailConfig.walkNotificationConfigId"/>
          </div>
        </div>
        <div class="col-sm-12">
          <div class="form-group">
            <label for="process-mapping-expense-notification">Expense Notifications Use Email Configuration</label>
            <app-notification-config-select none inputId="process-mapping-expense-notification" [(value)]="mailMessagingConfig.mailConfig.expenseNotificationConfigId"/>
          </div>
        </div>
        <div class="col-sm-12">
          <div class="form-group">
            <label for="process-mapping-booking-notification">Booking Notifications Use Email Configuration</label>
            <app-notification-config-select none inputId="process-mapping-booking-notification" [(value)]="mailMessagingConfig.mailConfig.bookingNotificationConfigId"/>
          </div>
        </div>
        <div class="col-sm-12">
          <div class="form-group">
            <label for="process-mapping-member-sync-notification">Member Sync Notifications Use Email Configuration</label>
            <app-notification-config-select none inputId="process-mapping-member-sync-notification" [(value)]="mailMessagingConfig.mailConfig.memberSyncNotificationConfigId"/>
          </div>
        </div>
        <div class="col-sm-12">
          <div class="form-group">
            <label for="process-mapping-bulk-load-digest">Member Bulk Load Committee Summary Uses Email Configuration</label>
            <app-notification-config-select none inputId="process-mapping-bulk-load-digest" [(value)]="mailMessagingConfig.mailConfig.memberBulkLoadDigestConfigId"/>
          </div>
        </div>
        <div class="col-sm-12">
          <div class="form-group">
            <label for="process-mapping-meeting-minutes">Meeting Minutes Ready Uses Email Configuration</label>
            <app-notification-config-select none inputId="process-mapping-meeting-minutes" [(value)]="mailMessagingConfig.mailConfig.meetingMinutesNotificationConfigId"/>
          </div>
        </div>
        <div class="col-sm-12">
          <div class="form-group">
            <label for="process-mapping-meeting-invite">Video Meeting Invite Uses Email Configuration</label>
            <app-notification-config-select none inputId="process-mapping-meeting-invite" [(value)]="mailMessagingConfig.mailConfig.meetingInviteNotificationConfigId"/>
          </div>
        </div>
        <div class="col-sm-12">
          <div class="form-group">
            <label for="process-mapping-photo-upload-notification">Walk Photos Added By Members Uses Email Configuration</label>
            <app-notification-config-select none inputId="process-mapping-photo-upload-notification" [(value)]="mailMessagingConfig.mailConfig.photoUploadNotificationConfigId"/>
          </div>
        </div>
        @if (volunteerManagementEnabled) {
          <div class="col-sm-12">
            <div class="form-group">
              <label for="process-mapping-volunteer-notification">Rights of Way Volunteer Correspondence Uses Email Configuration</label>
              <app-notification-config-select none inputId="process-mapping-volunteer-notification" [(value)]="mailMessagingConfig.mailConfig.volunteerNotificationConfigId"/>
            </div>
          </div>
        }
        @if (platformMailConfigsVisible) {
          @for (process of registrationProcesses; track process.key) {
            <div class="col-sm-12">
              <div class="form-group">
                <label [for]="'process-mapping-' + process.key">{{process.label}} Uses Email Configuration</label>
                <app-notification-config-select none [inputId]="'process-mapping-' + process.key" [(value)]="mailMessagingConfig.mailConfig[process.key]"/>
              </div>
            </div>
          }
        }
      </div>
    }
    `,
    imports: [ContentTextEditor, NotificationConfigSelectComponent]
})

export class NotificationConfigToProcessMappingComponent implements OnInit, OnDestroy {

  private loggerFactory: LoggerFactory = inject(LoggerFactory);
  private subscriptions: Subscription[] = [];
  private logger: Logger = this.loggerFactory.createLogger("NotificationConfigToProcessMappingComponent", NgxLoggerLevel.ERROR);
  public mailMessagingService: MailMessagingService = inject(MailMessagingService);
  public mailMessagingConfig: MailMessagingConfig;
  public platformMailConfigsVisible = false;
  public volunteerManagementEnabled = false;
  private systemConfigService = inject(SystemConfigService);
  public readonly registrationProcesses = [
    {key: "registrationConfirmationConfigId", label: "Site Registration Confirmation"},
    {key: "registrationReviewConfigId", label: "Site Registration Review"},
    {key: "registrationInvitationConfigId", label: "Site Registration Invitation"}
  ] as const;

  ngOnInit() {
    this.subscriptions.push(this.mailMessagingService.events().subscribe(mailMessagingConfig => {
      this.mailMessagingConfig = mailMessagingConfig;
      this.refreshNotificationConfigOptions();
      this.logger.info("mailMessagingConfig:", mailMessagingConfig);
    }));
    this.subscriptions.push(this.systemConfigService.events().subscribe(config => {
      this.volunteerManagementEnabled = volunteerManagementEnabled(config);
      this.refreshNotificationConfigOptions();
    }));
    this.refreshNotificationConfigOptions();
  }

  private refreshNotificationConfigOptions() {
    const flags = this.mailMessagingService.notificationConfigFlags();
    this.platformMailConfigsVisible = flags.platformMailConfigsVisible;
  }

  ngOnDestroy(): void {
    this.subscriptions.forEach(subscription => subscription.unsubscribe());
  }
}
