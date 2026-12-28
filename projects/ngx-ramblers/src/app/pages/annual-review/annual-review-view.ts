import { afterNextRender, booleanAttribute, Component, computed, effect, ElementRef, inject, Injector, input, OnDestroy, signal, untracked } from "@angular/core";
import { DOCUMENT, NgTemplateOutlet } from "@angular/common";
import { ActivatedRoute, Params, RouterLink } from "@angular/router";
import { FontAwesomeModule } from "@fortawesome/angular-fontawesome";
import { faPrint } from "@fortawesome/free-solid-svg-icons";
import { MarkdownComponent } from "ngx-markdown";
import { Subscription } from "rxjs";
import { AnnualReviewChapter, AnnualReviewChapterContent, AnnualReviewContent, AnnualReviewPhoto, AnnualReviewSection } from "../../models/annual-review.model";
import { StoredValue } from "../../models/ui-actions.model";
import { chapterPhoto, chaptersFrom, photoIsPortrait, reviewVenue, sectionsInOrder, sectionSummary } from "../../functions/annual-review";
import { encodedQueryParams, QUERY_KEBAB, QueryParamSpecs, queryValueFrom } from "../../functions/query-params";
import { UrlService } from "../../services/url.service";
import { PageService } from "../../services/page.service";
import { SiteEditService } from "../../site-edit/site-edit.service";
import { PhotoFramingDirective } from "../../modules/common/photo-framing/photo-framing.directive";
import { SiteLogoComponent } from "../../modules/common/site-logo/site-logo";
import { SvgComponent } from "../../modules/common/svg/svg";
import { AnnualReviewSectionComponent } from "./annual-review-section";

const FULL_SCREEN_CLASS = "annual-review-full-screen";
export const PRINTING_CLASS = "annual-review-printing";
const STORY_SIZE = "story";
const CHAPTER_READING_LINE = "-35% 0px -64% 0px";
const SETTLING_CHECKS = 20;
const SETTLING_CHECK_MS = 150;

const QUERY_SPECS: QueryParamSpecs = {
  [StoredValue.SECTION]: QUERY_KEBAB
};

