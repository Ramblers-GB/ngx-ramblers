import { Component, EventEmitter, Input, Output } from "@angular/core";
import { FontAwesomeModule } from "@fortawesome/angular-fontawesome";
import {
  faChevronDown,
  faChevronUp,
  faImage,
  faMountainSun,
  faPhotoFilm,
  faSliders,
  faTableCells,
  faTimeline
} from "@fortawesome/free-solid-svg-icons";
import { TooltipDirective } from "ngx-bootstrap/tooltip";
import { ALBUM_GAP_LABELS, ALBUM_LAYOUT_CHOICES, AlbumViewChoice } from "../../models/album-toolbar.model";
import { AlbumView, GridLayoutMode } from "../../models/content-text.model";
import { BadgeStepperComponent } from "../../modules/common/badge-button/badge-stepper";

@Component({
  selector: "app-album-toolbar",
  styles: [`
    :host
      display: block
      container-type: inline-size
      margin-bottom: var(--space-4)

    .toolbar-row
      display: flex
      flex-wrap: wrap
      align-items: center
      justify-content: space-between
      gap: var(--space-3)

    .toolbar-views
      box-shadow: 0 1px 3px rgba(15, 23, 42, 0.06)

    .toolbar-views .control-pill-btn
      min-height: 38px
      transition: background-color 0.15s ease

    .control-pill-btn:focus-visible,
    .layout-choice:focus-visible
      outline: 2px solid var(--focus-color)
      outline-offset: 2px

    .toolbar-actions
      display: flex
      flex-wrap: wrap
      align-items: center
      gap: var(--space-2)

    .toolbar-options
      display: flex
      flex-wrap: wrap
      align-items: flex-start
      gap: var(--space-4) var(--space-6)
      margin-top: var(--space-3)
      padding: var(--space-4) var(--space-5)
      border: 1px solid var(--rsm-border)
      border-radius: 16px
      background: var(--rsm-panel-bg)
      box-shadow: 0 6px 20px rgba(15, 23, 42, 0.07)

    .option-label
      margin-bottom: var(--space-2)
      color: var(--rsm-muted)
      font-size: 0.85rem
      font-weight: 600

    .option-titles .control-pill-btn
      min-height: 35px

    .layout-choices
      display: flex
      gap: var(--space-2)

    .layout-choice
      display: flex
      flex-direction: column
      align-items: center
      gap: var(--space-2)
      min-width: 84px
      padding: var(--space-3) var(--space-3) var(--space-2)
      border: 1px solid var(--rsm-border)
      border-radius: 12px
      background: transparent
      color: var(--rsm-text)
      font-size: 0.85rem
      font-weight: 600
      line-height: 1.2
      transition: border-color 0.15s ease, background-color 0.15s ease

    .layout-choice svg
      width: 48px
      height: 34px
      fill: #c3c6ca
      transition: fill 0.15s ease

    .layout-choice:hover
      border-color: var(--ramblers-colour-sunrise)

    .layout-choice.active
      border-color: #d99c0a
      background: #fff8e6
      box-shadow: inset 0 0 0 1px #d99c0a

    .layout-choice.active svg
      fill: var(--ramblers-colour-sunrise)

    @container (max-width: 700px)
      .toolbar-views
        display: grid
        grid-template-columns: repeat(5, minmax(0, 1fr))
        width: 100%
        border-radius: 16px

      .toolbar-views .control-pill-btn
        flex-direction: column
        justify-content: center
        gap: 4px
        min-height: 54px
        padding: 6px 0
        border-radius: 12px
        font-size: clamp(0.64rem, 2.9cqi, 0.9rem)

      .toolbar-actions
        width: 100%

      .toolbar-actions ::ng-deep .gold-pill-btn
        flex: 1 1 0
        white-space: nowrap

      .toolbar-options
        display: grid
        grid-template-columns: repeat(2, minmax(0, 1fr))
        gap: var(--space-4) var(--space-3)
        padding: var(--space-4)

      .option-layout
        grid-column: 1 / -1

      .layout-choices
        display: grid
        grid-template-columns: repeat(4, minmax(0, 1fr))

      .layout-choice
        min-width: 0
        padding: var(--space-3) 2px var(--space-2)
        font-size: 0.75rem

      .layout-choice svg
        max-width: 70%
  `],
  template: `
    <div class="toolbar-row">
      <div class="control-pill toolbar-views" role="group" aria-label="Album view">
        @for (choice of viewChoices; track choice.view) {
          <button type="button" class="control-pill-btn"
                  [class.active]="albumView === choice.view"
                  [attr.aria-pressed]="albumView === choice.view"
                  [tooltip]="choice.tooltip" container="body" [delay]="500"
                  (click)="albumViewChange.emit(choice.view)">
            <fa-icon [icon]="choice.icon"/>
            <span>{{ choice.label }}</span>
          </button>
        }
      </div>
      <div class="toolbar-actions">
        <ng-content/>
        @if (albumView === AlbumView.GRID) {
          <button type="button" class="gold-pill-btn"
                  [class.open]="optionsOpen"
                  [attr.aria-expanded]="optionsOpen"
                  (click)="optionsOpen = !optionsOpen">
            <span class="gold-pill-icon" aria-hidden="true"><fa-icon [icon]="faSliders"/></span>
            Layout options
            <fa-icon [icon]="optionsOpen ? faChevronUp : faChevronDown"/>
          </button>
        }
      </div>
    </div>
    @if (albumView === AlbumView.GRID && optionsOpen) {
      <div class="toolbar-options">
        <div class="option-layout" role="group" aria-label="Layout">
          <div class="option-label">Layout</div>
          <div class="layout-choices">
            @for (choice of layoutChoices; track choice.mode) {
              <button type="button" class="layout-choice"
                      [class.active]="layoutMode === choice.mode"
                      [attr.aria-pressed]="layoutMode === choice.mode"
                      [tooltip]="choice.tooltip" container="body" [delay]="500"
                      (click)="layoutModeChange.emit(choice.mode)">
                <svg viewBox="0 0 48 34" aria-hidden="true">
                  @for (tile of choice.tiles; track $index) {
                    <rect rx="1.5" [attr.x]="tile.x" [attr.y]="tile.y"
                          [attr.width]="tile.width" [attr.height]="tile.height"/>
                  }
                </svg>
                {{ choice.label }}
              </button>
            }
          </div>
        </div>
        <div>
          <div class="option-label">Photos across</div>
          <app-badge-stepper label="photos across" [value]="columns" [min]="1" [max]="6"
                             (valueChange)="columnsChange.emit($event)"/>
        </div>
        <div>
          <div class="option-label">Spacing</div>
          <app-badge-stepper label="spacing" [value]="gap" [min]="0" [max]="1.75" [step]="0.25"
                             [labels]="gapLabels"
                             (valueChange)="gapChange.emit($event)"/>
        </div>
        <div class="option-titles">
          <div class="option-label">Titles</div>
          <div class="control-pill" role="group" aria-label="Titles">
            <button type="button" class="control-pill-btn" [class.active]="!showTitles"
                    [attr.aria-pressed]="!showTitles" (click)="showTitlesChange.emit(false)">Hide</button>
            <button type="button" class="control-pill-btn" [class.active]="showTitles"
                    [attr.aria-pressed]="showTitles" (click)="showTitlesChange.emit(true)">Show</button>
          </div>
        </div>
      </div>
    }
  `,
  imports: [BadgeStepperComponent, FontAwesomeModule, TooltipDirective]
})
export class AlbumToolbarComponent {
  @Input() albumView: AlbumView;
  @Input() layoutMode: GridLayoutMode;
  @Input() columns: number;
  @Input() gap: number;
  @Input() showTitles: boolean;
  @Input() optionsOpen = false;

