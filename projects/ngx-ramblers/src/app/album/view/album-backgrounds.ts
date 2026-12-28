import { Component, HostListener, inject, Input, OnChanges, OnDestroy, OnInit, SimpleChanges } from "@angular/core";
import { friendlyDuration } from "../../functions/durations";
import { NgxLoggerLevel } from "ngx-logger";
import { Logger, LoggerFactory } from "../../services/logger-factory.service";
import { UrlService } from "../../services/url.service";
import { ContentMetadata, ContentMetadataItem, LazyLoadingMetadata } from "../../models/content-metadata.model";
import { AlbumData, BackgroundsOverlay, ListStyleMappings } from "../../models/content-text.model";
import { Image } from "../../models/system.model";
import { SystemConfigService } from "../../services/system/system-config.service";
import { Subscription } from "rxjs";
import { NgClass, NgStyle } from "@angular/common";
import { MarkdownComponent } from "ngx-markdown";
import { ResizerComponent } from "../../modules/common/resizer/resizer";
import { coerceBooleanProperty } from "@angular/cdk/coercion";
import { DisplayDayPipe } from "../../pipes/display-day.pipe";
import { PageService } from "../../services/page.service";
import { PageComponent } from "../../page/page.component";
import { PapercutAdjusterComponent } from "./papercut-adjuster";
import { PapercutBackground, PapercutPanel } from "../../models/papercut.model";
import { FocalPoint } from "../../models/image-cropper.model";
import { focalPointImageStyles } from "../../functions/image-cropper-styles";
import { CENTRE_FOCUS, FOCUS_SAMPLE, longestWordInEms, papercutPanel, papercutPanelWidth, photoFocus, photoPositionFor, withPhotoPosition } from "../../functions/papercut";
import { DOCUMENT } from "@angular/common";

