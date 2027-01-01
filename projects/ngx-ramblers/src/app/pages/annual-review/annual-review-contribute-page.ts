import { Component, computed, HostListener, inject, OnDestroy, OnInit, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { ActivatedRoute } from "@angular/router";
import { FontAwesomeModule } from "@fortawesome/angular-fontawesome";
import { faArrowDown, faArrowUp, faCircleCheck, faCircleExclamation, faPaperPlane, faSave, faTrash } from "@fortawesome/free-solid-svg-icons";
import { isNull, toPairs } from "es-toolkit/compat";
import { Subscription } from "rxjs";
import { TabDirective, TabsetComponent } from "ngx-bootstrap/tabs";
import {
  ANNUAL_REVIEW_MAX_PHOTOS,
  AnnualReviewContribution,
  AnnualReviewContributionForm,
  AnnualReviewPhoto,
  AnnualReviewRouteParam,
  AnnualReviewSection,
  AnnualReviewSectionStatus
} from "../../models/annual-review.model";
import {
  bodyAfterPhotoRemoved,
  bodyAfterPhotosSwapped,
  bodyParagraphs,
  bodyWithPhotoPlaced,
  photoPlacement
} from "../../functions/annual-review";
import { AnnualReviewAccessService } from "../../services/annual-review-access.service";
import { AnnualReviewService } from "../../services/annual-review.service";
import { DateUtilsService } from "../../services/date-utils.service";
import { PageService } from "../../services/page.service";
import { UrlService } from "../../services/url.service";
import { TiptapMarkdownEditor } from "../../modules/common/tiptap-editor/tiptap-markdown-editor";
import { ThumbnailHeadingFrameComponent } from "../../modules/common/thumbnail-heading-frame/thumbnail-heading-frame";
import { AnnualReviewDecisionComponent } from "./annual-review-decision";
import { AnnualReviewSectionComponent } from "./annual-review-section";
import { AnnualReviewPhotoUploadComponent } from "./annual-review-photo-upload";
import { AnnualReviewFiguresEditorComponent } from "./annual-review-figures-editor";

@Component({
  selector: "app-annual-review-contribute-page",
  template: `
    @if (form(); as current) {
      <h1 class="mt-3">{{ current.section.title }}</h1>
      <p>For the {{ current.review.organisation }} {{ current.review.title }} {{ current.review.year }}.
        @if (current.review.deadline) {
          Please send your section by {{ dateUtils.displayDate(current.review.deadline) }}.
        }
      </p>
      @if (decisionNeeded()) {
        @if (decisionMessage()) {
          <div class="alert alert-warning d-flex align-items-start" role="alert">
            <fa-icon [icon]="faCircleExclamation" class="me-2"/>
            <div><strong class="d-block">That did not work</strong>{{ decisionMessage() }}</div>
          </div>
        }
        <app-annual-review-decision [section]="current.section" [unsaved]="unsaved()" (decided)="decided($event)" (failed)="decisionMessage.set($event)"/>
      }
      @if (current.section.status === statuses.CHANGES_REQUESTED && current.section.reviewNote) {
        <div class="alert alert-warning d-flex align-items-start">
          <fa-icon [icon]="faCircleExclamation" class="me-2"/>
          <div><strong class="d-block">A change has been asked for</strong>{{ current.section.reviewNote }}</div>
        </div>
      }
      @if (!current.editable) {
        <div class="alert alert-warning d-flex align-items-start">
          <fa-icon [icon]="faCircleCheck" class="me-2"/>
          <div><strong class="d-block">This section can no longer be changed here</strong>{{ current.section.status === statuses.APPROVED ? "It has been approved." : "The Annual Review has been published." }}</div>
        </div>
        <app-annual-review-section [section]="draft()"/>
      } @else {
        <tabset class="custom-tabset">
          <tab heading="Write">
            <div class="img-thumbnail thumbnail-admin-edit">
              <app-thumbnail-heading-frame heading="Your story">
                <div class="mb-3">
                  <label class="form-label" for="section-title">Title</label>
                  <input id="section-title" type="text" class="form-control" maxlength="160" [ngModel]="draft().title" (ngModelChange)="change({title: $event})"/>
                </div>
                <div class="mb-3">
                  <span class="form-label d-block">Story</span>
                  <app-tiptap-markdown-editor [value]="draft().body || ''" (valueChange)="change({body: $event})"
                                              placeholder="What did your group do this year? Who made it happen?"/>
                </div>
                <div class="mb-3">
                  <label class="form-label" for="section-summary">One-line introduction</label>
                  <input id="section-summary" type="text" class="form-control" maxlength="600" [ngModel]="draft().summary" (ngModelChange)="change({summary: $event})"/>
                </div>
                @if (draft().byline) {
                  <p class="mb-3">Written by <strong>{{ draft().byline }}</strong></p>
                }
              </app-thumbnail-heading-frame>
              <app-thumbnail-heading-frame heading="Photos">
                <p>Send the original photos, as large as you have them. The first one opens your section. You can add up to {{ maxPhotos }}.</p>
                @for (photo of photos(); track photo.imageSource; let index = $index) {
                  <div class="photo-row">
                    <img [src]="source(photo)" [alt]="photo.caption || 'Photo ' + (index + 1)"/>
                    <div class="photo-fields">
                      <label class="form-label" [for]="'caption-' + index">Caption for photo {{ index + 1 }}</label>
                      <input [id]="'caption-' + index" type="text" class="form-control mb-2" maxlength="600" [ngModel]="photo.caption" (ngModelChange)="captionChanged(index, $event)"/>
                      @if (index === 0) {
                        <p class="mb-2">Opens your section</p>
                      } @else {
                        <label class="form-label" [for]="'placement-' + index">Where it goes</label>
                        <select [id]="'placement-' + index" class="form-select mb-2" [ngModel]="placement(index)" (ngModelChange)="placePhoto(index, $event)">
                          <option [ngValue]="null">With the photos at the end</option>
                          @for (paragraph of paragraphs(); track $index) {
                            <option [ngValue]="$index + 1">After “{{ paragraph }}”</option>
                          }
                        </select>
                      }
                      <div class="d-flex flex-wrap gap-2">
                        <button type="button" class="btn btn-quiet" [disabled]="index === 0" (click)="swapPhotos(index, index - 1)"><fa-icon [icon]="faArrowUp"/> Earlier</button>
                        <button type="button" class="btn btn-quiet" [disabled]="index === photos().length - 1" (click)="swapPhotos(index, index + 1)"><fa-icon [icon]="faArrowDown"/> Later</button>
                        <button type="button" class="btn" [class.btn-quiet]="removing() !== index" [class.btn-danger]="removing() === index" (click)="removePhoto(index)">
                          <fa-icon [icon]="faTrash"/> {{ removing() === index ? "Confirm remove" : "Remove" }}</button>
                      </div>
                    </div>
                  </div>
                }
                @if (photos().length < maxPhotos) {
                  <app-annual-review-photo-upload [url]="uploadUrl()" (added)="photoAdded($event)" (failed)="errorMessage.set($event)"/>
                }
              </app-thumbnail-heading-frame>
              <app-thumbnail-heading-frame heading="Extras">
                <span class="form-label d-block">Numbers to be proud of</span>
                <app-annual-review-figures-editor [figures]="draft().figures || []" (figuresChange)="change({figures: $event})"/>
                <div class="mt-3">
                  <label class="form-label" for="section-quote">A sentence to show in large type</label>
                  <textarea id="section-quote" class="form-control" rows="2" maxlength="600" [ngModel]="draft().pullQuote" (ngModelChange)="change({pullQuote: $event})"></textarea>
                </div>
              </app-thumbnail-heading-frame>
            </div>
          </tab>
          <tab heading="See how it looks">
            <app-annual-review-section [section]="draft()"/>
          </tab>
        </tabset>
        <div class="save-bar" role="status">
          @if (errorMessage()) {
            <span class="save-message save-error"><fa-icon [icon]="faCircleExclamation"/> {{ errorMessage() }}</span>
          } @else if (savedMessage() && !unsaved()) {
            <span class="save-message"><fa-icon [icon]="faCircleCheck"/> {{ savedMessage() }}</span>
          } @else {
            <span class="save-message">{{ unsaved() ? "You have changes that are not saved" : "" }}</span>
          }
          @if (decisionNeeded()) {
            <button type="button" class="btn btn-primary" [disabled]="saving() || !unsaved()" (click)="save(false)"><fa-icon [icon]="faSave"/> Save changes</button>
          } @else {
            <button type="button" class="btn btn-quiet" [disabled]="saving() || !unsaved()" (click)="save(false)"><fa-icon [icon]="faSave"/> Save for later</button>
            <button type="button" class="btn btn-primary" [disabled]="saving() || !readyToSend()" (click)="save(true)"><fa-icon [icon]="faPaperPlane"/> Send my section</button>
          }
        </div>
      }
    } @else if (errorMessage()) {
      <div class="alert alert-warning d-flex align-items-start mt-3">
        <fa-icon [icon]="faCircleExclamation" class="me-2"/>
        <div><strong class="d-block">This page could not be opened</strong>{{ errorMessage() }}</div>
      </div>
    }
  `,
  styles: [`
    .photo-row
      display: grid
      grid-template-columns: minmax(0, 14rem) minmax(0, 1fr)
      gap: 1.25rem
      padding: 1rem 0
      border-bottom: 1px solid #dfe3e0
      margin-bottom: 1rem
      img
        width: 100%
        height: auto

    .save-bar
      position: sticky
      bottom: 0
      z-index: 10
      display: flex
      flex-wrap: wrap
      align-items: center
      justify-content: flex-end
      gap: .75rem
      padding: .75rem 1rem
      background: #fff
      border-top: 1px solid #dfe3e0

    .save-bar .btn
      margin: 0

    app-tiptap-markdown-editor
      display: block
      min-height: 8rem
      padding: .5rem .75rem
      border: 1px solid #ced4da
      border-radius: 4px

    .save-message
      flex: 1 1 14rem

    .save-error
      color: #8f1d12
      font-weight: 600

    @media (max-width: 575.98px)
      .photo-row
        grid-template-columns: 1fr
      .save-bar .btn
        flex: 1
  `],
  imports: [AnnualReviewDecisionComponent, AnnualReviewFiguresEditorComponent, AnnualReviewPhotoUploadComponent, AnnualReviewSectionComponent, FontAwesomeModule, FormsModule, TabDirective, TabsetComponent, ThumbnailHeadingFrameComponent, TiptapMarkdownEditor]
})
export class AnnualReviewContributePageComponent implements OnInit, OnDestroy {
  private activatedRoute = inject(ActivatedRoute);
  private annualReviewAccess = inject(AnnualReviewAccessService);
  private annualReviewService = inject(AnnualReviewService);
  private pageService = inject(PageService);
  private urlService = inject(UrlService);
  protected dateUtils = inject(DateUtilsService);
  private subscriptions: Subscription[] = [];
  private readonly token = signal<string>("");
  readonly form = signal<AnnualReviewContributionForm | null>(null);
  readonly draft = signal<AnnualReviewSection | null>(null);
  readonly unsaved = signal(false);
  readonly saving = signal(false);
  private readonly leaving = signal(false);
  readonly removing = signal<number | null>(null);
  readonly savedMessage = signal<string | null>(null);
  readonly errorMessage = signal<string | null>(null);
  readonly decisionMessage = signal<string | null>(null);
  readonly decisionNeeded = computed(() => this.annualReviewAccess.available()
    && [AnnualReviewSectionStatus.SUBMITTED, AnnualReviewSectionStatus.APPROVED].includes(this.form()?.section.status));
  readonly photos = computed(() => this.draft()?.photos || []);
  readonly paragraphs = computed(() => bodyParagraphs(this.draft()?.body)
    .map(paragraph => paragraph.replace(/[*_#>\\]/g, "").trim())
    .map(paragraph => paragraph.length > 60 ? `${paragraph.slice(0, 60)}…` : paragraph));
  readonly uploadUrl = computed(() => this.annualReviewService.contributionPhotoUrl(this.token()));
  readonly readyToSend = computed(() => !!this.draft()?.title?.trim() && !!(this.draft()?.body?.trim() || this.photos().length)
    && (this.unsaved() || this.form()?.section.status !== AnnualReviewSectionStatus.SUBMITTED));
  protected readonly statuses = AnnualReviewSectionStatus;
  protected readonly maxPhotos = ANNUAL_REVIEW_MAX_PHOTOS;
  protected readonly faArrowDown = faArrowDown;
  protected readonly faArrowUp = faArrowUp;
  protected readonly faCircleCheck = faCircleCheck;
  protected readonly faCircleExclamation = faCircleExclamation;
  protected readonly faPaperPlane = faPaperPlane;
  protected readonly faSave = faSave;
  protected readonly faTrash = faTrash;

  @HostListener("window:beforeunload", ["$event"])
  beforeUnload(event: BeforeUnloadEvent): void {
    if (this.unsaved()) {
      event.preventDefault();
    }
  }

  confirmNavigationAway(): boolean {
    const allowed = !this.unsaved() || this.leaving();
    if (!allowed) {
      this.leaving.set(true);
      this.errorMessage.set("Your changes are not saved. Save them first, or choose the link again to leave without them.");
    }
    return allowed;
  }

  ngOnInit(): void {
    this.subscriptions.push(this.activatedRoute.paramMap.subscribe(params => {
      this.token.set(params.get(AnnualReviewRouteParam.TOKEN));
      void this.load();
    }));
  }

  ngOnDestroy(): void {
    this.subscriptions.forEach(subscription => subscription.unsubscribe());
  }

  change(change: Partial<AnnualReviewContribution>): void {
    const changed = toPairs(change).some(([key, value]) => (this.draft()[key as keyof AnnualReviewSection] || "") !== value);
    if (changed) {
      this.draft.update(draft => ({...draft, ...change}));
      this.unsaved.set(true);
      this.leaving.set(false);
      this.errorMessage.set(null);
    }
  }

  source(photo: AnnualReviewPhoto): string {
    return this.urlService.imageSource(photo.imageSource);
  }

  photoAdded(photo: AnnualReviewPhoto): void {
    if (this.photos().length < ANNUAL_REVIEW_MAX_PHOTOS) {
      this.change({photos: [...this.photos(), photo]});
    } else {
      this.errorMessage.set(`Only ${ANNUAL_REVIEW_MAX_PHOTOS} photos fit in a section. Remove one to add another.`);
    }
  }

  captionChanged(index: number, caption: string): void {
    this.change({photos: this.photos().map((photo, position) => position === index ? {...photo, caption} : photo)});
  }

  placement(index: number): number | null {
    const paragraph = photoPlacement(this.draft().body, index + 1);
    return isNull(paragraph) ? null : Math.max(paragraph, 1);
  }

  placePhoto(index: number, paragraph: number | null): void {
    this.change({body: bodyWithPhotoPlaced(this.draft().body, index + 1, paragraph)});
  }

  swapPhotos(first: number, second: number): void {
    const photos = this.photos();
    this.removing.set(null);
    this.change({
      photos: photos.map((photo, position) => position === first ? photos[second] : position === second ? photos[first] : photo),
      body: bodyAfterPhotosSwapped(this.draft().body, first + 1, second + 1)
    });
  }

  removePhoto(index: number): void {
    if (this.removing() === index) {
      this.removing.set(null);
      this.change({
        photos: this.photos().filter((_, position) => position !== index),
        body: bodyAfterPhotoRemoved(this.draft().body, index + 1)
      });
    } else {
      this.removing.set(index);
    }
  }

  async save(submit: boolean): Promise<void> {
    const {title, summary, body, pullQuote, photos, figures, updatedAt} = this.draft();
    const sent = this.draft();
    this.saving.set(true);
    this.errorMessage.set(null);
    try {
      const saved = await this.annualReviewService.saveContribution(this.token(), {
        contribution: {title, summary, body, pullQuote, photos, figures}, submit, updatedAt: updatedAt || null
      });
      this.form.set(saved);
      if (this.draft() === sent) {
        this.draft.set(saved.section);
        this.unsaved.set(false);
      } else {
        this.draft.update(draft => ({...draft, updatedAt: saved.section.updatedAt, status: saved.section.status}));
      }
      const savedMessage = this.decisionNeeded() ? "Your changes have been saved." : "Saved. Use the same link to carry on later.";
      this.savedMessage.set(submit ? "Thank you, your section has been sent. You can still change it until it is approved." : savedMessage);
    } catch (error) {
      this.errorMessage.set(this.annualReviewService.errorMessage(error));
    } finally {
      this.saving.set(false);
    }
  }

  async decided(message: string): Promise<void> {
    this.decisionMessage.set(null);
    await this.load();
    this.savedMessage.set(message);
  }

  private async load(): Promise<void> {
    try {
      const form = await this.annualReviewService.contribution(this.token());
      this.form.set(form);
      this.draft.set(form.section);
      this.pageService.setTitle(form.review.title, form.section.title);
    } catch (error) {
      this.errorMessage.set(this.annualReviewService.errorMessage(error));
    }
  }
}
