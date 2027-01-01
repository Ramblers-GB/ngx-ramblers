import { Component, computed, inject, input, output, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { FontAwesomeModule } from "@fortawesome/angular-fontawesome";
import { faSave } from "@fortawesome/free-solid-svg-icons";
import { keys, omitBy, toPairs, values } from "es-toolkit/compat";
import { AnnualReview, AnnualReviewFrontPageEdit, AnnualReviewPhoto } from "../../../models/annual-review.model";
import { DateValue } from "../../../models/date.model";
import { DatePicker } from "../../../date-and-time/date-picker";
import { AnnualReviewService } from "../../../services/annual-review.service";
import { UrlService } from "../../../services/url.service";
import { ThumbnailHeadingFrameComponent } from "../../../modules/common/thumbnail-heading-frame/thumbnail-heading-frame";
import { TiptapMarkdownEditor } from "../../../modules/common/tiptap-editor/tiptap-markdown-editor";
import { AnnualReviewFiguresEditorComponent } from "../../annual-review/annual-review-figures-editor";
import { AnnualReviewPhotoUploadComponent } from "../../annual-review/annual-review-photo-upload";

@Component({
  selector: "app-annual-review-front-page-editor",
  template: `
    @if (draft(); as current) {
      <app-thumbnail-heading-frame heading="Cover">
        <div class="row">
          <div class="col-md-6">
            @if (current.cover; as cover) {
              <img class="cover-preview mb-2" [src]="source(cover)" [alt]="cover.caption || 'Cover photo'"/>
              <label class="form-label" for="cover-caption">Cover photo caption</label>
              <input id="cover-caption" type="text" class="form-control mb-3" maxlength="600" [ngModel]="cover.caption" (ngModelChange)="change({cover: withCaption(cover, $event)})"/>
            }
            <app-annual-review-photo-upload [url]="photoUrl" [multiple]="false" [label]="current.cover ? 'Replace cover photo' : 'Add cover photo'"
                                            (added)="change({cover: $event})" (failed)="failed.emit($event)"/>
          </div>
          <div class="col-md-6">
            <label class="form-label" for="review-organisation">Organisation</label>
            <input id="review-organisation" type="text" class="form-control mb-3" [ngModel]="current.organisation" (ngModelChange)="change({organisation: $event})"/>
            <label class="form-label" for="review-title">Title</label>
            <input id="review-title" type="text" class="form-control mb-3" [ngModel]="current.title" (ngModelChange)="change({title: $event})"/>
            <label class="form-label" for="review-event">Meeting details for the cover</label>
            <textarea id="review-event" class="form-control mb-3" rows="3" [ngModel]="current.eventText" (ngModelChange)="change({eventText: $event})"></textarea>
            <span class="form-label d-block">Sections are needed by</span>
            <app-date-picker startOfDay [value]="current.deadline" (change)="deadlineChanged($event)"/>
          </div>
        </div>
      </app-thumbnail-heading-frame>
      <app-thumbnail-heading-frame heading="Introduction and numbers">
        <span class="form-label d-block">Introduction</span>
        <app-tiptap-markdown-editor class="d-block mb-3" [value]="current.introduction || ''" (valueChange)="change({introduction: $event})" placeholder="A short welcome"/>
        <span class="form-label d-block">The year in numbers</span>
        <app-annual-review-figures-editor [figures]="current.figures || []" (figuresChange)="change({figures: $event})"/>
      </app-thumbnail-heading-frame>
      <app-thumbnail-heading-frame heading="Credits">
        <app-tiptap-markdown-editor [value]="current.credits || ''" (valueChange)="change({credits: $event})" placeholder="Who edited the review, photo credits, charity number"/>
      </app-thumbnail-heading-frame>
      <div class="d-grid d-sm-flex">
        <button type="button" class="btn btn-primary" [disabled]="saving() || !unsaved()" (click)="save()"><fa-icon [icon]="faSave"/> Save front page</button>
      </div>
    }
  `,
  styles: [`
    .cover-preview
      display: block
      width: 100%
      height: auto
  `],
  imports: [AnnualReviewFiguresEditorComponent, AnnualReviewPhotoUploadComponent, DatePicker, FontAwesomeModule, FormsModule, ThumbnailHeadingFrameComponent, TiptapMarkdownEditor]
})
export class AnnualReviewFrontPageEditorComponent {
  private annualReviewService = inject(AnnualReviewService);
  private urlService = inject(UrlService);
  readonly review = input.required<AnnualReview>();
  readonly saved = output<AnnualReview>();
  readonly failed = output<string>();
  private readonly reviewId = computed(() => this.review().id);
  private readonly edits = signal<Record<string, AnnualReviewFrontPageEdit>>({});
  readonly changes = computed<Partial<AnnualReview>>(() => this.edits()[this.reviewId()]?.changes || {});
  readonly draft = computed<AnnualReview>(() => ({...this.review(), ...this.changes()}));
  readonly saving = signal(false);
  readonly unsaved = computed(() => keys(this.changes()).length > 0);
  readonly anyUnsaved = computed(() => values(this.edits()).some(edit => keys(edit.changes).length > 0));
  protected readonly photoUrl = this.annualReviewService.photoUrl();
  protected readonly faSave = faSave;

  change(change: Partial<AnnualReview>): void {
    if (toPairs(change).some(([key, value]) => (this.draft()[key as keyof AnnualReview] || "") !== (value || ""))) {
      const basedOn = this.unsaved() ? this.edits()[this.reviewId()].basedOn : this.review().updatedAt ?? null;
      this.edits.update(edits => ({...edits, [this.reviewId()]: {basedOn, changes: {...this.changes(), ...change}}}));
    }
  }

  deadlineChanged(date: DateValue | null): void {
    this.change({deadline: date?.value ?? null});
  }

  withCaption(cover: AnnualReviewPhoto, caption: string): AnnualReviewPhoto {
    return {...cover, caption};
  }

  source(photo: AnnualReviewPhoto): string {
    return this.urlService.imageSource(photo.imageSource);
  }

  async save(): Promise<void> {
    const id = this.reviewId();
    const {basedOn, changes: sent} = this.edits()[id];
    this.saving.set(true);
    try {
      const saved = await this.annualReviewService.update(id, {...sent, updatedAt: basedOn});
      this.saved.emit(saved);
      this.edits.update(edits => ({...edits, [id]: {basedOn: saved.updatedAt, changes: omitBy(edits[id].changes, (value, key) => value === sent[key as keyof AnnualReview])}}));
    } catch (error) {
      this.failed.emit(this.annualReviewService.errorMessage(error));
    } finally {
      this.saving.set(false);
    }
  }
}
