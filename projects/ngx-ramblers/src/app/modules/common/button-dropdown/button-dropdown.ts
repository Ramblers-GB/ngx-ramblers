import { Component, ElementRef, inject, Input, output, viewChild } from "@angular/core";
import { coerceBooleanProperty } from "@angular/cdk/coercion";
import { NgClass, NgTemplateOutlet } from "@angular/common";
import { RouterLink } from "@angular/router";
import { IconDefinition } from "@fortawesome/fontawesome-common-types";
import { faCheck, faChevronDown, faChevronRight } from "@fortawesome/free-solid-svg-icons";
import { BsDropdownDirective, BsDropdownMenuDirective, BsDropdownToggleDirective } from "ngx-bootstrap/dropdown";
import { FontAwesomeModule } from "@fortawesome/angular-fontawesome";
import { TooltipDirective } from "ngx-bootstrap/tooltip";
import {
  ButtonDropdownContainer,
  ButtonDropdownItem,
  ButtonDropdownItemType,
  ButtonDropdownPlacement
} from "../../../models/button-dropdown.model";
import { TOOLTIP_SHOW_DELAY_MS } from "../tooltip-config";

const MENU_SCREEN_MARGIN_PX = 16;
const MENU_WITH_TOOLTIP_WIDTH_PX = 700;