@Component({
  selector: "app-album-backgrounds",
  imports: [NgClass, MarkdownComponent, ResizerComponent, DisplayDayPipe, NgStyle, PapercutAdjusterComponent],
  template: `
    <div class="hero-intro" [class.page-title-owned]="pageTitleOwned()">
      @if (album?.showTitle && album?.title) {
        <h1 class="hero-title font-weight-bold">{{ album.title }}</h1>
      }
      @if (album?.introductoryText) {
        <div class="intro-text body-text" [ngClass]="introductoryTextClasses(false)"
             markdown [data]="album.introductoryText">
        </div>
      }
    </div>
    <div class="hero" [class.hero-papercut]="papercut"
         [class.hero-with-event]="overlay?.showEventLink || overlay?.showEventDate"
         [style.--panel-share.cqw]="panelWidth()"
         [style.--title-ems]="titleWidthInEms()"
         [style.--copy-padding.px]="overlay?.paddingLeft ?? 40"
         [style.border-radius.px]="album?.gridViewOptions?.borderRadius || 0"
         [style.--hero-height.px]="album?.height || 500">
      <div class="hero-photos">
        @for (entry of visibleAlbumSlides; track entry.key) {
          <img [src]="albumImageSource(entry.slide)"
               class="hero-photo"
               [class.is-active]="entry.active"
               #photo
               (load)="photoLoaded(entry.slide, photo)"
               [ngStyle]="papercut ? photoStyles(entry.slide) : null"
               [style.right.px]="papercut ? null : -(overlay?.photoOffsetPercent || 0)"/>
        }
      </div>
      <div class="hero-backgrounds">
        @if (papercut) {
          @for (panel of papercutPanels(); track panel.key) {
            <svg class="hero-panel" [class.is-active]="panel.active" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              <path fill="#fff" [attr.d]="panel.pathOutline"/>
              <path [attr.fill]="panel.colour" [attr.d]="panel.panelOutline"/>
            </svg>
          }
        } @else {
          @for (entry of visibleBackgroundSlides; track entry.key) {
            <img [src]="urlService.imageSource(entry.slide.awsFileName)"
                 class="hero-background"
                 [class.is-active]="entry.active"/>
          }
        }
      </div>
      <div class="hero-overlay"
           [class.hero-overlay-centered]="!overlay?.paddingTop">
        <div class="hero-copy"
             [ngClass]="overlay?.textColourClass || 'colour-cloudy'"
             [style.padding-top.px]="overlay?.paddingTop ?? 0"
             [style.padding-left.px]="overlay?.paddingLeft ?? 40">
          @if (album?.showTitle && album?.title) {
            <h1 class="hero-title font-weight-bold" [ngClass]="overlay?.titleColourClass || 'colour-cloudy'"
                [style.--title-scale.rem]="overlay?.titleScale || 3">{{ album.title }}</h1>
          }
          @if (album?.introductoryText) {
            <div class="intro-text body-text" [ngClass]="introductoryTextClasses()"
                 [style.font-size.rem]="overlay?.textScale || 1"
                 markdown [data]="album.introductoryText">
            </div>
          }
        </div>
        @if ((overlay?.showEventLink || overlay?.showEventDate) && currentAlbumSlide) {
          <div class="hero-event body-text"
               [class.hero-event-paired]="overlay?.showEventDate && currentAlbumSlide?.date && overlay?.showEventLink && currentAlbumSlide?.text"
               [ngClass]="overlay?.textColourClass || 'colour-cloudy'"
               [style.font-size.rem]="overlay?.eventLinkScale || 1">
            @if (overlay?.showEventDate && currentAlbumSlide?.date) {
              <span class="hero-event-date">{{ currentAlbumSlide.date | displayDay }}</span>
            }
            @if (overlay?.showEventLink && currentAlbumSlide?.text) {
              @if (currentAlbumSlide?.eventId) {
                <a class="hero-event-title text-decoration-underline"
                   [href]="urlService.linkUrl({area: currentAlbumSlide.dateSource, id: currentAlbumSlide.eventId})">{{ currentAlbumSlide.text }}</a>
              } @else {
                <span class="hero-event-title">{{ currentAlbumSlide.text }}</span>
              }
            }
          </div>
        }
      </div>
      @if (preview && papercut) {
        <app-papercut-adjuster [papercut]="papercut"
                               [photo]="loadedPhotos.get(currentAlbumSlide?.image)"
                               [focalPoint]="focalPointFor(currentAlbumSlide)"
                               [positioned]="photoPositioned()"
                               [photoNumber]="photoNumber()"
                               [photoCount]="photoCount()"
                               (adjusting)="paused = true"
                               (focalPointChange)="positionPhoto($event)"
                               (photoChange)="showPhoto($event)"/>
      }
    </div>
    @if (preview) {
      <app-resizer orientation="vertical" variant="tab" [size]="album?.height || 500"
                   [minSize]="200"
                   [maxSize]="800"
                   (sizeChange)="onHeightChange($event)"/>
    }
  `,
  styles: [`
    :host
      display: block

    .hero-photo,
    .hero-panel,
    .hero-background
      pointer-events: none
      opacity: 0
      transition: opacity 1s ease-in-out

    .hero-photo.is-active,
    .hero-panel.is-active,
    .hero-background.is-active
      opacity: 1

    :host ::ng-deep a
      color: inherit !important

    .intro-text ::ng-deep *
      font-size: inherit

    .hero-papercut
      --panel-width: max(var(--panel-share), 260px)
      --papercut-depth: min(var(--hero-height, 500px), 40cqw)
      container-type: inline-size

      .hero-panel
        position: absolute
        top: 0
        left: var(--panel-width)
        width: var(--papercut-depth)
        height: 100%
        overflow: visible

    @media (min-width: 768px)
      .hero-papercut .hero-photos
        left: calc(var(--panel-width) - var(--papercut-depth) * 0.05)

      .hero-papercut .hero-copy,
      .hero-papercut .hero-event
        width: calc(var(--panel-width) - var(--papercut-depth) * 0.15)
        max-width: none
        padding-right: 0.5rem
        overflow-wrap: normal

      .hero-intro
        display: none

      .hero
        position: relative
        overflow: hidden
        width: 100%
        height: var(--hero-height, 500px)

      .hero-photos
        position: absolute
        inset: 0
        z-index: 0

      .hero-backgrounds
        position: absolute
        inset: 0
        z-index: 1
        pointer-events: none

      .hero-photo
        position: absolute
        top: 0
        bottom: 0
        width: 100%
        height: 100%
        object-fit: cover

      .hero-background
        position: absolute
        top: 0
        left: 0
        height: 100%
        width: auto

      .hero-overlay
        position: absolute
        inset: 0
        z-index: 2
        display: flex
        flex-direction: column
        align-items: flex-start

      .hero-overlay-centered
        justify-content: center

      .hero-copy
        width: 50%
        max-width: 50%
        padding-right: 2.5rem
        box-sizing: border-box
        overflow-wrap: anywhere

      .hero-event
        width: 50%
        max-width: 50%
        padding: 0.75rem 2.5rem 0 40px
        box-sizing: border-box
        overflow-wrap: anywhere

      .hero-event-paired .hero-event-date::after
        content: " — "

      .hero-title
        font-size: clamp(1.5rem, 5vw, var(--title-scale, 3rem))
        margin-bottom: 0.5rem
        line-height: 1.15

      .hero-papercut .hero-title
        font-size: clamp(1rem, (var(--panel-width) - var(--papercut-depth) * 0.15 - var(--copy-padding) - 0.5rem) / var(--title-ems), var(--title-scale, 3rem))

    @media (max-width: 767.98px)
      .hero-intro
        margin: 0 0 0.85rem
        padding: 0 0.15rem

      .hero-intro.page-title-owned .hero-title
        display: none

      .hero-intro .intro-text
        font-size: 1rem
        color: inherit

      .hero-intro .intro-text ::ng-deep a
        color: inherit !important

      .hero-copy
        display: none

      .hero
        position: relative
        overflow: hidden
        width: 100%
        height: 180px !important

      .hero-photos,
      .hero-backgrounds
        position: absolute
        inset: 0

      .hero-photos
        z-index: 0

      .hero-backgrounds
        z-index: 1
        pointer-events: none

      .hero-photo,
      .hero-background
        position: absolute
        inset: 0
        width: 100%
        height: 100%
        object-fit: cover
        object-position: 48% center

      .hero-overlay
        position: absolute
        inset: 0
        z-index: 2
        display: flex
        flex-direction: column
        justify-content: center

      .hero-event
        width: 60%
        max-width: 60%
        padding: 0 0.4rem 0 0.5rem
        box-sizing: border-box
        overflow-wrap: break-word

      .hero-papercut
        --papercut-edge: 225px
        height: 250px !important

        .hero-photos
          bottom: calc(100% - var(--papercut-edge) - 4px)

        .hero-panel
          top: var(--papercut-edge)
          left: 0
          width: 60px
          height: 100cqw
          transform: rotate(-90deg)
          transform-origin: top left

        .hero-overlay
          justify-content: flex-end

        .hero-event
          width: 100%
          max-width: none
          padding: 0 1rem 0.6rem
          font-size: 1rem !important

        .hero-event-date
          margin-bottom: 0.1rem

        .hero-event-title
          display: -webkit-box
          max-width: none
          overflow: hidden
          -webkit-box-orient: vertical
          -webkit-line-clamp: 2

      .hero-papercut.hero-with-event
        --papercut-edge: 220px
        height: 310px !important

      .hero-event-date
        display: block
        margin-bottom: 0.35rem
        line-height: 1.25
        white-space: nowrap

      .hero-event-title
        display: block
        max-width: 90%
        line-height: 1.3
        font-weight: 600
  `]
})
export class AlbumBackgroundsComponent implements OnInit, OnChanges, OnDestroy {

