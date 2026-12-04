import { Component, EventEmitter, inject, Input, OnDestroy, OnInit, Output } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { coerceBooleanProperty } from "@angular/cdk/coercion";
import { Subscription } from "rxjs";
import { NotificationConfig, NotificationConfigOption } from "../../../../models/mail.model";
import { KEY_NULL_VALUE_NONE } from "../../../../functions/enums";
import { notificationConfigLabel, selectableNotificationConfigs } from "../../../../functions/notification-config-chain";
import { MailMessagingService } from "../../../../services/mail/mail-messaging.service";

@Component({
  selector: "app-notification-config-select",
  imports: [FormsModule],
  template: `
    <select [id]="inputId" class="form-control input-sm" [disabled]="disabled"
            [ngModel]="selectedId" (ngModelChange)="selectionChanged($event)">
      @if (noneOption) {
        <option [ngValue]="null">{{ noneLabel }}</option>
      }
      @for (option of options; track option.id) {
        <option [ngValue]="option.id">{{ option.label }}</option>
      }
    </select>
  `
})
export class NotificationConfigSelectComponent implements OnInit, OnDestroy {
  private mailMessagingService = inject(MailMessagingService);
  private subscriptions: Subscription[] = [];
  private allConfigs: NotificationConfig[] = [];
  private choices: NotificationConfig[] | null = null;
  protected readonly noneLabel = KEY_NULL_VALUE_NONE.value;
  protected options: NotificationConfigOption[] = [];
  protected noneOption = false;
  protected disabled = false;
  @Input() inputId: string;
  protected selectedId: string | null = null;
  @Output() valueChange = new EventEmitter<string | null>();

  @Input() set value(value: string | null) {
    this.selectedId = value ?? null;
    this.refreshOptions();
  }

  @Input() set configs(configs: NotificationConfig[] | null) {
    this.choices = configs;
    this.refreshOptions();
  }

  @Input() set none(value: unknown) {
    this.noneOption = coerceBooleanProperty(value);
  }

  @Input() set disable(value: unknown) {
    this.disabled = coerceBooleanProperty(value);
  }

  ngOnInit(): void {
    this.subscriptions.push(this.mailMessagingService.events().subscribe(mailMessagingConfig => {
      this.allConfigs = mailMessagingConfig?.notificationConfigs ?? [];
      this.refreshOptions();
    }));
  }

  ngOnDestroy(): void {
    this.subscriptions.forEach(subscription => subscription.unsubscribe());
  }

  protected selectionChanged(value: string | null): void {
    this.selectedId = value;
    this.refreshOptions();
    this.valueChange.emit(value);
  }

  private refreshOptions(): void {
    const choices = this.choices ?? this.mailMessagingService.visibleNotificationConfigs(this.allConfigs);
    const allConfigs = this.allConfigs.length > 0 ? this.allConfigs : choices;
    this.options = selectableNotificationConfigs(choices, allConfigs, [this.selectedId].filter(id => !!id))
      .filter(config => !!config.id)
      .map(config => ({id: config.id, label: notificationConfigLabel(config, allConfigs)}));
  }
}
