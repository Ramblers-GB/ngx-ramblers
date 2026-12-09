import { Component, Input } from "@angular/core";
import { FontAwesomeModule } from "@fortawesome/angular-fontawesome";
import { AlertTarget } from "../../../models/alert-target.model";

@Component({
  selector: "app-alert-target-message",
  imports: [FontAwesomeModule],
  template: `
    @if (target?.showAlert) {
      <div class="alert {{ target.alertClass }} d-flex align-items-start mb-0" role="alert">
        <fa-icon [icon]="target.alert.icon" class="me-2 mt-1"/>
        <div>
          @if (target.alertTitle) {
            <strong class="d-block">{{ target.alertTitle }}</strong>
          }
          {{ target.alertMessage }}
        </div>
      </div>
    }
  `
})
export class AlertTargetMessageComponent {
  @Input() target: AlertTarget;
}
