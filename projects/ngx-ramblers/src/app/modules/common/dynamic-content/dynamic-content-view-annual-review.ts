import { Component, effect, inject, input, signal } from "@angular/core";
import { NgxLoggerLevel } from "ngx-logger";
import { AnnualReviewContent } from "../../../models/annual-review.model";
import { AnnualReviewService } from "../../../services/annual-review.service";
import { Logger, LoggerFactory } from "../../../services/logger-factory.service";
import { AnnualReviewViewComponent } from "../../../pages/annual-review/annual-review-view";

@Component({
  selector: "app-dynamic-content-view-annual-review",
  template: `
    @if (content()?.sections?.length) {
      <app-annual-review-view [content]="content()"/>
    } @else if (content()) {
      <p>{{ content().review.title }} {{ content().review.year }} will be published here.</p>
    }
  `,
  imports: [AnnualReviewViewComponent]
})
export class DynamicContentViewAnnualReview {
  private annualReviewService = inject(AnnualReviewService);
  private logger: Logger = inject(LoggerFactory).createLogger("DynamicContentViewAnnualReview", NgxLoggerLevel.ERROR);
  readonly path = input<string>();
  readonly content = signal<AnnualReviewContent | null>(null);

  constructor() {
    effect(() => {
      const path = this.path();
      if (path) {
        void this.load(path);
      }
    });
  }

  private async load(path: string): Promise<void> {
    try {
      this.content.set(await this.annualReviewService.published(path));
    } catch (error) {
      this.logger.warn("no annual review for", path, error);
    }
  }
}
