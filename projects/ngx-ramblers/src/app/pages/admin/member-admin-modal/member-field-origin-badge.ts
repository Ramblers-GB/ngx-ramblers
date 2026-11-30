import { Component, Input } from "@angular/core";
import { TooltipDirective } from "ngx-bootstrap/tooltip";
import {
  MEMBER_FIELD_ORIGIN_BADGE_CLASSES,
  MEMBER_FIELD_ORIGIN_DESCRIPTIONS,
  MEMBER_FIELD_ORIGIN_LABELS,
  MemberFieldOrigin
} from "../../../models/mail.model";

@Component({
  selector: "app-member-field-origin-badge",
  standalone: true,
  imports: [TooltipDirective],
  template: `<span [class]="badgeClass()" [tooltip]="tooltip()" container="body"></span>@if (showLabel) {<span class="member-field-origin-label">{{ label() }}</span>}`,
  styles: [`
    .member-field-origin-badge
      display: inline-block
      width: 20px
      height: 12px
      padding: 0
      border-radius: 6px
      vertical-align: middle
      cursor: help
    .member-field-origin-label
      margin-left: 4px
      margin-right: 10px
      white-space: nowrap
  `]
})
export class MemberFieldOriginBadge {
  @Input() origin: MemberFieldOrigin;
  @Input() showLabel = false;

  label(): string {
    return MEMBER_FIELD_ORIGIN_LABELS[this.origin];
  }

  tooltip(): string {
    return `${this.label()}: ${MEMBER_FIELD_ORIGIN_DESCRIPTIONS[this.origin]}`;
  }

  badgeClass(): string {
    return `member-field-origin-badge ms-1 ${MEMBER_FIELD_ORIGIN_BADGE_CLASSES[this.origin]}`;
  }
}
