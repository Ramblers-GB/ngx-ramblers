import { NgTemplateOutlet } from "@angular/common";
import { Component, inject, Input } from "@angular/core";
import { FontAwesomeModule } from "@fortawesome/angular-fontawesome";
import { faSpinner } from "@fortawesome/free-solid-svg-icons";
import { delay } from "es-toolkit";
import { ContentMetadataItem, imageAlt, LazyLoadingMetadata } from "../../models/content-metadata.model";
import { UrlService } from "../../services/url.service";
import { LoggerFactory } from "../../services/logger-factory.service";
import { NgxLoggerLevel } from "ngx-logger";
import { DateUtilsService } from "../../services/date-utils.service";
import { AlbumData, BalancedItem, DEFAULT_GRID_OPTIONS, GridLayoutMode, GridViewOptions } from "../../models/content-text.model";
import { cardClasses } from "../../services/card-utils";
import { coerceBooleanProperty } from "@angular/cdk/coercion";
import { balancedItems, ROW_WRAP_ALLOWANCE, TYPICAL_PHOTO_ASPECT_RATIO, YOUTUBE_ASPECT_RATIO } from "./album-balanced-layout";
import { masonryColumns } from "./album-masonry-layout";
import { VisibilityObserverDirective } from "../../notifications/common/visibility-observer.directive";
import { YoutubeEmbed } from "../../modules/common/youtube-embed/youtube-embed";

const ROWS_PER_REVEAL = 3;
const SLOWEST_PHOTO_MILLIS = 10000;

@Component({
    selector: "app-album-grid",
    styleUrls: ["./album-grid.sass"],
    template: `
      @let slides = slidesInView();
      @let balanced = balancedItemsFor(slides);
      <div [class]="containerClasses()" [style]="containerStyles()">
        @if (isMasonryLayout()) {
          @for (column of masonryColumnsFor(slides); track $index) {
            <div class="masonry-column">
              @for (image of column; track image._id) {
                <div class="masonry-item">
                  <ng-container [ngTemplateOutlet]="photo" [ngTemplateOutletContext]="{image}"/>
                </div>
              }
            </div>
          }
        } @else {
          @for (image of slides; track image._id) {
            <div [class]="cardColumnClasses()" [style]="itemStyle(image, balanced[$index])">
              <ng-container [ngTemplateOutlet]="photo" [ngTemplateOutletContext]="{image}"/>
            </div>
          }
        }
      </div>
      @if (moreToReveal()) {
        @for (position of [revealPosition()]; track position) {
          <div class="reveal-more" role="status" app-visibility-observer="more album photos"
               [rootMargin]="REVEAL_AHEAD" (visible)="revealMore()">
            <fa-icon [icon]="faSpinner" animation="spin"/>
            <span class="visually-hidden">Loading more photos</span>
          </div>
        }
      }
      <ng-template #photo let-image="image">
        <div [class]="cardClasses()" [style.border-radius.px]="effectiveBorderRadius()">
          <div class="album-media card-img-top" [style.border-radius.px]="effectiveBorderRadius()">
            @if (hasYoutubeVideo(image)) {
              <app-youtube-embed
                [youtubeId]="image.youtubeId"
                [title]="image.text || 'YouTube video'"/>
            } @else {
              <img [src]="imageSource(image)" decoding="async" [alt]="imageAlt(image)">
            }
          </div>
          @if (gridViewOptions.showTitles) {
            <div class="card-body">
              <h5 class="card-title">{{ image.text }}</h5>
              @if (gridViewOptions.showDates) {
                <p class="card-text">
                  <small class="text-muted">{{ dateUtils.displayDate(image.date) }}
                    <span class="ms-2 float-end">{{ slideNumber(image) }}</span></small></p>
              }
            </div>
          }
        </div>
      </ng-template>
    `,
  imports: [FontAwesomeModule, NgTemplateOutlet, VisibilityObserverDirective, YoutubeEmbed]
})
export class AlbumGridComponent {
  protected readonly imageAlt = imageAlt;

