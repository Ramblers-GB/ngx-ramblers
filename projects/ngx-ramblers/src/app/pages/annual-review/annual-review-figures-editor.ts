import { Component, model } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { FontAwesomeModule } from "@fortawesome/angular-fontawesome";
import { faPlus, faTrash } from "@fortawesome/free-solid-svg-icons";
import { AnnualReviewFigure } from "../../models/annual-review.model";

const MAX_FIGURES = 8;

@Component({
  selector: "app-annual-review-figures-editor",
  template: `
    @for (figure of figures(); track $index) {
      <div class="d-flex gap-2 mb-2">
        <input type="text" class="form-control figure-value" [ngModel]="figure.value" (ngModelChange)="change($index, {value: $event})"
               maxlength="20" placeholder="Number, e.g. 412" [attr.aria-label]="'Number ' + ($index + 1)"/>
        <input type="text" class="form-control" [ngModel]="figure.label" (ngModelChange)="change($index, {label: $event})"
               maxlength="60" placeholder="What it counts, e.g. walks led" [attr.aria-label]="'What number ' + ($index + 1) + ' counts'"/>
        <button type="button" class="btn btn-quiet" (click)="remove($index)" [attr.aria-label]="'Remove number ' + ($index + 1)">
          <fa-icon [icon]="faTrash"/>
        </button>
      </div>
    }
    @if (figures().length < maxFigures) {
      <button type="button" class="btn btn-quiet" (click)="add()"><fa-icon [icon]="faPlus"/> Add a number</button>
    }
  `,
  styles: [`
    .figure-value
      max-width: 11rem
  `],
  imports: [FontAwesomeModule, FormsModule]
})
export class AnnualReviewFiguresEditorComponent {
  readonly figures = model<AnnualReviewFigure[]>([]);
  protected readonly maxFigures = MAX_FIGURES;
  protected readonly faPlus = faPlus;
  protected readonly faTrash = faTrash;

  add(): void {
    this.figures.update(figures => [...figures, {value: "", label: ""}]);
  }

  change(index: number, change: Partial<AnnualReviewFigure>): void {
    this.figures.update(figures => figures.map((figure, position) => position === index ? {...figure, ...change} : figure));
  }

  remove(index: number): void {
    this.figures.update(figures => figures.filter((_, position) => position !== index));
  }
}
