import { Component, computed, effect, inject, OnDestroy, OnInit, signal } from "@angular/core";
import { DOCUMENT } from "@angular/common";
import { ActivatedRoute } from "@angular/router";
import { FontAwesomeModule } from "@fortawesome/angular-fontawesome";
import { faCircleExclamation } from "@fortawesome/free-solid-svg-icons";
import { Subscription } from "rxjs";
import { AnnualReview, AnnualReviewContent, AnnualReviewRouteParam } from "../../models/annual-review.model";
import { StoredValue } from "../../models/ui-actions.model";
import { QUERY_BOOLEAN, queryValueFrom } from "../../functions/query-params";
import { AnnualReviewService } from "../../services/annual-review.service";
import { AnnualReviewAccessService } from "../../services/annual-review-access.service";
import { AnnualReviewViewComponent, PRINTING_CLASS } from "./annual-review-view";
import { AnnualReviewFullScreenToggleComponent } from "./annual-review-full-screen-toggle";
import { AnnualReviewWidthAdjusterComponent } from "./annual-review-width-adjuster";


@Component({
  selector: "app-annual-review-preview-page",
  template: `
    @if (errorMessage()) {
      <div class="alert alert-warning d-flex align-items-start mt-3">
        <fa-icon [icon]="faCircleExclamation" class="me-2"/>
        <div>
          <strong class="d-block">Preview not available</strong>
          {{ errorMessage() }}
        </div>
      </div>
    } @else {
      <app-annual-review-view [content]="content()" [printing]="printing()">
        @if (content() && annualReviewAccessService.available()) {
          <app-annual-review-width-adjuster [review]="content().review" (widthChange)="showChange({contentWidth: $event})"/>
        }
        @if (content() && annualReviewAccessService.available()) {
          <app-annual-review-full-screen-toggle [review]="content().review" (fullScreenChange)="showChange({fullScreen: $event})"/>
        }
      </app-annual-review-view>
    }
  `,
  imports: [AnnualReviewFullScreenToggleComponent, AnnualReviewViewComponent, AnnualReviewWidthAdjusterComponent, FontAwesomeModule]
})
export class AnnualReviewPreviewPageComponent implements OnInit, OnDestroy {
  private activatedRoute = inject(ActivatedRoute);
  private annualReviewService = inject(AnnualReviewService);
  protected annualReviewAccessService = inject(AnnualReviewAccessService);
  private document = inject(DOCUMENT);
  private subscriptions: Subscription[] = [];
  private readonly printParameter = signal<string | null>(null);
  readonly printing = computed(() => this.printParameter() === "true");
  readonly content = signal<AnnualReviewContent | null>(null);
  readonly errorMessage = signal<string | null>(null);
  protected readonly faCircleExclamation = faCircleExclamation;

  constructor() {
    effect(() => {
      this.document.documentElement.classList.toggle(PRINTING_CLASS, this.printing());
    });
  }

  ngOnInit(): void {
    this.subscriptions.push(this.activatedRoute.queryParamMap.subscribe(params =>
      this.printParameter.set(queryValueFrom(params, StoredValue.PRINT, QUERY_BOOLEAN))));
    this.subscriptions.push(this.activatedRoute.paramMap.subscribe(params => {
      void this.load(params.get(AnnualReviewRouteParam.TOKEN));
    }));
  }

  ngOnDestroy(): void {
    this.document.documentElement.classList.remove(PRINTING_CLASS);
    this.subscriptions.forEach(subscription => subscription.unsubscribe());
  }

  showChange(change: Partial<AnnualReview>): void {
    this.content.update(content => ({...content, review: {...content.review, ...change}}));
  }

  private async load(token: string): Promise<void> {
    try {
      this.content.set(await this.annualReviewService.preview(token, this.printing()));
    } catch (error) {
      this.errorMessage.set(this.annualReviewService.errorMessage(error));
    }
  }
}