  @Input("preview") set previewValue(value: boolean) {
    this.preview = coerceBooleanProperty(value);
    this.logger.info("preview:", this.preview);
  }

  loggerFactory: LoggerFactory = inject(LoggerFactory);
  private logger = this.loggerFactory.createLogger("AlbumGridComponent", NgxLoggerLevel.ERROR);
  public preview: boolean;

  @Input("lazyLoadingMetadata") set lazyLoadingMetadataValue(lazyLoadingMetadata: LazyLoadingMetadata) {
    this.lazyLoadingMetadata = lazyLoadingMetadata;
    this.revealedCount = 0;
    this.albumsShown++;
    this.revealing = null;
  }

  public lazyLoadingMetadata: LazyLoadingMetadata;
  @Input()
  album: AlbumData;
  @Input()
  gridViewOptions: GridViewOptions;
  @Input()
  runtimeColumns: number | null = null;
  @Input()
  runtimeGap: number | null = null;
  public dateUtils: DateUtilsService = inject(DateUtilsService);
  public urlService: UrlService = inject(UrlService);
  protected readonly faSpinner = faSpinner;
  protected readonly REVEAL_AHEAD = "1000px";
  protected revealedCount = 0;
  private albumsShown = 0;
  private revealing: Promise<void> | null = null;

  slidesInView(): ContentMetadataItem[] {
    return this.availableSlides().slice(0, this.revealedCount);
  }

  revealPosition(): string {
    return `${this.albumsShown}-${this.revealedCount}`;
  }

  moreToReveal(): boolean {
    return this.revealedCount < this.availableSlides().length;
  }

  revealMore(): Promise<void> {
    if (!this.revealing) {
      const nextSlides = this.availableSlides().slice(this.revealedCount, this.revealedCount + this.effectiveColumns() * ROWS_PER_REVEAL);
      const revealing = Promise.all(nextSlides.map(slide => this.fetchPhoto(slide))).then(() => {
        if (this.revealing === revealing) {
          this.revealing = null;
          this.revealedCount += nextSlides.length;
        }
      });
      this.revealing = revealing;
    }
    return this.revealing;
  }

  private availableSlides(): ContentMetadataItem[] {
    return this.lazyLoadingMetadata?.availableSlides || [];
  }

  private fetchPhoto(slide: ContentMetadataItem): Promise<void> {
    return this.hasYoutubeVideo(slide) || this.aspectRatios.has(this.imageSource(slide))
      ? Promise.resolve()
      : Promise.race([this.photoAspectRatio(this.imageSource(slide)), delay(SLOWEST_PHOTO_MILLIS)])
        .then(aspectRatio => {
          if (aspectRatio) {
            this.aspectRatios.set(this.imageSource(slide), aspectRatio);
          }
        });
  }

  private photoAspectRatio(source: string): Promise<number | void> {
    return new Promise(resolve => {
      const photo = new Image();
      photo.onload = () => resolve(photo.naturalWidth / photo.naturalHeight);
      photo.onerror = () => resolve();
      photo.src = source;
    });
  }

  imageSource(image: ContentMetadataItem): string {
    return this.urlService.imageSourceFor(image, this.lazyLoadingMetadata?.contentMetadata);
  }

  slideNumber(image: ContentMetadataItem): string {
    return `${this.availableSlides().indexOf(image) + 1} of ${this.availableSlides().length}`;
  }

  private aspectRatios = new Map<string, number>();

  balancedItemsFor(slides: ContentMetadataItem[]): BalancedItem[] {
    return this.isBalancedLayout() ? balancedItems(slides.map(image => this.aspectRatioFor(image)), this.effectiveColumns()) : [];
  }

  masonryColumnsFor(slides: ContentMetadataItem[]): ContentMetadataItem[][] {
    return masonryColumns(slides, this.effectiveColumns(), image => this.aspectRatioFor(image));
  }

  private aspectRatioFor(image: ContentMetadataItem): number {
    return this.hasYoutubeVideo(image) ? YOUTUBE_ASPECT_RATIO : this.aspectRatios.get(this.imageSource(image)) || TYPICAL_PHOTO_ASPECT_RATIO;
  }

