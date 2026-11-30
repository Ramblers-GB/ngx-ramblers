import { Component } from "@angular/core";
import { values } from "es-toolkit/compat";
import { MemberFieldOrigin } from "../../../models/mail.model";
import { MemberFieldOriginBadge } from "./member-field-origin-badge";

@Component({
  selector: "app-member-field-origin-legend",
  standalone: true,
  imports: [MemberFieldOriginBadge],
  template: `
    <div class="small text-muted mb-2">
      Data Source:
      @for (origin of origins; track origin) {
        <app-member-field-origin-badge [origin]="origin" [showLabel]="true"/>
      }
    </div>`
})
export class MemberFieldOriginLegend {
  protected readonly origins: MemberFieldOrigin[] = values(MemberFieldOrigin);
}
