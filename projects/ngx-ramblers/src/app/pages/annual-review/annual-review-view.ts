import { afterNextRender, booleanAttribute, Component, computed, effect, ElementRef, inject, Injector, input, OnDestroy, signal, untracked } from "@angular/core";
import { ActivatedRoute, Params, RouterLink } from "@angular/router";
import { FontAwesomeModule } from "@fortawesome/angular-fontawesome";
import { faArrowDown, faArrowLeft, faArrowRight, faFilePdf, faTableCells } from "@fortawesome/free-solid-svg-icons";
import { MarkdownComponent } from "ngx-markdown";
import { Subscription } from "rxjs";
import { AnnualReviewContent, AnnualReviewPhoto, AnnualReviewSection } from "../../models/annual-review.model";
import { StoredValue } from "../../models/ui-actions.model";
import { chaptersFrom, photoIsPortrait, sectionsInOrder, sectionSummary } from "../../functions/annual-review";
import { encodedQueryParams, QUERY_KEBAB, QueryParamSpecs, queryValueFrom } from "../../functions/query-params";
import { UrlService } from "../../services/url.service";
import { PageService } from "../../services/page.service";
import { AnnualReviewSectionComponent } from "./annual-review-section";

const QUERY_SPECS: QueryParamSpecs = {
  [StoredValue.SECTION]: QUERY_KEBAB
};

