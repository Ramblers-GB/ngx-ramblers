import { Component, computed, inject, input, output, signal } from "@angular/core";
import { FontAwesomeModule } from "@fortawesome/angular-fontawesome";
import { faCircleExclamation, faCompress, faExpand } from "@fortawesome/free-solid-svg-icons";
import { AnnualReview } from "../../models/annual-review.model";
import { AnnualReviewService } from "../../services/annual-review.service";

@Component({
  selector: "app-annual-review-full-screen-toggle",
  template: `
    <button type="button" [attr.aria-label]="label()" [title]="review().fullScreen ? 'Show the review inside the website again' : 'Hide the website around the review'"
            [disabled]="saving()" (click)="toggle()">
      <fa-icon [icon]="review().fullScreen ? faCompress : faExpand"/><span>{{ label() }}</span></button>
    @if (errorMessage()) {
      <span class="toggle-error" role="alert"><fa-icon [icon]="faCircleExclamation"/> {{ errorMessage() }}</span>
    }
  `,
  styles: [`
    :host
      display: flex
      align-items: center

    button
      display: inline-flex
      align-items: center
      gap: .5rem
      min-height: 36px
      padding: 0 .8rem
      border: 1px solid #fff
      border-radius: 4px
      background: none
      color: #fff
      font-weight: 600
      line-height: 1
      white-space: nowrap
      &:hover
        background: #fff
        color: #404141

    .toggle-error
      margin-left: .5rem
      font-size: .85rem

    @media (max-width: 767.98px)
      button
        min-width: 40px
        justify-content: center
        padding: 0
      button span
        display: none
  `],
  imports: [FontAwesomeModule]
})
export class AnnualReviewFullScreenToggleComponent {
  private annualReviewService = inject(AnnualReviewService);
  readonly review = input.required<AnnualReview>();
  readonly fullScreenChange = output<boolean>();
  readonly errorMessage = signal<string | null>(null);
  readonly saving = signal(false);
  readonly label = computed(() => this.review().fullScreen ? "Exit full screen" : "Full screen");
  protected readonly faCircleExclamation = faCircleExclamation;
  protected readonly faCompress = faCompress;
  protected readonly faExpand = faExpand;

  async toggle(): Promise<void> {
    const {id, fullScreen} = this.review();
    this.saving.set(true);
    this.fullScreenChange.emit(!fullScreen);
    try {
      await this.annualReviewService.changeFullScreen(id, !fullScreen);
      this.errorMessage.set(null);
    } catch (error) {
      this.fullScreenChange.emit(!!fullScreen);
      this.errorMessage.set(`Full screen not saved. ${this.annualReviewService.errorMessage(error)}`);
    } finally {
      this.saving.set(false);
    }
  }
}