  itemStyle(image: ContentMetadataItem, balancedItem: BalancedItem): string {
    if (balancedItem) {
      return this.balancedItemStyle(balancedItem);
    } else if (this.isJustifiedLayout()) {
      return this.justifiedItemStyle(image);
    } else {
      return "";
    }
  }

  private balancedItemStyle(item: BalancedItem): string {
    const gaps = (item.rowLength - 1) * this.effectiveGap();
    const width = `calc((${item.rowWidth * 100}% - ${gaps}rem) * ${item.rowShare * ROW_WRAP_ALLOWANCE})`;
    const grow = item.rowWidth === 1 ? item.rowShare : 0;
    return `flex-grow: ${grow}; width: ${width}; --balanced-aspect-ratio: ${item.aspectRatio};`;
  }

  private justifiedItemStyle(image: ContentMetadataItem): string {
    const ar = this.aspectRatioFor(image);
    const targetCols = this.effectiveColumns();
    const normalAr = TYPICAL_PHOTO_ASPECT_RATIO;
    const gap = this.effectiveGap();
    const basePct = (ar / normalAr) * (100 / targetCols);
    return `flex-grow: ${ar}; flex-basis: calc(${basePct}% - ${gap}rem);`;
  }

  hasYoutubeVideo(item: ContentMetadataItem): boolean {
    return !!item?.youtubeId;
  }

  isMasonryLayout(): boolean {
    return this.gridViewOptions?.layoutMode === GridLayoutMode.MASONRY;
  }

  isJustifiedLayout(): boolean {
    return this.gridViewOptions?.layoutMode === GridLayoutMode.JUSTIFIED;
  }

  isBalancedLayout(): boolean {
    return this.gridViewOptions?.layoutMode === GridLayoutMode.BALANCED;
  }

  effectiveColumns(): number {
    if (this.runtimeColumns !== null) {
      return this.runtimeColumns;
    }
    return this.gridViewOptions?.maxColumns || 2;
  }

  containerClasses(): string {
    const colsClass = `cols-${this.effectiveColumns()}`;
    const zeroGapClass = this.effectiveGap() === 0 ? "zero-gap" : "";
    if (this.isBalancedLayout()) {
      return "album-grid-container balanced-layout";
    } else if (this.isJustifiedLayout()) {
      return `album-grid-container justified-layout ${colsClass} ${zeroGapClass}`.trim();
    } else if (this.isMasonryLayout()) {
      return `album-grid-container masonry-layout ${zeroGapClass}`.trim();
    } else {
      return "album-grid-container fixed-aspect-layout row g-3";
    }
  }

  cardColumnClasses(): string {
    return this.isJustifiedLayout() || this.isBalancedLayout() ? "" : cardClasses(this.effectiveColumns());
  }

  cardClasses(): string {
    if ((this.isMasonryLayout() || this.isJustifiedLayout()) && this.effectiveGap() === 0) {
      return "card";
    }
    return "card h-100";
  }

  effectiveGap(): number {
    if (this.runtimeGap !== null) {
      return this.runtimeGap;
    }
    return this.gridViewOptions?.gap ?? DEFAULT_GRID_OPTIONS.gap;
  }

  effectiveBorderRadius(): number {
    return this.gridViewOptions?.borderRadius ?? DEFAULT_GRID_OPTIONS.borderRadius;
  }

  containerStyles(): string {
    const gapRem = this.effectiveGap();
    const radiusVar = `--grid-border-radius: ${this.effectiveBorderRadius()}px;`;
    if (this.isMasonryLayout()) {
      return `--masonry-gap: ${gapRem}rem; ${radiusVar}`;
    } else if (this.isBalancedLayout()) {
      return `gap: ${gapRem}rem; ${radiusVar}`;
    } else if (this.isJustifiedLayout()) {
      return `gap: ${gapRem}rem; --justified-gap: ${gapRem}rem; ${radiusVar}`;
    } else {
      return `--bs-gutter-x: ${gapRem}rem; --bs-gutter-y: ${gapRem}rem; ${radiusVar}`;
    }
  }

}