@Component({
  selector: "app-button-dropdown",
  imports: [BsDropdownDirective, BsDropdownToggleDirective, BsDropdownMenuDirective, FontAwesomeModule, TooltipDirective, RouterLink, NgClass, NgTemplateOutlet],
  host: {
    "[class.full-width]": "fullWidth",
    "[class.compact]": "compact",
    "[class.plain]": "plain"
  },
  styles: [`
    :host
      display: flex
      min-width: min-content
      position: relative
      box-sizing: border-box

    :host-context(.composer-workspace-actions)
      display: flex
      min-width: min-content
      height: var(--btn-min-height)

    :host-context(.composer-workspace-actions) .btn-group
      width: 100%
      height: 100%

    :host-context(.composer-workspace-actions) .btn-group > .btn
      padding-left: 0.75rem
      padding-right: 0.75rem

    :host-context(.composer-workspace-actions) .btn-group > .dropdown-toggle-split
      padding-left: 0
      padding-right: 0

    :host:has(.btn-group.show)
      z-index: 1100

    :host.full-width
      width: 100%
      min-width: 0

    :host.compact
      display: inline-flex
      width: auto

    :host.compact .btn-group
      flex: 0 0 auto
      width: auto

    :host.compact .btn-group > .btn
      min-height: var(--btn-min-height)
      height: var(--btn-min-height)
      padding-top: 0
      padding-bottom: 0
      padding-left: 0.5rem
      padding-right: 0.5rem
      gap: var(--space-2)
      justify-content: flex-start
    :host.plain .btn-group > .btn,
    :host.plain .btn-group:hover > .btn:not(:disabled),
    :host.plain .btn-group.show > .btn:not(:disabled),
    :host.plain .btn-group:focus-within > .btn:not(:disabled)
      color: var(--bs-secondary-color, #6c757d)
      background-color: transparent
      border-color: transparent
      box-shadow: none

    :host.plain .btn-group:hover > .btn:not(:disabled)
      color: #000

    :host.compact .btn-group > .dropdown-toggle-split
      flex: 0 0 var(--button-dropdown-caret-width, 1.75rem)
      width: var(--button-dropdown-caret-width, 1.75rem)
      min-width: var(--button-dropdown-caret-width, 1.75rem)
      padding-left: 0
      padding-right: 0
      justify-content: center

    .btn-group
      display: flex
      flex: 1 1 auto
      width: 100%
      max-width: 100%
      min-width: 0
      box-sizing: border-box

    :host:not(.full-width):not(.compact) .btn-group
      flex: 0 0 auto
      width: auto
      max-width: none
      min-width: min-content

    :host:not(.full-width):not(.compact) .btn-group > .btn:not(.dropdown-toggle-split)
      flex: 0 1 auto
      width: auto
      min-width: min-content

    .btn-group > .dropdown-toggle:not(.dropdown-toggle-split)
      display: inline-flex
      flex: 1 1 auto
      align-items: center
      justify-content: center
      gap: var(--space-3)
      width: 100%
      min-width: 0
      min-height: var(--btn-min-height)
      height: 100%
      padding-left: 0.75rem
      padding-right: 0.75rem
      box-sizing: border-box

    .btn-group > .btn:not(.dropdown-toggle)
      display: inline-flex
      flex: 1 1 auto
      align-items: center
      justify-content: center
      gap: var(--space-3)
      min-width: 0
      min-height: var(--btn-min-height)
      height: 100%
      padding-left: 0.75rem
      padding-right: 0.75rem
      box-sizing: border-box

    .btn-group > .dropdown-menu,
    .dropdown-menu.dropdown-menu-end
      right: 0
      left: auto

    .btn-group > .dropdown-toggle-split
      flex: 0 0 var(--button-dropdown-caret-width, 1.75rem)
      width: var(--button-dropdown-caret-width, 1.75rem)
      min-width: var(--button-dropdown-caret-width, 1.75rem)
      padding-left: 0
      padding-right: 0
      justify-content: center
      min-height: var(--btn-min-height)
      box-sizing: border-box
      position: relative
      z-index: 1

    .btn-group:hover > .btn:not(:disabled),
    .btn-group.show > .btn:not(:disabled),
    .btn-group:focus-within > .btn:not(:disabled)
      color: #000
      background-color: var(--rsm-btn-ghost-hover-bg)
      border-color: var(--rsm-btn-ghost-hover-border)

    .btn-group > .dropdown-toggle fa-icon
      display: inline-flex
      align-items: center
      justify-content: center
      flex: 0 0 1.15em
      width: 1.15em
      line-height: 1

    .btn-group > .btn:not(.dropdown-toggle) fa-icon
      display: inline-flex
      align-items: center
      justify-content: center
      flex: 0 0 1.15em
      width: 1.15em
      line-height: 1

    .btn-group > .dropdown-toggle::after
      margin-left: 0
      vertical-align: middle

    .btn-group > .dropdown-menu
      min-width: 100%
      width: max-content
      background-color: var(--bs-dropdown-bg, #fff)
      z-index: 1100

    .dropdown-item
      display: flex
      align-items: center
      gap: var(--space-3)
      white-space: nowrap

    .dropdown-item fa-icon
      display: inline-flex
      align-items: center
      justify-content: center
      flex: 0 0 1.15em
      width: 1.15em
      line-height: 1

    .dropdown-item-copy
      display: flex
      flex-direction: column
      align-items: flex-start
      justify-content: center
      min-width: max-content
      flex: 1 1 auto
      line-height: 1.25
      text-align: left

    .dropdown-item-extra
      margin-top: 0.15em
      font-size: 0.8125rem
      font-weight: 400
      color: var(--bs-secondary-color, #6c757d)

    .dropdown-item-selected
      margin-left: auto

    .dropdown-menu
      overflow-y: auto
      overscroll-behavior: contain

    .dropdown-tree-row
      display: flex
      align-items: stretch
      padding-left: calc(0.5rem + var(--dropdown-item-depth, 0) * 1.25rem)

    .dropdown-tree-row > .dropdown-item
      flex: 1 1 auto
      width: auto
      padding-left: 0.25rem

    .dropdown-tree-row > .dropdown-item > fa-icon
      color: rgb(155, 200, 171)

    .dropdown-tree-row > .dropdown-item:first-child
      margin-left: 2rem

    .dropdown-tree-row.highlighted
      background-color: rgba(155, 200, 171, 0.3)

    .dropdown-tree-action
      display: inline-flex
      align-items: center
      align-self: center
      gap: var(--space-2)
      flex: 0 0 auto
      margin: 0 0.5rem
      white-space: nowrap

    .dropdown-tree-toggle
      flex: 0 0 2rem
      padding: 0
      border: 0
      background: transparent
      color: var(--bs-secondary-color, #6c757d)

    .dropdown-tree-toggle:hover
      color: #000
      background-color: var(--bs-dropdown-link-hover-bg, #f8f9fa)
  `],
  template: `
    <div class="btn-group" [class.w-100]="fullWidth" [ngClass]="groupClass"
         dropdown
         [dropup]="dropUp"
         [container]="container"
         [placement]="placement"
         [insideClick]="insideClick"
         (onShown)="onMenuShown()"
         [isDisabled]="disabled">
      @if (hasDefaultAction()) {
        <button type="button"
                class="{{ buttonClass }}"
                [disabled]="disabled"
                [tooltip]="tooltip"
                [container]="tooltipContainer || 'body'"
                [delay]="tooltipDelay ?? TOOLTIP_SHOW_DELAY_MS"
                [adaptivePosition]="false"
                [placement]="tooltipPlacement"
                [attr.aria-label]="ariaLabel || tooltip || label"
                (click)="onFaceClick($event)">
          @if (icon) {
            <fa-icon [icon]="icon" [animation]="iconSpin ? 'spin' : undefined"/>
          }
          @if (label) {
            <span>{{ label }}</span>
          }
        </button>
        <button type="button"
                class="dropdown-toggle dropdown-toggle-split {{ buttonClass }}"
                dropdownToggle
                [disabled]="disabled"
                [attr.aria-label]="'More ' + (label || 'options')">
        </button>
      } @else {
        <button type="button"
                class="dropdown-toggle {{ buttonClass }}"
                [class.w-100]="fullWidth"
                dropdownToggle
                [disabled]="disabled"
                [tooltip]="tooltip"
                [container]="tooltipContainer || 'body'"
                [delay]="tooltipDelay ?? TOOLTIP_SHOW_DELAY_MS"
                [adaptivePosition]="false"
                [placement]="tooltipPlacement"
                [attr.aria-label]="ariaLabel || label">
          @if (icon) {
            <fa-icon [icon]="icon" [animation]="iconSpin ? 'spin' : undefined"/>
          }
          @if (label) {
            <span>{{ label }}</span>
          }
        </button>
      }
      <ul *dropdownMenu class="dropdown-menu" [class.dropdown-menu-end]="menuEnd" [style.max-height.px]="menuMaxHeight"
          [ngClass]="menuClass" role="menu">
        @for (item of items; track item.id) {
          @if (!item.hidden) {
            @switch (item.type) {
              @case (ButtonDropdownItemType.DIVIDER) {
                <li class="dropdown-divider" [ngClass]="item.itemClass"></li>
              }
              @case (ButtonDropdownItemType.HEADER) {
                <li class="dropdown-header">
                  <span class="dropdown-item-copy">
                    <span>{{ item.label }}</span>
                    @if (item.extraLabel) {
                      <span class="dropdown-item-extra">{{ item.extraLabel }}</span>
                    }
                  </span>
                </li>
              }
              @default {
                <li role="menuitem" [class.dropdown-tree-row]="inTree(item)" [class.highlighted]="item.highlighted" [style.--dropdown-item-depth]="item.depth">
                  @if (item.expandable) {
                    <button type="button" class="dropdown-tree-toggle"
                            [attr.aria-expanded]="!!item.expanded"
                            [attr.aria-label]="(item.expanded ? 'Collapse ' : 'Expand ') + item.label"
                            (click)="toggleItem(item, $event)">
                      <fa-icon [icon]="item.expanded ? faChevronDown : faChevronRight"/>
                    </button>
                  }
                  @if (item.routerLink) {
                    <a class="dropdown-item" [class.text-danger]="item.danger"
                       [class.disabled]="item.disabled" [ngClass]="item.itemClass"
                       [routerLink]="item.routerLink" [queryParams]="item.queryParams"
                       [tooltip]="itemTooltip(item)" [placement]="itemTooltipPlacement(item)" container="body" boundariesElement="viewport">
                      <ng-container *ngTemplateOutlet="itemBody; context: {$implicit: item}"/>
                    </a>
                  } @else if (item.href) {
                    <a class="dropdown-item" [class.text-danger]="item.danger"
                       [class.disabled]="item.disabled" [ngClass]="item.itemClass"
                       [href]="item.href" [target]="item.target || '_self'" [attr.rel]="item.rel"
                       [tooltip]="itemTooltip(item)" [placement]="itemTooltipPlacement(item)" container="body" boundariesElement="viewport">
                      <ng-container *ngTemplateOutlet="itemBody; context: {$implicit: item}"/>
                    </a>
                  } @else {
                    <button type="button" class="dropdown-item"
                            [class.text-danger]="item.danger"
                            [ngClass]="item.itemClass" [disabled]="item.disabled"
                            [tooltip]="itemTooltip(item)" [placement]="itemTooltipPlacement(item)" container="body" boundariesElement="viewport"
                            (click)="inTree(item) ? openItem(item, $event) : choose(item)">
                      <ng-container *ngTemplateOutlet="itemBody; context: {$implicit: item}"/>
                    </button>
                    @if (item.action; as action) {
                      <button type="button" class="btn btn-sm btn-primary dropdown-tree-action"
                              [attr.aria-label]="action.label + ': ' + item.label" (click)="choose(item)">
                        <fa-icon [icon]="action.icon"/>{{ action.label }}
                      </button>
                    }
                  }
                </li>
              }
            }
          }
        }
      </ul>
    </div>
    <ng-template #itemBody let-item>
      @if (item.icon) {
        <fa-icon [icon]="item.icon"/>
      }
      <span class="dropdown-item-copy">
        <span>{{ item.label }}</span>
        @if (item.extraLabel) {
          <span class="dropdown-item-extra">{{ item.extraLabel }}</span>
        }
      </span>
      @if (item.selected) {
        <fa-icon [icon]="faCheck" class="dropdown-item-selected"/>
      }
    </ng-template>
  `
})
export class ButtonDropdownComponent {
  @Input() label: string = null;
  @Input() icon: IconDefinition = null;
  @Input() items: ButtonDropdownItem[] = [];
  @Input() buttonClass = "btn btn-quiet";
  @Input() groupClass: string = null;
  @Input() menuClass: string = null;
  @Input() tooltip: string = null;
  @Input() tooltipContainer: string = null;
  @Input() tooltipDelay: number = null;
  @Input() tooltipPlacement = "top";
  @Input() ariaLabel: string = null;
  @Input() container: ButtonDropdownContainer | string = null;
  @Input() placement: ButtonDropdownPlacement | string = null;
  @Input() defaultItemId: string = null;
  readonly itemSelect = output<string>();
  readonly itemToggle = output<string>();
  readonly itemOpen = output<string>();
  readonly menuShown = output<void>();
  private host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected menuMaxHeight: number = null;
  protected roomierSide = "left";
  protected roomForItemTooltips = true;
  private dropdown = viewChild(BsDropdownDirective);
  protected disabled = false;
  protected dropUp = false;
  protected fullWidth = false;
  protected compact = false;
  protected plain = false;
  protected insideClick = false;
  protected menuEnd = true;
  protected iconSpin = false;
  protected readonly ButtonDropdownItemType = ButtonDropdownItemType;
  protected readonly faCheck = faCheck;
  protected readonly faChevronDown = faChevronDown;
  protected readonly faChevronRight = faChevronRight;