  private logger: Logger = inject(LoggerFactory).createLogger("AlbumBackgroundsComponent", NgxLoggerLevel.ERROR);
  private systemConfigService = inject(SystemConfigService);
  private pageService = inject(PageService);
  private pageShell = inject(PageComponent, {optional: true});
  private publishedPageTitle: string | null = null;
  private document = inject(DOCUMENT);
  protected urlService = inject(UrlService);
  private subscriptions: Subscription[] = [];
  private intervalId: ReturnType<typeof setInterval>;

  private allAlbumSlides: ContentMetadataItem[] = [];
  private allBackgroundSlides: Image[] = [];
  public visibleAlbumSlides: { slide: ContentMetadataItem; active: boolean; key: string }[] = [];
  public visibleBackgroundSlides: { slide: Image; active: boolean; key: string }[] = [];
  private activeAlbumIndex = 0;
  private previousAlbumIndex = -1;
  private activeBackgroundIndex = 0;
  private previousBackgroundIndex = -1;
  private contentMetadata: ContentMetadata;
  private allBackgrounds: Image[] = [];
  public preview: boolean;
  public paused = false;
  public loadedPhotos = new Map<string, HTMLImageElement>();
  private automaticFocus = new Map<string, FocalPoint>();

  @Input() album: AlbumData;
  @Input() lazyLoadingMetadata: LazyLoadingMetadata;

  @Input("preview") set previewValue(value: boolean) {
    this.preview = coerceBooleanProperty(value);
  }

  get overlay(): BackgroundsOverlay {
    return this.album?.backgroundsOverlay;
  }

  get papercut(): PapercutBackground | null {
    return this.overlay?.papercut || null;
  }

  panelWidth(): number | null {
    return this.papercut ? papercutPanelWidth(this.papercut) : null;
  }

