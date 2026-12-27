import { booleanAttribute, Component, computed, inject, input } from "@angular/core";
import { MarkdownComponent } from "ngx-markdown";
import { AnnualReviewLayout, AnnualReviewPhoto, AnnualReviewSection } from "../../models/annual-review.model";
import { ANNUAL_REVIEW_CHAPTER_TITLES, annualReviewBody, partsWithPullQuote, photoFillsScreen, photoIsPortrait, readingMinutes } from "../../functions/annual-review";
import { UrlService } from "../../services/url.service";

@Component({
  selector: "app-annual-review-section",
  template: `
    <article [class]="'story chapter-' + section().chapter + ' layout-' + section().layout">
      <div [class]="'story-header ' + headerStyle()">
        @if (body().lead; as lead) {
          <figure class="story-lead">
            <img [src]="source(lead)" [alt]="lead.caption || section().title" [attr.width]="lead.width" [attr.height]="lead.height"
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
      <div class="story-body">
        @for (part of parts(); track $index; let first = $first) {
          @if (part.markdown) {
            <div class="prose" [class.prose-opening]="first" markdown [data]="part.markdown"></div>
          }
          @if (part.photo; as photo) {
            <figure class="story-photo" [class.portrait]="isPortrait(photo)">
              <img [src]="source(photo)" [alt]="photo.caption || section().title" [attr.width]="photo.width"
                   [attr.height]="photo.height" [attr.loading]="printing() ? 'eager' : 'lazy'"/>
              @if (photo.caption) {
                <figcaption>{{ photo.caption }}</figcaption>
              }
            </figure>
          }
          @if (part.quote) {
            <blockquote class="pull-quote">{{ part.quote }}</blockquote>
          }
        }
      </div>
      @if (body().gallery.length) {
        <div class="story-gallery" [class.story-gallery-numbered]="section().layout === layouts.GALLERY">
          @for (photo of body().gallery; track photo.imageSource) {
            <figure [style.--photo-ratio]="(photo.width || 4) / (photo.height || 3)">
              <img [src]="source(photo)" [alt]="photo.caption || section().title" [attr.width]="photo.width"
                   [attr.height]="photo.height" [attr.loading]="printing() ? 'eager' : 'lazy'"/>
              @if (photo.caption) {
                <figcaption>{{ photo.caption }}</figcaption>
              }
            </figure>
          }
        </div>
      }
    </article>
  `,
  styleUrls: ["./annual-review-section.sass"],
  imports: [MarkdownComponent]
})
export class AnnualReviewSectionComponent {
  protected urlService = inject(UrlService);
  readonly section = input.required<AnnualReviewSection>();
  readonly printing = input(false, {transform: booleanAttribute});
  readonly body = computed(() => annualReviewBody(this.section()));
  readonly parts = computed(() => partsWithPullQuote(this.body().parts, this.printing() ? "" : this.section().pullQuote));
  readonly fillsScreen = computed(() => photoFillsScreen(this.body().lead));
  readonly minutes = computed(() => readingMinutes(this.section()));
  protected readonly chapterTitles = ANNUAL_REVIEW_CHAPTER_TITLES;
  protected readonly layouts = AnnualReviewLayout;

  headerStyle(): string {
    const lead = this.body().lead;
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

  source(photo: AnnualReviewPhoto): string {
    return this.urlService.imageSource(photo.imageSource);
  }
}
