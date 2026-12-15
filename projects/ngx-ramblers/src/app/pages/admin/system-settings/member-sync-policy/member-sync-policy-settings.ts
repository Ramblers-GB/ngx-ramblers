import { Component, inject, OnDestroy, OnInit } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { NgxLoggerLevel } from "ngx-logger";
import { Subscription } from "rxjs";
import { startCase } from "es-toolkit/compat";
import { AUDIT_FIELDS, AuditField } from "../../../../models/ramblers-insight-hub.model";
import { MemberSyncFieldChoice, MemberSyncPolicy, MemberSyncPolicyMode, normalisedMemberSyncPolicy } from "../../../../models/member-sync-policy.model";
import { MEMBER_SYNC_DEFAULT_CHOICES, MEMBER_SYNC_FIELD_CHOICES, memberSyncFieldChoice, memberSyncFieldChoices, memberSyncPolicyWithFieldChoice } from "../../../../functions/member-sync-policy-choices";
import { MemberSyncPolicyService } from "../../../../services/member/member-sync-policy.service";
import { Logger, LoggerFactory } from "../../../../services/logger-factory.service";
import { SortableTableComponent } from "../../../../modules/common/sortable-table/sortable-table.component";
import { SortableTableCellDirective } from "../../../../modules/common/sortable-table/sortable-table-cell.directive";
import { SortableTableColumn } from "../../../../modules/common/sortable-table/sortable-table.model";

interface PolicyFieldRow {
  field: AuditField;
  fieldLabel: string;
  choiceKey: string;
  choiceLabel: string;
  choices: MemberSyncFieldChoice[];
}

@Component({
  selector: "app-member-sync-policy-settings",
  imports: [FormsModule, SortableTableComponent, SortableTableCellDirective],
  template: `
    <div class="row thumbnail-heading-frame">
      <div class="thumbnail-heading">Member sync policy</div>
      <div class="col-sm-12">
        <p class="form-text text-muted mb-3">
          The sync policy for each member field when member data arrives from Head Office (Insight Hub upload or
          Ramblers Team Emails). Members can't edit fields whose sync policy is Always Head Office value.
          Saved with the rest of the System Settings.
        </p>
        <div class="row mb-3">
          <div class="col-md-6">
            <label for="member-sync-default-mode">How to handle member data</label>
            <select id="member-sync-default-mode" class="form-select"
                    [ngModel]="policy.defaultMode"
                    (ngModelChange)="setDefaultMode($event)">
              @for (choice of defaultChoices; track choice.key) {
                <option [ngValue]="choice.mode">{{ choice.label }}</option>
              }
            </select>
          </div>
        </div>
        <app-sortable-table [columns]="columns" [rows]="rows" defaultSortKey="fieldLabel"
                            [trackBy]="trackRow" emptyMessage="No fields">
          <ng-template appSortableTableCell="fieldLabel" let-row>
            <span [title]="row.field.fieldName">{{ row.fieldLabel }}</span>
          </ng-template>
          <ng-template appSortableTableCell="choiceLabel" let-row>
            <select class="form-select form-select-sm"
                    [attr.aria-label]="row.fieldLabel"
                    [ngModel]="row.choiceKey"
                    (ngModelChange)="setChoice(row.field, $event)">
              @for (choice of row.choices; track choice.key) {
                <option [ngValue]="choice.key">{{ choice.label }}</option>
              }
            </select>
          </ng-template>
        </app-sortable-table>
      </div>
    </div>
  `
})
export class MemberSyncPolicySettings implements OnInit, OnDestroy {

  private logger: Logger = inject(LoggerFactory).createLogger("MemberSyncPolicySettings", NgxLoggerLevel.ERROR);
  private memberSyncPolicyService = inject(MemberSyncPolicyService);

  policy: MemberSyncPolicy = normalisedMemberSyncPolicy(null);
  rows: PolicyFieldRow[] = [];
  protected readonly fieldChoices: MemberSyncFieldChoice[] = MEMBER_SYNC_FIELD_CHOICES;
  protected readonly defaultChoices: MemberSyncFieldChoice[] = MEMBER_SYNC_DEFAULT_CHOICES;
  protected readonly trackRow = (_index: number, row: PolicyFieldRow) => row.field.fieldName;
  protected readonly columns: SortableTableColumn<PolicyFieldRow>[] = [
    {key: "fieldLabel", label: "Field", sortKey: "fieldLabel"},
    {key: "choiceLabel", label: "Sync policy", sortKey: "choiceLabel"}
  ];

  private subscriptions: Subscription[] = [];

  async ngOnInit() {
    this.refreshRows();
    await this.memberSyncPolicyService.refresh();
    this.subscriptions.push(this.memberSyncPolicyService.events().subscribe(value => {
      this.policy = normalisedMemberSyncPolicy(value);
      this.refreshRows();
      this.logger.info("policy received", this.policy);
    }));
  }

  setDefaultMode(value: MemberSyncPolicyMode): void {
    this.policy = {...this.policy, defaultMode: value};
    this.pushLocal();
  }

  setChoice(field: AuditField, key: string): void {
    const choice = this.fieldChoices.find(item => item.key === key);
    if (choice) {
      this.policy = memberSyncPolicyWithFieldChoice(this.policy, field, choice);
      this.pushLocal();
    }
  }

  private refreshRows(): void {
    this.rows = AUDIT_FIELDS.map(field => {
      const choice = memberSyncFieldChoice(this.policy, field);
      return {field, fieldLabel: startCase(field.fieldName), choiceKey: choice.key, choiceLabel: choice.label, choices: memberSyncFieldChoices(this.policy, field)};
    });
  }

  pushLocal(): void {
    this.refreshRows();
    this.memberSyncPolicyService.setLocal(this.policy);
  }

  ngOnDestroy() {
    this.subscriptions.forEach(subscription => subscription.unsubscribe());
  }
}