  @Output() albumViewChange = new EventEmitter<AlbumView>();
  @Output() layoutModeChange = new EventEmitter<GridLayoutMode>();
  @Output() columnsChange = new EventEmitter<number>();
  @Output() gapChange = new EventEmitter<number>();
  @Output() showTitlesChange = new EventEmitter<boolean>();

  protected readonly AlbumView = AlbumView;
  protected readonly faSliders = faSliders;
  protected readonly faChevronUp = faChevronUp;
  protected readonly faChevronDown = faChevronDown;
  protected readonly gapLabels = ALBUM_GAP_LABELS;
  protected readonly layoutChoices = ALBUM_LAYOUT_CHOICES;
  protected readonly viewChoices: AlbumViewChoice[] = [
    {view: AlbumView.GRID, label: "Grid", tooltip: "See all the photos together", icon: faTableCells},
    {view: AlbumView.TIMELINE, label: "Timeline", tooltip: "See the photos in date order", icon: faTimeline},
    {view: AlbumView.GALLERY, label: "Gallery", tooltip: "See one photo with the others alongside", icon: faPhotoFilm},
    {view: AlbumView.CAROUSEL, label: "Carousel", tooltip: "See one photo at a time", icon: faImage},
    {view: AlbumView.BACKGROUNDS, label: "Backgrounds", tooltip: "See the photos as a slideshow", icon: faMountainSun}
  ];
}
