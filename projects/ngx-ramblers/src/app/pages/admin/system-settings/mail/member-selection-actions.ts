import { Component, inject, Input } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { coerceBooleanProperty } from "@angular/cdk/coercion";
import { enumKeyValues, KEY_NULL_VALUE_NONE, KeyValue } from "../../../../functions/enums";
import { MemberSelection, MemberSelectionActions, WINDOWED_MEMBER_SELECTIONS, WorkflowAction } from "../../../../models/mail.model";
import { NO_DATE_FILTER, NOTIFICATION_TIME_UNIT_OPTIONS } from "../../../../models/search.model";
import { StringUtilsService } from "../../../../services/string-utils.service";
import { DurationPickerComponent } from "../../../../modules/common/duration-picker/duration-picker";

const WORKFLOW_ACTIONS: KeyValue<string>[] = [KEY_NULL_VALUE_NONE].concat(enumKeyValues(WorkflowAction));
const WORKFLOW_ACTION_VALUES: Map<string, string[]> = new Map(WORKFLOW_ACTIONS.map(item => [item.key, item.key ? [item.value] : []]));

@Component({
  selector: "app-member-selection-actions",
  imports: [FormsModule, DurationPickerComponent],
  template: `
    <div class="row">
      <div class="col-sm-6">
        <div class="form-group">
          <label [for]="idPrefix + '-member-selection'">Member Selection</label>
          <select class="form-control input-sm" [(ngModel)]="settings.defaultMemberSelection" [id]="idPrefix + '-member-selection'" [disabled]="disabled">
            @for (type of memberSelections; track type.key) {
              <option [ngValue]="type.value">{{ stringUtils.asTitle(type.value) }}</option>
            }
          </select>
        </div>
        <ng-content/>
      </div>
      <div class="col-sm-6">
        @if (windowShown || WINDOWED_MEMBER_SELECTIONS.includes(settings.defaultMemberSelection)) {
          <app-duration-picker [(amount)]="settings.monthsInPast"
                               [unit]="settings.timeUnit"
                               (unitChange)="settings.timeUnit = $any($event)"
                               [units]="rangeUnitOptions" [noAmountValue]="NO_DATE_FILTER"
                               amountLabel="Filter Window Amount" unitLabel="Filter Window Unit"
                               [idPrefix]="idPrefix + '-time-filter'"/>
        }
        @if (lists && settings.defaultMemberSelection === MemberSelection.MAILING_LIST) {
          <div class="form-group">
            <label [for]="idPrefix + '-default-list'">Default List</label>
            <select [compareWith]="arrayComparer" class="form-control input-sm" [(ngModel)]="settings.defaultListId" [id]="idPrefix + '-default-list'" [disabled]="disabled">
              @for (list of lists; track list.id) {
                <option [ngValue]="list.id">{{ list.name }}</option>
              }
            </select>
          </div>
        }
      </div>
    </div>
    <div class="row">
      @if (preSendShown) {
        <div class="col-sm-6">
          <div class="form-group">
            <label [for]="idPrefix + '-pre-send-action'">Pre-Send Action</label>
            <select [compareWith]="arrayComparer" class="form-control input-sm" [(ngModel)]="settings.preSendActions" [id]="idPrefix + '-pre-send-action'" [disabled]="disabled">
              @for (type of workflowActions; track type.key) {
                <option [ngValue]="workflowActionValue(type.key)">{{ stringUtils.asTitle(type.value) }}</option>
              }
            </select>
          </div>
        </div>
      }
      <div class="col-sm-6">
        <div class="form-group">
          <label [for]="idPrefix + '-post-send-action'">{{ postSendLabel }}</label>
          <select [compareWith]="arrayComparer" class="form-control input-sm" [(ngModel)]="settings.postSendActions" [id]="idPrefix + '-post-send-action'" [disabled]="disabled">
            @for (type of workflowActions; track type.key) {
              <option [ngValue]="workflowActionValue(type.key)">{{ stringUtils.asTitle(type.value) }}</option>
            }
          </select>
        </div>
      </div>
    </div>
  `
})
export class MemberSelectionActionsComponent {
  protected stringUtils = inject(StringUtilsService);
  protected readonly memberSelections: KeyValue<string>[] = [KEY_NULL_VALUE_NONE].concat(enumKeyValues(MemberSelection));
  protected readonly workflowActions = WORKFLOW_ACTIONS;
  protected readonly rangeUnitOptions = NOTIFICATION_TIME_UNIT_OPTIONS;
  protected readonly NO_DATE_FILTER = NO_DATE_FILTER;
  protected readonly MemberSelection = MemberSelection;
  protected readonly WINDOWED_MEMBER_SELECTIONS = WINDOWED_MEMBER_SELECTIONS;
  protected windowShown = false;
  protected preSendShown = false;
  protected disabled = false;
  @Input() settings: MemberSelectionActions;
  @Input() idPrefix = "member-selection-actions";
  @Input() lists: {id: number; name: string}[] | null = null;
  @Input() postSendLabel = "Post-Send Action";

  @Input() set showWindow(value: unknown) {
    this.windowShown = coerceBooleanProperty(value);
  }

  @Input() set showPreSendAction(value: unknown) {
    this.preSendShown = coerceBooleanProperty(value);
  }

  @Input() set disable(value: unknown) {
    this.disabled = coerceBooleanProperty(value);
  }

  protected arrayComparer(item1: unknown, item2: unknown): boolean {
    return JSON.stringify(item1) === JSON.stringify(item2);
  }

  protected workflowActionValue(key: string): string[] {
    return WORKFLOW_ACTION_VALUES.get(key) || [];
  }
}