  titleWidthInEms(): number | null {
    return this.papercut ? longestWordInEms(this.album?.title) : null;
  }

  papercutPanels(): PapercutPanel[] {
    const previous = this.previousAlbumIndex >= 0 && this.previousAlbumIndex !== this.activeAlbumIndex;
    return [
      papercutPanel(this.papercut, this.activeAlbumIndex, true),
      ...(previous ? [papercutPanel(this.papercut, this.previousAlbumIndex, false)] : [])
    ];
  }

  photoCount(): number {
    return this.allAlbumSlides.length;
  }

  photoNumber(): number {
    return this.activeAlbumIndex + 1;
  }

  photoPositioned(): boolean {
    return !!photoPositionFor(this.papercut, this.currentAlbumSlide?.image);
  }

  focalPointFor(slide: ContentMetadataItem): FocalPoint {
    return photoPositionFor(this.papercut, slide?.image) || this.automaticFocus.get(slide?.image) || CENTRE_FOCUS;
  }

  photoStyles(slide: ContentMetadataItem): Record<string, string> {
    return focalPointImageStyles(this.focalPointFor(slide));
  }

  photoLoaded(slide: ContentMetadataItem, photo: HTMLImageElement) {
    this.loadedPhotos.set(slide.image, photo);
    if (this.papercut && !this.automaticFocus.has(slide.image)) {
      this.automaticFocus.set(slide.image, this.detectedFocus(photo));
    }
  }

  positionPhoto(focalPoint: FocalPoint | null) {
    this.papercut.photoPositions = withPhotoPosition(this.papercut.photoPositions, this.currentAlbumSlide.image, focalPoint);
  }

  showPhoto(change: number) {
    this.paused = true;
    this.advanceAlbum(change);
  }

  private detectedFocus(photo: HTMLImageElement): FocalPoint {
    try {
      const canvas = this.document.createElement("canvas");
      canvas.width = FOCUS_SAMPLE.width;
      canvas.height = FOCUS_SAMPLE.height;
      const context = canvas.getContext("2d");
      context.drawImage(photo, 0, 0, canvas.width, canvas.height);
      return photoFocus(context.getImageData(0, 0, canvas.width, canvas.height).data);
    } catch (error) {
      this.logger.warn("photo can't be examined, so it stays centred:", photo.src, error);
      return CENTRE_FOCUS;
    }
  }

  private advanceAlbum(change: number) {
    this.previousAlbumIndex = this.activeAlbumIndex;
    this.activeAlbumIndex = (this.activeAlbumIndex + change + this.allAlbumSlides.length) % this.allAlbumSlides.length;
    this.rebuildVisibleAlbum();
  }

  pageTitleOwned(): boolean {
    return !!this.publishedPageTitle && this.pageService.contentPageTitle() === this.publishedPageTitle;
  }

  private publishMobilePageTitle(): void {
    const mobile = !!this.document.defaultView?.matchMedia("(max-width: 767.98px)").matches;
    const shellCanDisplayTitle = this.pageShell?.showTitle && !this.pageShell.pageTitle;
    const titleAvailable = !this.pageService.contentPageTitle() || this.pageTitleOwned();
    if (shellCanDisplayTitle && titleAvailable && mobile && this.album?.showTitle && this.album?.title) {
      this.publishedPageTitle = this.album.title;
      this.pageService.setContentPageTitle(this.publishedPageTitle);
    } else {
      this.releaseMobilePageTitle();
    }
  }

  private releaseMobilePageTitle(): void {
    if (this.pageTitleOwned()) {
      this.pageService.setContentPageTitle(null);
    }
    this.publishedPageTitle = null;
  }

  introductoryTextClasses(withOverlayColour = true): string[] {
    const classes: string[] = withOverlayColour ? [this.overlay?.textColourClass || "colour-cloudy"] : [];
    const styles = this.album?.introductoryTextStyles;
    if (styles?.list) {
      classes.push(ListStyleMappings[styles.list]);
    }
    if (styles?.link) {
      classes.push(styles.link);
    }
    return classes;
  }

  get currentAlbumSlide(): ContentMetadataItem {
    if (this.activeAlbumIndex >= 0 && this.activeAlbumIndex < this.allAlbumSlides.length) {
      return this.allAlbumSlides[this.activeAlbumIndex];
    } else {
      return null;
    }
  }

