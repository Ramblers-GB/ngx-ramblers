import { Component, inject, Input } from "@angular/core";
import { Member } from "../../../models/member.model";
import { MailListAudit, MailListAuditSource } from "../../../models/mail.model";
import { StringUtilsService } from "../../../services/string-utils.service";
import { MailLinkService } from "../../../services/mail/mail-link.service";
import { BrevoButtonComponent } from "../../../modules/common/third-parties/brevo-button";
import { DisplayDateAndTimePipe } from "../../../pipes/display-date-and-time.pipe";
import { MemberIdToFullNamePipe } from "../../../pipes/member-id-to-full-name.pipe";
import { SortableTableComponent } from "../../../modules/common/sortable-table/sortable-table.component";
import { SortableTableCellDirective } from "../../../modules/common/sortable-table/sortable-table-cell.directive";
import { SortableTableColumn } from "../../../modules/common/sortable-table/sortable-table.model";
import { DESCENDING } from "../../../models/table-filtering.model";

@Component({
  selector: "app-member-subscription-audit",
  template: `
    @if (mailLinkService.canNavigateToBrevo) {
      <div class="d-flex justify-content-end mb-2">
        <app-brevo-button button [disabled]="!member?.mail?.id"
          (click)="viewBrevoContact(member?.mail?.id)"
          [title]="linkTitle()"/>
      </div>
    }
    <app-sortable-table
      [columns]="auditColumns"
      [rows]="mailListAudits || []"
      [defaultSortKey]="'timestamp'"
      [defaultSortDirection]="DESCENDING"
      emptyMessage="No subscription changes recorded">
      <ng-template appSortableTableCell="time" let-row>{{ row.timestamp | displayDateAndTime }}</ng-template>
      <ng-template appSortableTableCell="createdBy" let-row>{{ auditSourceLabels[row.createdBy] ?? (row.createdBy | memberIdToFullName : members) }}</ng-template>
      <ng-template appSortableTableCell="audit" let-row>{{ stringUtils.stringifyObject(row.audit) }}</ng-template>
    </app-sortable-table>`,
  imports: [BrevoButtonComponent, DisplayDateAndTimePipe, MemberIdToFullNamePipe, SortableTableComponent, SortableTableCellDirective]
})
export class MemberSubscriptionAuditComponent {
  protected stringUtils = inject(StringUtilsService);
  protected mailLinkService = inject(MailLinkService);
  @Input() member: Member;
  @Input() members: Member[];
  @Input() mailListAudits: MailListAudit[];
  protected readonly DESCENDING = DESCENDING;
  protected readonly auditSourceLabels: Record<MailListAuditSource, string> = {
    [MailListAuditSource.BRANDED_UNSUBSCRIBE]: "Email unsubscribe link",
    [MailListAuditSource.BRANDED_UNSUBSCRIBE_FEEDBACK]: "Email unsubscribe feedback",
    [MailListAuditSource.BREVO_UNSUBSCRIBES_SYNC]: "Brevo sync",
    [MailListAuditSource.BREVO_EVENTS_WEBHOOK]: "Brevo webhook",
    [MailListAuditSource.BREVO_EMAIL_DENIED_SYNC]: "Brevo sync"
  };
  protected readonly auditColumns: SortableTableColumn<MailListAudit>[] = [
    {key: "time", label: "Time", sortKey: "timestamp"},
    {key: "createdBy", label: "Created By", sortKey: "createdBy"},
    {key: "audit", label: "Audit Message"}
  ];

  viewBrevoContact(id: number) {
    if (id) {
      this.mailLinkService.openUrl(this.mailLinkService.contactView(id));
    }
  }

  linkTitle(): string {
    return this.member?.mail?.id ? "View contact details In Brevo" : "Contact not yet created in Brevo";
  }
}
