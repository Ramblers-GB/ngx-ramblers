import { Component, EventEmitter, Input, Output } from "@angular/core";
import { FontAwesomeModule } from "@fortawesome/angular-fontawesome";
import { faCircleExclamation, faImages } from "@fortawesome/free-solid-svg-icons";

@Component({
  selector: "app-album-drafts-alert",
  styles: [`
    .album-drafts-alert
      display: flex
      align-items: flex-start
      gap: 0.5rem
      margin: 0 0 1rem
  `],
  template: `
    <div class="alert alert-warning album-drafts-alert">
      <fa-icon [icon]="faCircleExclamation" class="flex-shrink-0 mt-1"/>
      <div class="flex-grow-1 min-w-0">
        <strong class="d-block">{{ title }}</strong>
        <span>{{ message }}</span>
      </div>
      <button type="button" class="btn btn-primary btn-sm flex-shrink-0" (click)="review.emit()">
        <fa-icon [icon]="faImages" class="me-2"/>{{ buttonLabel }}
      </button>
    </div>
  `,
  imports: [FontAwesomeModule]
})
export class AlbumDraftsAlert {
  protected readonly faCircleExclamation = faCircleExclamation;
  protected readonly faImages = faImages;
  @Input() title: string;
  @Input() message: string;
  @Input() buttonLabel: string;
  @Output() review = new EventEmitter<void>();
}