@Component({
  selector: "app-annual-review-view",
  template: `
    @if (content(); as current) {
      <div class="review" [class.review-printing]="printing()" [style.--content-width]="current.review.contentWidth ? current.review.contentWidth + 'rem' : null" [attr.data-annual-review-ready]="current.sections.length > 0 ? '' : null">
        @if (!printing()) {
          <nav class="reader-bar" aria-label="Annual Review">
            @if (fullScreen()) {
              <a routerLink="/" aria-label="Back to the website" title="Back to the website">
                <app-svg icon="i-home" colour="currentColor" [height]="20"/></a>
            }
            @if (selected(); as section) {
              <a class="reader-contents" [routerLink]="[]" [queryParams]="linkTo(null)">
                <app-svg icon="i-menu" colour="currentColor" [height]="18"/>
                <span>All sections</span>
              </a>
              <span class="reader-title">{{ section.title }}</span>
              <ng-content select="app-annual-review-width-adjuster"/>
            } @else {
              <span class="reader-chapters">
                @for (chapter of chapters(); track chapter.chapter) {
                  <button type="button" [attr.aria-current]="chapter.chapter === currentChapter() ? 'true' : null" (click)="scrollToChapter(chapter.chapter)">{{ chapter.title }}</button>
                }
              </span>
            }
            @if (selected()) {
              <button type="button" class="reader-print" aria-label="Print this story" title="Print this story" (click)="printStory()"><fa-icon [icon]="faPrint"/></button>
            } @else if (current.review.pdfFile) {
              <a class="reader-print" [href]="fileUrl(current.review.pdfFile)" target="_blank" rel="noopener" aria-label="Print the whole review" title="Print the whole review"><fa-icon [icon]="faPrint"/></a>
            }
            <ng-content select="app-annual-review-full-screen-toggle"/>
            @if (selected()) {
              <span class="reader-steps">
                @if (previous(); as section) {
                  <a [routerLink]="[]" [queryParams]="linkTo(section)" [attr.aria-label]="'Previous: ' + section.title">
                    <app-svg icon="i-back" colour="currentColor" [height]="20"/></a>
                }
                @if (next(); as section) {
                  <a [routerLink]="[]" [queryParams]="linkTo(section)" [attr.aria-label]="'Next: ' + section.title">
                    <app-svg icon="i-forward" colour="currentColor" [height]="20"/></a>
                }
              </span>
            }
            <span class="reader-progress"></span>
          </nav>
        }
        @if (selected() && !printing()) {
          <app-annual-review-section [section]="selected()" [printing]="printingStory()" [venuePostcode]="venue()?.sectionId === selected().id ? venue().postcode : null"/>
          <ng-container [ngTemplateOutlet]="readingStrip"/>
        } @else {
          <div class="cover">
            @if (current.review.cover; as cover) {
              <img class="cover-photo" [src]="source(cover)" [alt]="cover.caption || current.review.title" fetchpriority="high"/>
            }
            <svg class="cover-path cover-path-wide" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              <path class="cover-path-way" d="M0 0H51L55.5 8L57 17L55.5 27L51 37L47.5 46L47 54L50 63L55.5 72L60.5 81L63 90L63.5 100H0Z"/>
              <path class="cover-path-panel" d="M0 0H45L49 7L50.5 15L49.5 24L46 34L43 44L42.5 53L44.5 62L49 71L53 80L55 90L54 100H0Z"/>
            </svg>
            <div class="cover-text">
              <svg class="cover-path cover-path-tall" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                <path class="cover-path-way" d="M0 38L12 24L27 18L42 24L56 38L70 44L84 34L93 16L100 0V96H0Z"/>
                <path class="cover-path-panel" d="M0 74L11 58L26 50L41 55L55 69L70 77L85 70L94 54L100 40V101H0Z"/>
              </svg>
              <app-site-logo class="cover-logo" [height]="52"/>
              <p class="cover-organisation">{{ current.review.organisation }}</p>
              <h1>{{ current.review.title }} <span class="cover-year">{{ current.review.year }}</span></h1>
              @if (current.review.eventText) {
                <p class="cover-event">{{ current.review.eventText }}</p>
              }
              @if (!printing()) {
                <div class="cover-actions">
                  <button type="button" class="btn btn-quiet" (click)="scrollToContents()">
                    <app-svg icon="i-down" colour="currentColor" [height]="16"/> See what's inside</button>
                  @if (current.review.pdfFile) {
                    <a class="btn btn-quiet" [href]="fileUrl(current.review.pdfFile)" target="_blank" rel="noopener">
                      <fa-icon [icon]="faPrint"/> Print or download</a>
                  }
                </div>
              }
            </div>
            @if (current.review.cover?.caption) {
              <p class="cover-caption">{{ current.review.cover.caption }}</p>
            }
          </div>
          <div class="review-body">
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
                <section [class]="'chapter chapter-' + chapter.chapter" [class.chapter-scene]="scene(chapter)">
                  @if (scene(chapter); as photo) {
                    <div class="scene-photo">
                      <div class="scene-picture">
                        <img appPhotoFraming [src]="source(photo)" [alt]="photo.caption || ''" loading="lazy"/>
                      </div>
                    </div>
                  }
                  @if (printing()) {
                    <h2><span>{{ chapter.title }}</span></h2>
                  } @else {
                    <h2><a [routerLink]="[]" [queryParams]="linkTo(chapter.sections[0])"><span>{{ chapter.title }}</span></a></h2>
                  }
                  @if (printing()) {
                    <ul>
                      @for (section of chapter.sections; track section.id) {
                        <li><a [href]="printAnchor(section)">{{ section.title }}</a><span class="contents-page" [attr.data-page-of]="'story-' + section.id"></span></li>
                      }
                    </ul>
                  } @else {
                    <div class="cards">
                      @for (section of chapter.sections; track section.id; let first = $first) {
                        <a class="review-card" [class.review-card-lead]="first" [class.review-card-text]="!section.photos?.length" [routerLink]="[]" [queryParams]="linkTo(section)">
                          @if (section.photos?.[0]; as photo) {
                            <span class="review-card-photo" [class.review-card-photo-portrait]="isPortrait(photo)" [class.review-card-photo-whole]="framing.whole()">
                              @if (framing.whole()) {
                                <img class="photo-backdrop" [src]="source(photo)" alt="" aria-hidden="true" loading="lazy"/>
                              }
                              <img appPhotoFraming #framing="photoFraming" [src]="source(photo)" alt="" loading="lazy"/>
                            </span>
                          }
                          <span class="review-card-text-block">
                            <strong>{{ section.title }}</strong>
                            <span>{{ summaries().get(section.id) }}</span>
                          </span>
                        </a>
                      }
                    </div>
                  }
                </section>
              }
            </div>
            @if (!printing()) {
              <ng-container [ngTemplateOutlet]="readingStrip"/>
            }
          </div>
          @if (printing()) {
            @for (chapter of chapters(); track chapter.chapter) {
              <div [class]="'print-chapter chapter-' + chapter.chapter">
                @if (chapterPhoto(chapter); as photo) {
                  <div class="print-opener" [attr.data-print-opener]="photo.width * photo.height" hidden>
                    <img appPhotoFraming [src]="source(photo)" [alt]="photo.caption"/>
                    <h2>{{ chapter.title }}</h2>
                    <p>{{ photo.caption }}</p>
                  </div>
                }
                @for (section of chapter.sections; track section.id) {
                  <app-annual-review-section [id]="'story-' + section.id" [section]="section" [anchors]="anchors()" [venuePostcode]="venue()?.sectionId === section.id ? venue().postcode : null" printing/>
                }
              </div>
            }
          }
          @if (printing()) {
            @for (chapter of chapters(); track chapter.chapter) {
              @if (chapterPhoto(chapter); as photo) {
                <div class="print-opener" [attr.data-print-closing]="photo.width * photo.height" hidden>
                  <img appPhotoFraming [src]="source(photo)" [alt]="photo.caption"/>
                  <p>{{ photo.caption }}</p>
                </div>
              }
            }
            <footer class="print-back-page"><div class="print-back">
              @if (current.review.cover; as cover) {
                <img class="print-back-photo" [src]="source(cover)" alt=""/>
              }
              <app-site-logo class="cover-logo" [height]="52"/>
              @if (current.review.credits) {
                <div markdown [data]="current.review.credits"></div>
              }
            </div></footer>
          } @else if (current.review.credits) {
            <footer class="credits" markdown [data]="current.review.credits"></footer>
          }
        }
      </div>
    }
    <ng-template #readingStrip>
      @if (readNext(); as section) {
        <a class="next-story" [routerLink]="[]" [queryParams]="linkTo(section)">
          @if (section.photos?.[0]; as photo) {
            <img [src]="source(photo)" alt="" loading="lazy"/>
          }
          <span class="next-story-text">
            <span>{{ selected() ? "Read next" : "Start reading" }}</span>
            <strong>{{ section.title }}</strong>
          </span>
          <app-svg icon="i-forward" colour="currentColor" [height]="28"/>
        </a>
      }
    </ng-template>
  `,
  styleUrls: ["./annual-review-view.sass"],
  imports: [AnnualReviewSectionComponent, FontAwesomeModule, MarkdownComponent, NgTemplateOutlet, PhotoFramingDirective, RouterLink, SiteLogoComponent, SvgComponent]
})
export class AnnualReviewViewComponent implements OnDestroy {
  private urlService = inject(UrlService);
  private pageService = inject(PageService);
  private siteEditService = inject(SiteEditService);
  private document = inject(DOCUMENT);
  private activatedRoute = inject(ActivatedRoute);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);
  private injector = inject(Injector);
  readonly content = input<AnnualReviewContent | null>(null);
  readonly printing = input(false, {transform: booleanAttribute});
  private readonly slug = signal<string | null>(null);
  readonly ordered = computed(() => sectionsInOrder(this.content()?.sections));
  readonly chapters = computed(() => chaptersFrom(this.content()?.sections));
  readonly anchors = computed(() => Object.fromEntries(this.ordered().map(section => [section.slug, this.printAnchor(section)])));
  readonly venue = computed(() => reviewVenue(this.ordered()));
  readonly summaries = computed(() => new Map(this.ordered().map(section => [section.id, sectionSummary(section)])));
  readonly selected = computed(() => this.ordered().find(section => section.slug === this.slug()) || null);
  readonly previous = computed(() => this.neighbour(-1));
  readonly next = computed(() => this.neighbour(1));
  readonly currentChapter = signal<AnnualReviewChapter | null>(null);
  readonly readNext = computed(() => this.selected() ? this.next() : this.chapters().find(chapter => chapter.chapter === this.currentChapter())?.sections[0] || this.ordered()[0] || null);
  private readonly siteEditing = signal(this.siteEditService.active());
  readonly fullScreen = computed(() => !!this.content()?.review.fullScreen && !this.printing() && !this.siteEditing());
  private readonly subscriptions: Subscription[] = [];
  private chapterObserver: IntersectionObserver | null = null;
  private shownSection: AnnualReviewSection | null = null;
  readonly printingStory = signal(false);
  protected readonly faPrint = faPrint;
  protected readonly chapterPhoto = chapterPhoto;

  constructor() {
    this.subscriptions.push(this.activatedRoute.queryParamMap.subscribe(params =>
      this.slug.set(queryValueFrom(params, StoredValue.SECTION, QUERY_KEBAB))));
    this.subscriptions.push(this.siteEditService.events.subscribe(event => this.siteEditing.set(event.data)));
    effect(() => {
      this.document.documentElement.classList.toggle(FULL_SCREEN_CLASS, this.fullScreen());
    });
    effect(() => {
      const chapters = this.selected() || this.printing() ? [] : this.chapters();
      untracked(() => this.currentChapter.set(null));
      afterNextRender(() => this.followChapters(chapters), {injector: this.injector});
    });
    effect(() => {
      if (this.currentChapter()) {
        afterNextRender(() => this.showCurrentChapterInBar(), {injector: this.injector});
      }
    });
    effect(() => {
      const selected = this.selected();
      const review = this.content()?.review;
      untracked(() => this.sectionChanged(selected, review ? [`${review.title} ${review.year}`, selected?.title].filter(Boolean) : []));
    });
  }

  ngOnDestroy(): void {
    this.document.documentElement.classList.remove(FULL_SCREEN_CLASS);
    this.subscriptions.forEach(subscription => subscription.unsubscribe());
    this.chapterObserver?.disconnect();
  }

  linkTo(section: AnnualReviewSection | null): Params {
    return encodedQueryParams({[StoredValue.SECTION]: section?.slug || null}, QUERY_SPECS);
  }

  scene(chapter: AnnualReviewChapterContent): AnnualReviewPhoto | null {
    return this.printing() ? null : this.chapterPhoto(chapter);
  }

  printAnchor(section: AnnualReviewSection): string {
    return `${this.document.location.pathname}${this.document.location.search}#story-${section.id}`;
  }

  isPortrait(photo: AnnualReviewPhoto): boolean {
    return photoIsPortrait(photo);
  }

  source(photo: AnnualReviewPhoto): string {
    return this.urlService.imageSource(this.printing() && photo.printSource || photo.imageSource);
  }

  fileUrl(file: string): string {
    return this.urlService.imageSource(file);
  }

  async printStory(): Promise<void> {
    const page = this.document.documentElement;
    this.printingStory.set(true);
    page.classList.add(PRINTING_CLASS);
    page.dataset.bookletSize = STORY_SIZE;
    this.document.defaultView.addEventListener("afterprint", () => {
      page.classList.remove(PRINTING_CLASS);
      delete page.dataset.bookletSize;
      this.printingStory.set(false);
    }, {once: true});
    await new Promise<void>(resolve => afterNextRender(() => resolve(), {injector: this.injector}));
    await Promise.all(Array.from(this.host.nativeElement.querySelectorAll("img")).map(photo => photo.decode().catch(() => null)));
    await this.photosSettled(SETTLING_CHECKS);
    this.document.defaultView.print();
  }

  private async photosSettled(checksLeft: number): Promise<void> {
    if (checksLeft > 0 && this.host.nativeElement.querySelector("[data-settling]")) {
      await new Promise(resolve => setTimeout(resolve, SETTLING_CHECK_MS));
      await this.photosSettled(checksLeft - 1);
    }
  }

  scrollToContents(): void {
    this.host.nativeElement.querySelector(".year, .contents")?.scrollIntoView({behavior: "smooth", block: "start"});
  }

  scrollToChapter(chapter: AnnualReviewChapter): void {
    this.host.nativeElement.querySelector(`.chapter-${chapter}`)?.scrollIntoView({behavior: "smooth", block: "start"});
  }

  private followChapters(chapters: AnnualReviewChapterContent[]): void {
    this.chapterObserver?.disconnect();
    const ObserverType = this.document.defaultView?.IntersectionObserver;
    if (ObserverType && chapters.length > 0) {
      const places = new Map(chapters.map(({chapter}) => [this.host.nativeElement.querySelector(`.chapter-${chapter}`), chapter]));
      this.chapterObserver = new ObserverType(entries => entries.forEach(({target, isIntersecting}) => {
        const chapter = places.get(target);
        if (isIntersecting) {
          this.currentChapter.set(chapter);
        } else if (chapter === this.currentChapter()) {
          this.currentChapter.set(null);
        }
      }), {rootMargin: CHAPTER_READING_LINE});
      Array.from(places.keys()).filter(Boolean).forEach(place => this.chapterObserver.observe(place));
    }
  }

  private showCurrentChapterInBar(): void {
    const bar = this.host.nativeElement.querySelector<HTMLElement>(".reader-chapters");
    const button = bar?.querySelector<HTMLElement>("[aria-current]");
    if (button) {
      bar.scrollLeft += button.getBoundingClientRect().left - bar.getBoundingClientRect().left - (bar.clientWidth - button.clientWidth) / 2;
    }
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
        const target = !selected && returningTo ? this.host.nativeElement.querySelector(`.chapter-${returningTo} .cards`) : this.host.nativeElement;
        target?.scrollIntoView({behavior: "instant", block: "start"});
      }, {injector: this.injector});
    }
  }
}