  protected itemTooltip(item: ButtonDropdownItem): string | null {
    return this.roomForItemTooltips ? item.tooltip : null;
  }

  protected itemTooltipPlacement(item: ButtonDropdownItem): string {
    return item.tooltipPlacement || this.roomierSide;
  }

  @Input("disabled") set disabledValue(value: boolean) {
    this.disabled = coerceBooleanProperty(value);
  }

  @Input("dropup") set dropupValue(value: boolean) {
    this.dropUp = coerceBooleanProperty(value);
  }

  @Input("fullWidth") set fullWidthValue(value: boolean) {
    this.fullWidth = coerceBooleanProperty(value);
  }

  @Input("compact") set compactValue(value: boolean) {
    this.compact = coerceBooleanProperty(value);
  }

  @Input("plain") set plainValue(value: boolean) {
    this.plain = coerceBooleanProperty(value);
  }

  @Input("insideClick") set insideClickValue(value: boolean) {
    this.insideClick = coerceBooleanProperty(value);
  }

  @Input("menuEnd") set menuEndValue(value: boolean) {
    this.menuEnd = coerceBooleanProperty(value);
  }

  @Input("iconSpin") set iconSpinValue(value: boolean) {
    this.iconSpin = coerceBooleanProperty(value);
  }

  toggleMenu(): void {
    this.dropdown()?.toggle(true);
  }

