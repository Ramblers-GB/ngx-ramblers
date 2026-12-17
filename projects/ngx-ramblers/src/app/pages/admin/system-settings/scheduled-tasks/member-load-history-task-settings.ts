import { Component, inject, Input } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { FontAwesomeModule } from "@fortawesome/angular-fontawesome";
import { faSave, faSpinner } from "@fortawesome/free-solid-svg-icons";
import { ScheduledTaskSummary } from "../../../../models/scheduled-task.model";
import {
  DEFAULT_MEMBER_LOAD_HISTORY_SETTINGS,
  MEMBER_LOAD_HISTORY_LIMITS,
  MemberLoadHistorySettings
} from "../../../../models/member-load-history.model";
import { normalisedMemberLoadHistorySettings } from "../../../../functions/member-load-history";
import { ScheduledTaskService } from "../../../../services/scheduled-task.service";
import { AlertTarget } from "../../../../models/alert-target.model";
import { AlertInstance, NotifierService } from "../../../../services/notifier.service";
import { extractErrorMessage } from "../../../../functions/strings";
import { AlertTargetMessageComponent } from "../../../../modules/common/alert-panel/alert-target-message";

@Component({
  selector: "app-member-load-history-task-settings",
  imports: [FormsModule, FontAwesomeModule, AlertTargetMessageComponent],
  template: `
    <div>
      <div class="row g-3 align-items-end">
        <div class="col-md-6">
          <label class="form-label" for="member-load-keep-records">Keep full member details for (days)</label>
          <input id="member-load-keep-records" class="form-control" type="number"
                 [min]="limits.keepMemberRecordsDays.minimum" [max]="limits.keepMemberRecordsDays.maximum"
                 [(ngModel)]="settings.keepMemberRecordsDays" [disabled]="busy">
        </div>
        <div class="col-md-6">
          <label class="form-label" for="member-load-keep-loads">Keep every automatic load for (days)</label>
          <input id="member-load-keep-loads" class="form-control" type="number"
                 [min]="limits.keepLoadsDays.minimum" [max]="limits.keepLoadsDays.maximum"
                 [(ngModel)]="settings.keepLoadsDays" [disabled]="busy">
        </div>
      </div>
      <div class="form-text">The latest load always keeps full details. After that, each load keeps only membership numbers and emails, and the last load of each month is kept for the AGM membership figures.</div>
      <div class="d-flex align-items-center gap-3 mt-3">
        <button type="button" class="btn btn-primary" [disabled]="busy || !task" (click)="save()">
          <fa-icon [icon]="busy ? faSpinner : faSave" [animation]="busy ? 'spin' : null"/> Save clean-up settings
        </button>
      </div>
      <app-alert-target-message class="d-block mt-3" [target]="notifyTarget"/>
    </div>
  `
})
export class MemberLoadHistoryTaskSettingsComponent {
  private service = inject(ScheduledTaskService);
  protected readonly faSave = faSave;
  protected readonly faSpinner = faSpinner;
  protected readonly limits = MEMBER_LOAD_HISTORY_LIMITS;
  protected task: ScheduledTaskSummary | null = null;
  protected settings: MemberLoadHistorySettings = {...DEFAULT_MEMBER_LOAD_HISTORY_SETTINGS};
  protected busy = false;
  protected notifyTarget: AlertTarget = {};
  private notify: AlertInstance = inject(NotifierService).createAlertInstance(this.notifyTarget);

  @Input() set taskValue(task: ScheduledTaskSummary) {
    this.task = task;
    this.settings = normalisedMemberLoadHistorySettings(task.settings as Partial<MemberLoadHistorySettings>);
  }

  protected async save(): Promise<void> {
    if (this.task) {
      this.busy = true;
      this.notify.hide();
      try {
        this.taskValue = await this.service.setSettings(this.task.id, normalisedMemberLoadHistorySettings(this.settings));
        this.notify.success({title: "Clean-up settings saved", message: "The next clean-up uses these settings."});
      } catch (error) {
        this.notify.error({title: "Clean-up settings not saved", message: extractErrorMessage(error), continue: true});
      } finally {
        this.busy = false;
      }
    }
  }
}
