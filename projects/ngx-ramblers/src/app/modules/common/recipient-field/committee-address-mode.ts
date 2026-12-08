import { Component, EventEmitter, Input, Output } from "@angular/core";
import { RecipientAddressMode } from "../../../models/email-composer.model";

@Component({
  selector: "app-committee-address-mode",
  template: `
    <label class="recipient-save" [for]="inputId">
      <input class="form-check-input" type="checkbox" [id]="inputId"
             [checked]="mode === RecipientAddressMode.COMMITTEE_ROLE"
             (change)="changed($event)">
      Send to committee role addresses
    </label>
    <small class="text-muted">{{ help }}</small>
  `
})
export class CommitteeAddressModeComponent {
  protected readonly RecipientAddressMode = RecipientAddressMode;
  @Input() inputId = "send-to-role-addresses";
  @Input() mode: RecipientAddressMode = RecipientAddressMode.PERSONAL;
  @Input() help = "";
  @Output() modeChange = new EventEmitter<RecipientAddressMode>();

  protected changed(event: Event): void {
    this.modeChange.emit((event.target as HTMLInputElement).checked ? RecipientAddressMode.COMMITTEE_ROLE : RecipientAddressMode.PERSONAL);
  }
}
