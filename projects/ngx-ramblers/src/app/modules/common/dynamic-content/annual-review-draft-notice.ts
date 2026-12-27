import { Component, computed, effect, inject, input, signal } from "@angular/core";
import { RouterLink } from "@angular/router";
import { FontAwesomeModule } from "@fortawesome/angular-fontawesome";
import { faCircleInfo, faEye, faPencil } from "@fortawesome/free-solid-svg-icons";
import { NgxLoggerLevel } from "ngx-logger";
import { annualReviewName, annualReviewPreviewPath, reviewBelongsOnPage } from "../../../functions/annual-review";
import { AdminContentPath } from "../../../models/admin-route-paths.model";
import { AnnualReview } from "../../../models/annual-review.model";
import { StoredValue } from "../../../models/ui-actions.model";
import { AnnualReviewService } from "../../../services/annual-review.service";
import { Logger, LoggerFactory } from "../../../services/logger-factory.service";

@Component({
  selector: "app-annual-review-draft-notice",
  template: `
    @for (review of drafts(); track review.id) {
      <div class="alert alert-warning d-flex flex-wrap align-items-center column-gap-3 row-gap-1 py-2">
        <span class="me-auto"><fa-icon [icon]="faCircleInfo"/> <strong class="ms-1">{{ name(review) }} is a draft.</strong> Visitors can't see it until it is published.</span>
        <a class="notice-link" [routerLink]="previewPath(review)"><fa-icon [icon]="faEye"/> <span>Preview</span></a>
        <a class="notice-link" [routerLink]="managePath" [queryParams]="manageParams(review)"><fa-icon [icon]="faPencil"/> <span>Edit or publish</span></a>
      </div>
    }
  `,
  styles: [`
    .notice-link
      color: inherit
      font-size: .95rem
      white-space: nowrap
      text-decoration: none
      fa-icon
        font-size: .8em
      span
        text-decoration: underline
        text-underline-offset: .2em
      &:hover span
        text-decoration-thickness: 2px
  `],
  imports: [FontAwesomeModule, RouterLink]
})
export class AnnualReviewDraftNotice {
  private annualReviewService = inject(AnnualReviewService);
  private logger: Logger = inject(LoggerFactory).createLogger("AnnualReviewDraftNotice", NgxLoggerLevel.ERROR);
  readonly path = input<string>();
  private readonly reviews = signal<AnnualReview[]>([]);
  readonly drafts = computed(() => this.reviews().filter(review => reviewBelongsOnPage(review, this.path())));
  protected readonly name = annualReviewName;
  protected readonly previewPath = annualReviewPreviewPath;
  protected readonly managePath = `/${AdminContentPath.ANNUAL_REVIEWS}`;
  protected readonly manageParams = (review: AnnualReview) => ({[StoredValue.REVIEW]: review.id});
  protected readonly faCircleInfo = faCircleInfo;
  protected readonly faEye = faEye;
  protected readonly faPencil = faPencil;

  constructor() {
    effect(() => {
      if (this.path()) {
        void this.load();
      }
    });
  }

  private async load(): Promise<void> {
    try {
      this.reviews.set(await this.annualReviewService.draftReviews());
    } catch (error) {
      this.logger.error("draft annual reviews not loaded:", error);
    }
  }
}
