import { Component, computed, inject, input, output, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { RouterLink } from "@angular/router";
import { FontAwesomeModule } from "@fortawesome/angular-fontawesome";
import { faArrowLeft, faCheck, faRotateLeft, faXmark } from "@fortawesome/free-solid-svg-icons";
import { AnnualReviewSection, AnnualReviewSectionStatus } from "../../models/annual-review.model";
import { StoredValue } from "../../models/ui-actions.model";
import { AdminContentPath } from "../../models/admin-route-paths.model";
import { AnnualReviewService } from "../../services/annual-review.service";
import { ThumbnailHeadingFrameComponent } from "../../modules/common/thumbnail-heading-frame/thumbnail-heading-frame";

@Component({
  selector: "app-annual-review-decision",
  template: `
    <app-thumbnail-heading-frame heading="Your decision">
      @if (asking()) {
        <label class="form-label d-block" for="review-note">What needs changing?</label>
        <textarea id="review-note" class="form-control mb-2" rows="3" [(ngModel)]="note"></textarea>
        <div class="d-flex flex-wrap gap-2">
          <button type="button" class="btn btn-primary" [disabled]="busy() || unsaved() || !note.trim()" (click)="askForChanges()"><fa-icon [icon]="faRotateLeft"/> Ask for changes</button>
          <button type="button" class="btn btn-quiet" (click)="asking.set(false)"><fa-icon [icon]="faXmark"/> Cancel</button>
        </div>
      } @else {
        <p>{{ unsaved() ? "Save your own changes before you decide." : section().status === statuses.APPROVED ? "This section is approved." : "Read the section below, then approve it or ask for changes." }}</p>
        <div class="d-flex flex-wrap gap-2">
          @if (section().status === statuses.SUBMITTED) {
            <button type="button" class="btn btn-primary" [disabled]="busy() || unsaved()" (click)="approve()"><fa-icon [icon]="faCheck"/> Approve</button>
          }
          <button type="button" class="btn btn-quiet" [disabled]="busy() || unsaved()" (click)="startAsking()"><fa-icon [icon]="faRotateLeft"/> Ask for changes</button>
          <a class="btn btn-quiet" [routerLink]="'/' + managementPath" [queryParams]="managementParams()"><fa-icon [icon]="faArrowLeft"/> All sections</a>
        </div>
      }
    </app-thumbnail-heading-frame>
  `,
  imports: [FontAwesomeModule, FormsModule, RouterLink, ThumbnailHeadingFrameComponent]
})
export class AnnualReviewDecisionComponent {
  private annualReviewService = inject(AnnualReviewService);
  readonly section = input.required<AnnualReviewSection>();
  readonly unsaved = input(false);
  readonly decided = output<string>();
  readonly failed = output<string>();
  readonly asking = signal(false);
  readonly busy = signal(false);
  protected readonly managementParams = computed(() => ({[StoredValue.REVIEW]: this.section().reviewId}));
  note = "";
  protected readonly statuses = AnnualReviewSectionStatus;
  protected readonly managementPath = AdminContentPath.ANNUAL_REVIEWS;
  protected readonly faArrowLeft = faArrowLeft;
  protected readonly faCheck = faCheck;
  protected readonly faRotateLeft = faRotateLeft;
  protected readonly faXmark = faXmark;

  startAsking(): void {
    this.note = this.section().reviewNote || "";
    this.asking.set(true);
  }

  approve(): Promise<void> {
    return this.decide({status: AnnualReviewSectionStatus.APPROVED, reviewNote: ""}, "The section has been approved.");
  }

  askForChanges(): Promise<void> {
    return this.decide({status: AnnualReviewSectionStatus.CHANGES_REQUESTED, reviewNote: this.note.trim()}, "The section is open again, with your note at the top. Let the contributor know.");
  }

  private async decide(changes: Partial<AnnualReviewSection>, message: string): Promise<void> {
    this.busy.set(true);
    try {
      await this.annualReviewService.updateSection(this.section().id, {...changes, updatedAt: this.section().updatedAt});
      this.asking.set(false);
      this.decided.emit(message);
    } catch (error) {
      this.failed.emit(this.annualReviewService.errorMessage(error));
    } finally {
      this.busy.set(false);
    }
  }
}
