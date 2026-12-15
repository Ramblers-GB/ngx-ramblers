import { booleanAttribute, Component, EventEmitter, Input, OnDestroy, Output, ViewChild, ViewEncapsulation } from "@angular/core";
import { NgTemplateOutlet } from "@angular/common";
import { faChevronDown } from "@fortawesome/free-solid-svg-icons";
import { TooltipDirective } from "ngx-bootstrap/tooltip";
import { BsDropdownDirective, BsDropdownMenuDirective, BsDropdownToggleDirective } from "ngx-bootstrap/dropdown";
import { FontAwesomeModule } from "@fortawesome/angular-fontawesome";
import { IconDefinition } from "@fortawesome/fontawesome-svg-core";

export interface ContactAction {
  label: string;
  icon: IconDefinition;
  tooltip: string;
  href?: string;
  target?: string;
  onClick?: () => void;
  onSelect?: () => void;
}

@Component({
  selector: "app-contact-action-dropdown",
  encapsulation: ViewEncapsulation.None,
  styles: [`
    app-contact-action-dropdown
      position: relative

    app-contact-action-dropdown .contact-dropdown
      position: relative
      display: inline-block

    .contact-action-dropdown-menu
      margin-bottom: -2px
      background-color: #eeeeee
      border: 1px solid #ddd

    app-contact-action-dropdown .contact-action-button
      background: none
      border: 0
      padding: 0
      font: inherit
      color: inherit
      cursor: pointer

    app-contact-action-dropdown .contact-action-menu-toggle
      margin-left: 0.25rem
      font-size: 0.8em

    .contact-action-dropdown-menu .dropdown-item
      text-decoration: none !important
      background-image: none !important
      background-color: #eeeeee
      font-weight: bold
      color: inherit
  `],
  template: `
    <div class="contact-dropdown" dropdown dropup container="body"
         (mouseenter)="showDropdown()" (mouseleave)="scheduleHide()"
         #dropdownRef="bs-dropdown">
      <ng-template #labelContent><ng-content/></ng-template>
      @if (split) {
        @if (href) {
          <a class="tooltip-link" [href]="href" [attr.target]="target" rel="noopener" (click)="labelClick.emit()">
            <ng-container [ngTemplateOutlet]="labelContent"/>
          </a>
        } @else {
          <button type="button" class="tooltip-link contact-action-button" (click)="labelClick.emit()">
            <ng-container [ngTemplateOutlet]="labelContent"/>
          </button>
        }
        <button type="button" dropdownToggle class="contact-action-button contact-action-menu-toggle" [attr.aria-label]="menuLabel">
          <fa-icon [icon]="faChevronDown"/>
        </button>
      } @else {
        <a dropdownToggle class="tooltip-link" [attr.href]="href" [attr.target]="href ? target : null" [attr.rel]="href ? 'noopener' : null" (click)="labelClick.emit()">
          <ng-container [ngTemplateOutlet]="labelContent"/>
        </a>
      }
      <ul *dropdownMenu class="dropdown-menu contact-action-dropdown-menu"
          (mouseenter)="showDropdown()" (mouseleave)="scheduleHide()">
        @for (action of actions; track action.label) {
          <li>
            @if (action.onClick) {
              <a class="dropdown-item" href="javascript:void(0)"
                 (click)="invoke($event, action)"
                 container="body" [tooltip]="action.tooltip" placement="right">
                <fa-icon [icon]="action.icon" class="fa-icon me-2"/>{{ action.label }}
              </a>
            } @else {
              <a class="dropdown-item"
                 [href]="action.href"
                 [target]="action.target || '_self'"
                 (click)="selected(action)"
                 container="body" [tooltip]="action.tooltip" placement="right">
                <fa-icon [icon]="action.icon" class="fa-icon me-2"/>{{ action.label }}
              </a>
            }
          </li>
        }
      </ul>
    </div>
  `,
  imports: [TooltipDirective, BsDropdownDirective, BsDropdownMenuDirective, BsDropdownToggleDirective, FontAwesomeModule, NgTemplateOutlet]
})
export class ContactActionDropdownComponent implements OnDestroy {
  @Input() actions: ContactAction[] = [];
  @Input() href: string | null = null;
  @Input() target = "_blank";
  @Input({transform: booleanAttribute}) split = false;
  @Input() menuLabel = "More choices";
  protected readonly faChevronDown = faChevronDown;
  @Output() labelClick = new EventEmitter<void>();

  private showTimeout: ReturnType<typeof setTimeout>;
  private hideTimeout: ReturnType<typeof setTimeout>;
  @ViewChild("dropdownRef") dropdownRef: BsDropdownDirective;

  invoke(event: MouseEvent, action: ContactAction) {
    event.preventDefault();
    action.onClick?.();
    this.dropdownRef?.hide();
  }

  selected(action: ContactAction) {
    action.onSelect?.();
    this.dropdownRef?.hide();
  }

  showDropdown() {
    clearTimeout(this.hideTimeout);
    clearTimeout(this.showTimeout);
    this.showTimeout = setTimeout(() => {
      this.dropdownRef?.show();
    }, 350);
  }

  scheduleHide() {
    clearTimeout(this.showTimeout);
    this.hideTimeout = setTimeout(() => {
      this.dropdownRef?.hide();
    }, 200);
  }

  ngOnDestroy() {
    clearTimeout(this.showTimeout);
    clearTimeout(this.hideTimeout);
  }
}
