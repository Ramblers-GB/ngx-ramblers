import { booleanAttribute, Component, computed, inject, input, signal } from "@angular/core";
import { sumBy } from "es-toolkit/compat";
import { MarkdownComponent } from "ngx-markdown";
import { AnnualReviewLayout, AnnualReviewPhoto, AnnualReviewSection, AnnualReviewVenue } from "../../models/annual-review.model";
import { ANNUAL_REVIEW_CHAPTER_TITLES, annualReviewBody, partsForBooklet, partsWithPullQuote, photoFillsScreen, photoIsPortrait, photoRows, quoteWords, readingMinutes, storyIsShort, wordsForPaper } from "../../functions/annual-review";
import { apexHostFromUrl } from "../../functions/hosts";
import { UrlService } from "../../services/url.service";
import { PhotoFramingDirective } from "../../modules/common/photo-framing/photo-framing.directive";
import { AnnualReviewVenueComponent } from "./annual-review-venue";
import { SvgComponent } from "../../modules/common/svg/svg";

@Component({
  selector: "app-annual-review-section",
  template: `
    <article [class]="'story chapter-' + section().chapter + ' layout-' + section().layout" [class.story-short]="short()">
      @if (!printing()) {
        <div class="story-band" aria-hidden="true">
          <div class="story-band-content">
            @if (section().logo) {
              <img class="story-band-logo" [src]="urlService.imageSource(section().logo)" alt=""/>
            }
            <div class="story-band-title">
              <strong>{{ section().title }}</strong>
              @if (section().byline) {
                <span>{{ section().byline }}</span>
              }
            </div>
            @if (lead(); as lead) {
              <div class="story-band-photo" [class.story-band-photo-portrait]="isPortrait(lead)" [class.story-band-photo-whole]="bandFraming.whole()">
                <img appPhotoFraming #bandFraming="photoFraming" [src]="source(lead)" alt=""/>
              </div>
            }
          </div>
        </div>
      }
      <div [class]="'story-header ' + headerStyle()">
        @if (lead(); as lead) {
          <figure class="story-lead" [class.story-lead-whole]="framing.whole()">
            @if (framing.whole() && !printing()) {
              <img class="photo-backdrop" [src]="source(lead)" alt="" aria-hidden="true"/>
            }
            <img appPhotoFraming #framing="photoFraming" [src]="source(lead)" [alt]="lead.caption || section().title" [attr.width]="lead.width" [attr.height]="lead.height"
                 [style.max-width.px]="fillsScreen() ? null : lead.width" fetchpriority="high"/>
            @if (lead.caption) {
              <figcaption>{{ lead.caption }}</figcaption>
            }
          </figure>
        }
        <div class="story-title">
          @if (section().logo) {
            <img class="group-logo" [src]="urlService.imageSource(section().logo)" alt=""/>
          }
          <p class="kicker">{{ chapterTitles[section().chapter] }}</p>
          <h2>{{ section().title }}</h2>
          @if (section().byline) {
            <p class="byline">{{ section().byline }}</p>
          }
          @if (!printing() && minutes() > 1) {
            <p class="reading-time">{{ minutes() }} minute read</p>
          }
        </div>
      </div>
      @if (showVenue()) {
        <app-annual-review-venue [postcode]="venue().postcode" [wording]="venue().wording" (missing)="venueMissing.set(true)"/>
      }
      @if (section().figures?.length) {
        <dl class="story-figures">
          @for (figure of section().figures; track $index) {
            <div>
              <dt>{{ figure.label }}</dt>
              <dd>{{ figure.value }}</dd>
            </div>
          }
        </dl>
      }
      @if (venue() && printing()) {
        <app-annual-review-venue [postcode]="venue().postcode" [wording]="venue().wording" printing/>
      }
      <div class="story-body">
        @for (part of parts(); track $index; let first = $first) {
          @if (part.markdown) {
            <div class="prose" [class.prose-opening]="first" markdown [data]="part.markdown"></div>
          }
          @if (part.photo; as photo) {
            <figure class="story-photo" [class.portrait]="isPortrait(photo)">
              @if (printing()) {
                <img appPhotoFraming #framing="photoFraming" [class.photo-whole]="framing.whole()" [style.--photo-ratio]="ratio(photo)" [src]="source(photo)" [alt]="photo.caption || section().title"/>
              } @else {
                <img [src]="source(photo)" [alt]="photo.caption || section().title" [attr.width]="photo.width"
                     [attr.height]="photo.height" loading="lazy"/>
              }
              @if (photo.caption) {
                <figcaption>{{ photo.caption }}</figcaption>
              }
            </figure>
          }
          @if (part.quote) {
            @let words = quoteWords(part.quote);
            <blockquote class="pull-quote" [class.pull-quote-long]="part.quote.length > longQuote">
              <span class="quote-text">
                @if (words.first) {
                  <span class="quote-edge">@if (!words.marked) {<app-svg icon="i-quote-start" colour="var(--tone-strong, var(--tone))"/>}{{ words.first }}</span>
                }
                {{ words.middle }}
                <span class="quote-edge">@if (!words.marked && !words.first) {<app-svg icon="i-quote-start" colour="var(--tone-strong, var(--tone))"/>}{{ words.last }}@if (!words.marked) {<app-svg icon="i-quote-end" colour="var(--tone-strong, var(--tone))"/>}</span>
              </span>
            </blockquote>
          }
        }
      </div>
      @if (galleryRows().length) {
        <div class="story-gallery" [class.story-gallery-numbered]="section().layout === layouts.GALLERY">
          @for (row of galleryRows(); track $index) {
            <div class="gallery-row" [style.--row-ratio]="rowRatio(row)">
              @for (photo of row; track photo.imageSource) {
                <figure [style.--photo-ratio]="ratio(photo)">
                  <img [src]="source(photo)" [alt]="photo.caption || section().title" [attr.width]="photo.width"
                       [attr.height]="photo.height" [attr.loading]="printing() ? 'eager' : 'lazy'"/>
                  @if (photo.caption) {
                    <figcaption>{{ photo.caption }}</figcaption>
                  }
                </figure>
              }
            </div>
          }
        </div>
      }
    </article>
  `,
  styleUrls: ["./annual-review-section.sass"],
  imports: [AnnualReviewVenueComponent, MarkdownComponent, PhotoFramingDirective, SvgComponent]
})
export class AnnualReviewSectionComponent {
  protected urlService = inject(UrlService);
  readonly section = input.required<AnnualReviewSection>();
  readonly printing = input(false, {transform: booleanAttribute});
  readonly anchors = input<Record<string, string>>({});
  readonly venue = input<AnnualReviewVenue | null>(null);
  readonly venueMissing = signal(false);
  readonly showVenue = computed(() => !!this.venue() && !this.printing() && !this.venueMissing());
  readonly lead = computed(() => this.showVenue() ? null : this.body().lead);
  readonly body = computed(() => annualReviewBody(this.section()));
  readonly closingPhotos = computed(() => this.body().gallery.length === 1 && this.section().layout !== AnnualReviewLayout.GALLERY ? this.body().gallery : []);
  readonly short = computed(() => storyIsShort(this.section()));
  readonly parts = computed(() => this.printing()
    ? partsForBooklet(this.body().parts, this.closingPhotos()).map(part => part.markdown ? {...part, markdown: wordsForPaper(part.markdown, this.paper())} : part)
    : partsWithPullQuote(this.body().parts, this.section().pullQuote));
  private readonly paper = computed(() => ({host: apexHostFromUrl(this.urlService.publicBaseUrl()), anchors: this.anchors()}));
  readonly galleryRows = computed(() => {
    const gallery = this.body().gallery;
    if (this.printing()) {
      return this.closingPhotos().length ? [] : photoRows(gallery);
    } else {
      return gallery.length ? [gallery] : [];
    }
  });
  readonly fillsScreen = computed(() => photoFillsScreen(this.lead()));
  readonly minutes = computed(() => readingMinutes(this.section()));
  protected readonly longQuote = 160;
  protected readonly quoteWords = quoteWords;
  protected readonly chapterTitles = ANNUAL_REVIEW_CHAPTER_TITLES;
  protected readonly layouts = AnnualReviewLayout;

  headerStyle(): string {
    const lead = this.lead();
    if (!lead) {
      return "header-plain";
    } else if (this.fillsScreen()) {
      return "header-screen";
    } else {
      return this.isPortrait(lead) ? "header-split header-portrait" : "header-split";
    }
  }

  isPortrait(photo: AnnualReviewPhoto): boolean {
    return photoIsPortrait(photo);
  }

  rowRatio(row: AnnualReviewPhoto[]): number {
    return sumBy(row, photo => this.ratio(photo));
  }

  ratio(photo: AnnualReviewPhoto): number {
    return (photo.width || 4) / (photo.height || 3);
  }

  source(photo: AnnualReviewPhoto): string {
    return this.urlService.imageSource(this.printing() && photo.printSource || photo.imageSource);
  }
}