  protected inTree(item: ButtonDropdownItem): boolean {
    return item.depth >= 0;
  }

  protected toggleItem(item: ButtonDropdownItem, event: Event): void {
    event.stopPropagation();
    this.itemToggle.emit(item.id);
  }

  protected openItem(item: ButtonDropdownItem, event: Event): void {
    event.stopPropagation();
    this.itemOpen.emit(item.id);
  }

  protected onMenuShown(): void {
    const button = this.host.nativeElement.getBoundingClientRect();
    this.menuMaxHeight = Math.max(window.innerHeight - button.bottom, button.top) - MENU_SCREEN_MARGIN_PX;
    this.roomierSide = window.innerWidth - button.right > button.left ? "right" : "left";
    this.roomForItemTooltips = Math.max(window.innerWidth - button.left, button.right) >= MENU_WITH_TOOLTIP_WIDTH_PX;
    this.menuShown.emit();
  }

  protected choose(item: ButtonDropdownItem): void {
    if (!item.disabled && !this.disabled) {
      this.itemSelect.emit(item.id);
    }
  }

  protected hasDefaultAction(): boolean {
    return !!this.resolvedDefaultItem();
  }

  protected onFaceClick(event: Event): void {
    this.chooseDefault();
    if (event.currentTarget instanceof HTMLElement) {
      event.currentTarget.blur();
    }
  }

  protected chooseDefault(): void {
    const item = this.resolvedDefaultItem();
    if (item) {
      this.choose(item);
    }
  }

  private resolvedDefaultItem(): ButtonDropdownItem {
    if (this.defaultItemId) {
      return (this.items ?? []).find(candidate => candidate.id === this.defaultItemId) ?? null;
    } else {
      return null;
    }
  }

  protected readonly TOOLTIP_SHOW_DELAY_MS = TOOLTIP_SHOW_DELAY_MS;
}