@Component({
  selector: "app-annual-review-view",
  template: `
    @if (content(); as current) {
      <div class="review" [class.review-printing]="printing()" [style.--content-width]="current.review.contentWidth ? current.review.contentWidth + 'rem' : null" [attr.data-annual-review-ready]="current.sections.length > 0 ? '' : null">
        @if (selected() && !printing()) {
          <nav class="reader-bar" aria-label="Annual Review">
            <a class="reader-contents" [routerLink]="[]" [queryParams]="linkTo(null)">
              <fa-icon [icon]="faTableCells"/>
              <span>All sections</span>
            </a>
            <span class="reader-title">{{ selected().title }}</span>
            <ng-content select="app-annual-review-width-adjuster"/>
            <span class="reader-steps">
              @if (previous(); as section) {
                <a [routerLink]="[]" [queryParams]="linkTo(section)" [attr.aria-label]="'Previous: ' + section.title">
                  <fa-icon [icon]="faArrowLeft"/></a>
              }
              @if (next(); as section) {
                <a [routerLink]="[]" [queryParams]="linkTo(section)" [attr.aria-label]="'Next: ' + section.title">
                  <fa-icon [icon]="faArrowRight"/></a>
              }
            </span>
            <span class="reader-progress"></span>
          </nav>
          <app-annual-review-section [section]="selected()"/>
          @if (next(); as section) {
            <a class="next-story" [routerLink]="[]" [queryParams]="linkTo(section)">
              @if (section.photos?.[0]; as photo) {
                <img [src]="source(photo)" alt="" loading="lazy"/>
              }
              <span class="next-story-text">
                <span>Read next</span>
                <strong>{{ section.title }}</strong>
              </span>
              <fa-icon [icon]="faArrowRight"/>
            </a>
          }
        } @else {
          <div class="cover">
            @if (current.review.cover; as cover) {
              <img class="cover-photo" [src]="source(cover)" [alt]="cover.caption || current.review.title" fetchpriority="high"/>
            }
            <div class="cover-text">
              <p class="cover-organisation">{{ current.review.organisation }}</p>
              <h1>{{ current.review.title }} <span>{{ current.review.year }}</span></h1>
              @if (current.review.eventText) {
                <p class="cover-event">{{ current.review.eventText }}</p>
              }
              @if (!printing()) {
                <div class="cover-actions">
                  @if (ordered()[0]; as first) {
                    <a class="btn btn-primary" [routerLink]="[]" [queryParams]="linkTo(first)">
                      <fa-icon [icon]="faArrowRight"/> Start reading</a>
                  }
                  <button type="button" class="btn btn-quiet" (click)="scrollToContents()">
                    <fa-icon [icon]="faArrowDown"/> See what's inside</button>
                  @if (current.review.pdfFile) {
                    <a class="btn btn-quiet" [href]="fileUrl(current.review.pdfFile)" target="_blank" rel="noopener">
                      <fa-icon [icon]="faFilePdf"/> Download PDF</a>
                  }
                </div>
              }
            </div>
            @if (current.review.cover?.caption) {
              <p class="cover-caption">{{ current.review.cover.caption }}</p>
            }
          </div>
          @if (current.review.introduction || current.review.figures?.length) {
            <section class="year">
              @if (current.review.introduction) {
                <div class="year-introduction" markdown [data]="current.review.introduction"></div>
              }
              @if (current.review.figures?.length) {
                <dl class="year-figures">
                  @for (figure of current.review.figures; track $index) {
                    <div>
                      <dt>{{ figure.label }}</dt>
                      <dd>{{ figure.value }}</dd>
                    </div>
                  }
                </dl>
              }
            </section>
          }
          <div class="contents" #contents>
            @for (chapter of chapters(); track chapter.chapter) {
              <section [class]="'chapter chapter-' + chapter.chapter">
                <h2>{{ chapter.title }}</h2>
                @if (printing()) {
                  <ul>
                    @for (section of chapter.sections; track section.id) {
                      <li>{{ section.title }}</li>
                    }
                  </ul>
                } @else {
                  <div class="cards">
                    @for (section of chapter.sections; track section.id; let first = $first) {
                      <a class="review-card" [class.review-card-lead]="first" [class.review-card-text]="!section.photos?.length" [routerLink]="[]" [queryParams]="linkTo(section)">
                        @if (section.photos?.[0]; as photo) {
                          <span class="review-card-photo" [class.review-card-photo-portrait]="isPortrait(photo)"><img [src]="source(photo)" alt="" loading="lazy"/></span>
                        }
                        <span class="review-card-text-block">
                          <strong>{{ section.title }}</strong>
                          <span>{{ summary(section) }}</span>
                        </span>
                      </a>
                    }
                  </div>
                }
              </section>
            }
          </div>
          @if (printing()) {
            @for (section of ordered(); track section.id) {
              <app-annual-review-section [section]="section" printing/>
            }
          }
          @if (current.review.credits) {
            <footer class="credits" markdown [data]="current.review.credits"></footer>
          }
        }
      </div>
    }
  `,
  styleUrls: ["./annual-review-view.sass"],
  imports: [AnnualReviewSectionComponent, FontAwesomeModule, MarkdownComponent, RouterLink]
})
export class AnnualReviewViewComponent implements OnDestroy {
  private urlService = inject(UrlService);
  private pageService = inject(PageService);
  private activatedRoute = inject(ActivatedRoute);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);
  private injector = inject(Injector);
  readonly content = input<AnnualReviewContent | null>(null);
  readonly printing = input(false, {transform: booleanAttribute});
  private readonly slug = signal<string | null>(null);
  readonly ordered = computed(() => sectionsInOrder(this.content()?.sections));
  readonly chapters = computed(() => chaptersFrom(this.content()?.sections));
  readonly selected = computed(() => this.ordered().find(section => section.slug === this.slug()) || null);
  readonly previous = computed(() => this.neighbour(-1));
  readonly next = computed(() => this.neighbour(1));
  private readonly subscriptions: Subscription[] = [];
  private shownSection: AnnualReviewSection | null = null;
  protected readonly faArrowDown = faArrowDown;
  protected readonly faArrowLeft = faArrowLeft;
  protected readonly faArrowRight = faArrowRight;
  protected readonly faFilePdf = faFilePdf;
  protected readonly faTableCells = faTableCells;

  constructor() {
    this.subscriptions.push(this.activatedRoute.queryParamMap.subscribe(params =>
      this.slug.set(queryValueFrom(params, StoredValue.SECTION, QUERY_KEBAB))));
    effect(() => {
      const selected = this.selected();
      const review = this.content()?.review;
      untracked(() => this.sectionChanged(selected, review ? [`${review.title} ${review.year}`, selected?.title].filter(Boolean) : []));
    });
  }

  ngOnDestroy(): void {
    this.subscriptions.forEach(subscription => subscription.unsubscribe());
  }

  linkTo(section: AnnualReviewSection | null): Params {
    return encodedQueryParams({[StoredValue.SECTION]: section?.slug || null}, QUERY_SPECS);
  }

  isPortrait(photo: AnnualReviewPhoto): boolean {
    return photoIsPortrait(photo);
  }

  summary(section: AnnualReviewSection): string {
    return sectionSummary(section);
  }

  source(photo: AnnualReviewPhoto): string {
    return this.urlService.imageSource(photo.imageSource);
  }

  fileUrl(file: string): string {
    return this.urlService.imageSource(file);
  }

  scrollToContents(): void {
    this.host.nativeElement.querySelector(".year, .contents")?.scrollIntoView({behavior: "smooth", block: "start"});
  }

  private neighbour(step: number): AnnualReviewSection | null {
    const index = this.ordered().indexOf(this.selected());
    return index >= 0 ? this.ordered()[index + step] || null : null;
  }

  private sectionChanged(selected: AnnualReviewSection | null, titles: string[]): void {
    if (titles.length > 0) {
      this.pageService.setTitle(...titles);
    }
    if (selected !== this.shownSection) {
      const returningTo = this.shownSection?.chapter;
      this.shownSection = selected;
      afterNextRender(() => {
        const target = !selected && returningTo ? this.host.nativeElement.querySelector(`.chapter-${returningTo}`) : this.host.nativeElement;
        target?.scrollIntoView({behavior: "instant", block: "start"});
      }, {injector: this.injector});
    }
  }
}
