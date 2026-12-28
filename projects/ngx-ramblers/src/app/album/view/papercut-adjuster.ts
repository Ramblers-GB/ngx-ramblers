import { Component, ElementRef, EventEmitter, inject, Input, Output } from "@angular/core";
import { FontAwesomeModule } from "@fortawesome/angular-fontawesome";
import { faArrowsLeftRight, faChevronLeft, faChevronRight, faWandMagicSparkles } from "@fortawesome/free-solid-svg-icons";
import { PAPERCUT_PANEL_WIDTH, PapercutBackground } from "../../models/papercut.model";
import { FocalPoint } from "../../models/image-cropper.model";
import { draggedFocus, papercutPanelWidth } from "../../functions/papercut";

@Component({
  selector: "app-papercut-adjuster",
  imports: [FontAwesomeModule],
  template: `
    <div class="photo-grab" title="Drag to move the photo"
         (pointerdown)="startPhotoDrag($event)"
         (pointermove)="dragPhoto($event)"
         (pointerup)="endDrag()"
         (pointercancel)="endDrag()"></div>
    <button type="button" class="panel-handle" role="slider"
            aria-label="Panel width"
            title="Drag to change the panel width"
            [attr.aria-valuemin]="limits.min"
            [attr.aria-valuemax]="limits.max"
            [attr.aria-valuenow]="width()"
            (pointerdown)="startPanelDrag($event)"
            (pointermove)="dragPanel($event)"
            (pointerup)="endDrag()"
            (pointercancel)="endDrag()"
            (keydown.arrowLeft)="nudgePanel($event, -1)"
            (keydown.arrowRight)="nudgePanel($event, 1)">
      <fa-icon [icon]="faArrowsLeftRight"/>
    </button>
    @if (photoCount > 0) {
      <div class="photo-controls">
        @if (positioned) {
          <button type="button" title="Position this photo automatically" (click)="focalPointChange.emit(null)">
            <fa-icon [icon]="faWandMagicSparkles"/>
            <span class="ms-1">Automatic</span>
          </button>
        }
        <button type="button" aria-label="Previous photo" title="Previous photo" (click)="photoChange.emit(-1)">
          <fa-icon [icon]="faChevronLeft"/>
        </button>
        <span>{{ photoNumber }} of {{ photoCount }}</span>
        <button type="button" aria-label="Next photo" title="Next photo" (click)="photoChange.emit(1)">
          <fa-icon [icon]="faChevronRight"/>
        </button>
      </div>
    }
  `,
  styles: [`
    :host
      position: absolute
      inset: 0
      z-index: 3
      pointer-events: none

    .photo-grab
      position: absolute
      inset: 0 0 0 var(--panel-width)
      cursor: grab
      pointer-events: auto
      touch-action: none

    .photo-grab:active
      cursor: grabbing

    .panel-handle
      position: absolute
      top: 50%
      left: var(--panel-width)
      width: 32px
      height: 32px
      padding: 0
      transform: translate(-50%, -50%)
      border: 1px solid rgb(64, 65, 65)
      border-radius: 50%
      background: #fff
      color: rgb(64, 65, 65)
      font-size: 0.8rem
      cursor: col-resize
      pointer-events: auto
      touch-action: none

    .photo-controls
      position: absolute
      right: 8px
      bottom: 8px
      display: flex
      align-items: center
      gap: 0.5rem
      padding: 2px 8px
      border-radius: 4px
      background: rgba(64, 65, 65, 0.85)
      color: #fff
      font-size: 0.8rem
      pointer-events: auto

    @media (max-width: 767.98px)
      .photo-grab
        inset: 0

      .panel-handle
        display: none

      .photo-controls
        top: 8px
        bottom: auto

    .photo-controls button
      padding: 2px 4px
      border: 0
      background: transparent
      color: inherit
  `]
})
export class PapercutAdjusterComponent {
  private element: ElementRef<HTMLElement> = inject(ElementRef);
  private photoDrag: { x: number; y: number; focalPoint: FocalPoint } | null = null;
  private panelDragging = false;
  protected readonly limits = PAPERCUT_PANEL_WIDTH;
  protected readonly faArrowsLeftRight = faArrowsLeftRight;
  protected readonly faChevronLeft = faChevronLeft;
  protected readonly faChevronRight = faChevronRight;
  protected readonly faWandMagicSparkles = faWandMagicSparkles;

  @Input() papercut: PapercutBackground;
  @Input() focalPoint: FocalPoint;
  @Input() positioned: boolean;
  @Input() photo: HTMLImageElement;
  @Input() photoNumber: number;
  @Input() photoCount: number;
  @Output() focalPointChange = new EventEmitter<FocalPoint | null>();
  @Output() photoChange = new EventEmitter<number>();
  @Output() adjusting = new EventEmitter<void>();

  width(): number {
    return papercutPanelWidth(this.papercut);
  }

  startPhotoDrag(event: PointerEvent) {
    this.capture(event);
    this.photoDrag = {x: event.clientX, y: event.clientY, focalPoint: this.focalPoint};
  }

  dragPhoto(event: PointerEvent) {
    if (this.photoDrag && this.photo?.naturalWidth) {
      this.focalPointChange.emit(draggedFocus(this.photoDrag.focalPoint,
        {x: event.clientX - this.photoDrag.x, y: event.clientY - this.photoDrag.y},
        {width: this.photo.clientWidth, height: this.photo.clientHeight},
        {width: this.photo.naturalWidth, height: this.photo.naturalHeight}));
    }
  }

  startPanelDrag(event: PointerEvent) {
    this.capture(event);
    this.panelDragging = true;
  }

  dragPanel(event: PointerEvent) {
    if (this.panelDragging) {
      const frame = this.element.nativeElement.getBoundingClientRect();
      this.changeWidth((event.clientX - frame.left) / frame.width * 100);
    }
  }

  nudgePanel(event: Event, change: number) {
    event.preventDefault();
    this.changeWidth(this.width() + change);
  }

  endDrag() {
    this.photoDrag = null;
    this.panelDragging = false;
  }

  private changeWidth(width: number) {
    this.papercut.panelWidth = papercutPanelWidth(this.papercut, Math.round(width));
  }

  private capture(event: PointerEvent) {
    event.preventDefault();
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    this.adjusting.emit();
  }
}