  ngOnInit() {
    this.logger.info("ngOnInit:album:", this.album);
    this.subscriptions.push(this.systemConfigService.events().subscribe(systemConfig => {
      if (systemConfig?.backgrounds?.images?.length > 0) {
        this.allBackgrounds = systemConfig.backgrounds.images.filter(img => img.awsFileName);
        this.applyBackgroundFilter();
        this.logger.info("loaded", this.allBackgroundSlides.length, "background images from system config");
      }
    }));
    this.applyAlbumMetadata();
    this.publishMobilePageTitle();
  }

  ngOnChanges(changes: SimpleChanges) {
    if (changes["lazyLoadingMetadata"]) {
      this.applyAlbumMetadata();
    }
    if (changes["album"] || changes["lazyLoadingMetadata"]) {
      this.publishMobilePageTitle();
    }
  }

  @HostListener("window:resize")
  onWindowResize() {
    this.publishMobilePageTitle();
  }

  ngOnDestroy() {
    this.subscriptions.forEach(s => s.unsubscribe());
    if (this.intervalId) {
      clearInterval(this.intervalId);
    }
    this.releaseMobilePageTitle();
  }

  onHeightChange(height: number) {
    this.album.height = height;
  }

  private applyBackgroundFilter() {
    const names = this.album?.backgroundImageNames;
    if (names?.length > 0) {
      this.allBackgroundSlides = this.allBackgrounds.filter(img =>
        names.includes(img.originalFileName) || names.includes(img.awsFileName)
      );
    } else {
      this.allBackgroundSlides = this.allBackgrounds;
    }
    this.logger.info("applyBackgroundFilter:", this.allBackgroundSlides.length, "backgrounds selected");
    this.rebuildVisibleBackgrounds();
  }

  private applyAlbumMetadata() {
    const metadata = this.lazyLoadingMetadata?.contentMetadata;
    if (metadata?.files?.length > 0) {
      this.contentMetadata = metadata;
      this.allAlbumSlides = metadata.files;
      this.logger.info("applyAlbumMetadata:", this.allAlbumSlides.length, "album slides from", metadata.name);
      this.rebuildVisibleAlbum();
      this.startAutoAdvance();
    } else {
      this.logger.info("applyAlbumMetadata: no files in metadata");
    }
  }

  albumImageSource(item: ContentMetadataItem): string {
    return this.urlService.imageSourceFor(item, this.contentMetadata);
  }

  private rebuildVisibleAlbum() {
    const slides = this.allAlbumSlides;
    if (slides.length === 0) {
      this.visibleAlbumSlides = [];
      return;
    }
    const current = slides[this.activeAlbumIndex];
    const entries: { slide: ContentMetadataItem; active: boolean; key: string }[] = [
      {slide: current, active: true, key: `album-${this.activeAlbumIndex}`}
    ];
    if (this.previousAlbumIndex >= 0 && this.previousAlbumIndex !== this.activeAlbumIndex) {
      entries.push({slide: slides[this.previousAlbumIndex], active: false, key: `album-${this.previousAlbumIndex}`});
    }
    this.visibleAlbumSlides = entries;
  }

  private rebuildVisibleBackgrounds() {
    const slides = this.allBackgroundSlides;
    if (slides.length === 0) {
      this.visibleBackgroundSlides = [];
      return;
    }
    const current = slides[this.activeBackgroundIndex];
    const entries: { slide: Image; active: boolean; key: string }[] = [
      {slide: current, active: true, key: `bg-${this.activeBackgroundIndex}`}
    ];
    if (this.previousBackgroundIndex >= 0 && this.previousBackgroundIndex !== this.activeBackgroundIndex) {
      entries.push({slide: slides[this.previousBackgroundIndex], active: false, key: `bg-${this.previousBackgroundIndex}`});
    }
    this.visibleBackgroundSlides = entries;
  }

  private startAutoAdvance() {
    if (this.intervalId) {
      clearInterval(this.intervalId);
    }
    const interval = this.album?.slideInterval || 5000;
    this.logger.info("startAutoAdvance: interval", friendlyDuration(interval), "backgrounds:", this.allBackgroundSlides.length, "album:", this.allAlbumSlides.length);
    this.intervalId = setInterval(() => {
      if (this.allAlbumSlides.length > 1 && !this.paused) {
        this.advanceAlbum(1);
      }
      if (this.allBackgroundSlides.length > 1) {
        this.previousBackgroundIndex = this.activeBackgroundIndex;
        this.activeBackgroundIndex = (this.activeBackgroundIndex + 1) % this.allBackgroundSlides.length;
        this.rebuildVisibleBackgrounds();
      }
      this.logger.info("advanced: bg", this.activeBackgroundIndex, "album", this.activeAlbumIndex);
    }, interval);
  }
}
