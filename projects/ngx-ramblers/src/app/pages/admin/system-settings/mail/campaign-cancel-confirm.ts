import { Component, EventEmitter, inject, Input, Output } from "@angular/core";
import { FontAwesomeModule } from "@fortawesome/angular-fontawesome";
import { faBan, faCircleExclamation, faXmark } from "@fortawesome/free-solid-svg-icons";
import { BrevoCampaignProgress } from "../../../../models/brevo-campaign-queue.model";
import { StringUtilsService } from "../../../../services/string-utils.service";

@Component({
  selector: "app-campaign-cancel-confirm",
  imports: [FontAwesomeModule],
  template: `
    @if (campaign) {
      <div class="alert alert-warning d-flex align-items-start" role="alert">
        <fa-icon [icon]="faCircleExclamation" class="me-2 mt-1"/>
        <div>
          <strong class="d-block">Cancel the rest of {{ campaign.subject || campaign.name }}?</strong>
          <div>{{ stringUtils.pluraliseWithCount(campaign.remaining, "recipient") }} still waiting will not be sent this email. You can't undo this.</div>
          <div class="mt-2 d-flex gap-2">
            <button type="button" class="btn btn-danger btn-sm" [disabled]="busy" (click)="confirmed.emit(campaign)">
              <fa-icon [icon]="faBan" class="me-2"/>Cancel remainder
            </button>
            <button type="button" class="btn btn-quiet btn-sm" [disabled]="busy" (click)="dismissed.emit()">
              <fa-icon [icon]="faXmark" class="me-2"/>Keep sending
            </button>
          </div>
        </div>
      </div>
    }
  `
})
export class CampaignCancelConfirmComponent {
  protected stringUtils = inject(StringUtilsService);
  @Input() campaign: BrevoCampaignProgress | null = null;
  @Input() busy = false;
  @Output() confirmed = new EventEmitter<BrevoCampaignProgress>();
  @Output() dismissed = new EventEmitter<void>();
  protected readonly faBan = faBan;
  protected readonly faCircleExclamation = faCircleExclamation;
  protected readonly faXmark = faXmark;
}
