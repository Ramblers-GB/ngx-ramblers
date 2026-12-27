import { DOCUMENT } from "@angular/common";
import { Component, computed, inject, input, output, signal } from "@angular/core";
import { FontAwesomeModule } from "@fortawesome/angular-fontawesome";
import { faArrowsLeftRight, faCircleExclamation, faMinus, faPlus } from "@fortawesome/free-solid-svg-icons";
import { ANNUAL_REVIEW_MAX_WIDTH, ANNUAL_REVIEW_MIN_WIDTH, ANNUAL_REVIEW_WIDTH_STEP, AnnualReview } from "../../models/annual-review.model";
import { automaticWidth, nearestWidth } from "../../functions/annual-review";
import { AnnualReviewService } from "../../services/annual-review.service";

@Component({
  selector: "app-annual-review-width-adjuster",
  template: `
    <button type="button" aria-label="Narrower" title="Narrower" [disabled]="shownWidth() <= minimum" (click)="nudge(-step)">
      <fa-icon [icon]="faMinus"/></button>
    <button type="button" aria-label="Automatic width" title="Automatic width" [class.chosen]="automatic()" [attr.aria-pressed]="automatic()" (click)="apply(null)">
      <fa-icon [icon]="faArrowsLeftRight"/></button>
    <button type="button" aria-label="Wider" title="Wider" [disabled]="shownWidth() >= maximum" (click)="nudge(step)">
      <fa-icon [icon]="faPlus"/></button>
    @if (errorMessage()) {
      <span class="adjuster-error" role="alert"><fa-icon [icon]="faCircleExclamation"/> {{ errorMessage() }}</span>
    }
  `,
  styles: [`
    :host
      display: flex
      align-items: center

    button
      width: 26px
      height: 26px
      padding: 0
      border: 0
      border-radius: 4px
      background: none
      color: #fff
      font-size: .8rem
      line-height: 1
      &:hover:not(:disabled)
        background: rgba(255, 255, 255, .18)
      &:disabled
        opacity: .4

    .chosen
      color: #f9b104

    .adjuster-error
      margin-left: .5rem
      font-size: .85rem

    @media (max-width: 767.98px)
      :host
        display: none
  `],
  imports: [FontAwesomeModule]
})
export class AnnualReviewWidthAdjusterComponent {
  private annualReviewService = inject(AnnualReviewService);
  private window = inject(DOCUMENT).defaultView;
  private saves: Promise<void> = Promise.resolve();
  readonly review = input.required<AnnualReview>();
  readonly widthChange = output<number | null>();
  readonly errorMessage = signal<string | null>(null);
  readonly automatic = computed(() => !this.review().contentWidth);
  readonly shownWidth = computed(() => this.review().contentWidth || nearestWidth(automaticWidth(this.window.innerWidth)));
  protected readonly minimum = ANNUAL_REVIEW_MIN_WIDTH;
  protected readonly maximum = ANNUAL_REVIEW_MAX_WIDTH;
  protected readonly step = ANNUAL_REVIEW_WIDTH_STEP;
  protected readonly faArrowsLeftRight = faArrowsLeftRight;
  protected readonly faCircleExclamation = faCircleExclamation;
  protected readonly faMinus = faMinus;
  protected readonly faPlus = faPlus;

  nudge(change: number): void {
    this.apply(nearestWidth(this.shownWidth() + change));
  }

  apply(width: number | null): void {
    this.widthChange.emit(width);
    void this.save(width);
  }

  save(width: number | null): Promise<void> {
    const id = this.review().id;
    this.saves = this.saves.then(async () => {
      try {
        await this.annualReviewService.changeWidth(id, width);
        this.errorMessage.set(null);
      } catch (error) {
        this.errorMessage.set(`Width not saved. ${this.annualReviewService.errorMessage(error)}`);
      }
    });
    return this.saves;
  }
}
