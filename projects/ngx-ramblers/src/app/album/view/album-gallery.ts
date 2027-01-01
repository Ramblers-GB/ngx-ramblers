import { Component, inject, Input, OnDestroy, OnInit } from "@angular/core";
import { Gallery, GalleryComponent, GalleryImageDef, GalleryRef, GalleryThumbDef, ImageItem, IframeItem } from "ng-gallery";
import { ContentMetadata, ContentMetadataItem, imageAlt, LazyLoadingMetadata } from "../../models/content-metadata.model";
import { PageService } from "../../services/page.service";
import { ContentMetadataService } from "../../services/content-metadata.service";
import { UrlService } from "../../services/url.service";
import { LoggerFactory } from "../../services/logger-factory.service";
import { NgxLoggerLevel } from "ngx-logger";
import { DateUtilsService } from "../../services/date-utils.service";
import { AlbumData, AlbumView, ImageFit, LoadingStrategy, ThumbPosition, ThumbView, VerticalPosition } from "../../models/content-text.model";
import { coerceBooleanProperty } from "@angular/cdk/coercion";
import { StringUtilsService } from "../../services/string-utils.service";
import { YouTubeService } from "../../services/youtube.service";
import { YouTubeQuality } from "../../models/youtube.model";

const BLANK_THUMBNAIL = "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==";

@Component({
    selector: "app-album-gallery",
    styleUrls: ["./album-gallery.sass"],
    template: `
      @if (showGallery && hasMediaItems) {
        <gallery class="gallery-customise mt-4"
                 [id]="galleryDomId || galleryId"
                 [autoPlay]="album?.slideInterval>0"
                 [playerInterval]="album?.slideInterval"
                 [imageSize]="ImageFit.COVER"
                 [thumbPosition]="album.galleryViewOptions?.thumbPosition || ThumbPosition.LEFT"
                 [thumbView]="ThumbView.DEFAULT"
                 [thumbImageSize]="album.galleryViewOptions?.thumbImageSize || ImageFit.COVER"
                 [thumb]="!album.galleryViewOptions?.thumb"
                 [loadingStrategy]="album.galleryViewOptions?.loadingStrategy || LoadingStrategy.LAZY"
                 [dots]="album?.galleryViewOptions?.dots||true"
                 (indexChange)="indexChange()"
                 [dotsPosition]="album?.galleryViewOptions?.dotsPosition || VerticalPosition.BOTTOM">
          <ng-container *galleryImageDef="let item; let active = active">
            @if (active) {
              <div class="item-panel-heading">
                <div>{{ item?.alt }}</div>
              </div>
            }
          </ng-container>
          <img *galleryThumbDef="let item; let index = index" class="gallery-thumb-photo" alt="" loading="lazy" decoding="async"
               [src]="thumbnailFor(mediaItems[index])"
               [style.object-fit]="album.galleryViewOptions?.thumbImageSize || ImageFit.COVER">
        </gallery>
      }`,
    imports: [GalleryComponent, GalleryImageDef, GalleryThumbDef]
})

export class AlbumGalleryComponent implements OnInit, OnDestroy {
  loggerFactory: LoggerFactory = inject(LoggerFactory);
  private logger = this.loggerFactory.createLogger("AlbumGalleryComponent", NgxLoggerLevel.ERROR);
  public preview: boolean;
  private galleryRef: GalleryRef;

  @Input("preview") set previewValue(value: boolean) {
    this.preview = coerceBooleanProperty(value);
    this.logger.info("preview:", this.preview);
  }

  @Input("lazyLoadingMetadata") set lazyLoadingMetadataValue(lazyLoadingMetadata: LazyLoadingMetadata) {
    this.lazyLoadingMetadata = lazyLoadingMetadata;
    this.initialiseMetadata();
  }

  @Input("album") set albumDataValue(album: AlbumData) {
    this.album = album;
    this.initialiseMetadata();
  }

  @Input("photoCount") set photoCountValue(photoCount: number) {
    if (this.galleryRef && photoCount > this.photosLoaded) {
      this.addRemainingPhotos();
    }
  }

  @Input()
  public index: number;
  public lazyLoadingMetadata: LazyLoadingMetadata;
  public album: AlbumData;
  public gallery: Gallery = inject(Gallery);
  public stringUtils: StringUtilsService = inject(StringUtilsService);
  public pageService: PageService = inject(PageService);
  public dateUtils: DateUtilsService = inject(DateUtilsService);
  public contentMetadataService: ContentMetadataService = inject(ContentMetadataService);
  protected urlService: UrlService = inject(UrlService);
  private youtubeService: YouTubeService = inject(YouTubeService);
  public contentMetadata: ContentMetadata;
  public galleryId: string;
  public galleryDomId: string;
  public albumView: AlbumView = AlbumView.GRID;
  public showGallery = false;
  private autoPlayEnabled = true;
  private photosLoaded = 0;
  protected readonly ImageFit = ImageFit;
  protected readonly ThumbPosition = ThumbPosition;
  protected readonly ThumbView = ThumbView;
  protected readonly LoadingStrategy = LoadingStrategy;
  protected readonly VerticalPosition = VerticalPosition;

  ngOnInit() {
    this.logger.info("ngOnInit:album:", this.album, "with galleryId:", this.galleryId);
    this.youtubeService.setupIframeTracking((state) => this.handlePlayerStateChange(state));
  }

  ngOnDestroy() {
    this.youtubeService.cleanupIframeTracking();
  }

  private handlePlayerStateChange(state: number) {
    const isPlaying = state === 1;
    if (isPlaying) {
      this.galleryRef?.stop();
      this.autoPlayEnabled = false;
      this.logger.info("Video playing - gallery autoplay paused");
    } else {
      if (!this.autoPlayEnabled && this.album?.slideInterval > 0) {
        this.galleryRef?.play();
        this.autoPlayEnabled = true;
        this.logger.info("Video stopped - gallery autoplay resumed");
      }
    }
  }

  private initialiseMetadata() {
    if (this.lazyLoadingMetadata?.availableSlides && this.album) {
      if (this.album.albumView) {
        this.albumView = this.album.albumView;
      }
      this.showGallery = false;
      this.galleryId = this.stringUtils.kebabCase(this.album.name);
      this.galleryDomId = `${this.galleryId}-${this.dateUtils.dateTimeNowAsValue()}`;
      setTimeout(() => {
        this.showGallery = true;
        this.galleryRef = this.gallery.ref(this.galleryDomId);
        if (this.galleryRef) {
          try {
            this.logger.info("initialiseMetadata:resetting galleryRef with galleryDomId:", this.galleryDomId);
            this.galleryRef.reset();
          } catch (e) {
            this.logger.error(e);
          }
        } else {
          this.logger.info("initialiseMetadata:not resetting galleryRef:", this.galleryRef);
        }
        this.logger.info("initialiseMetadata:lazyLoadingMetadata:", this.lazyLoadingMetadata);
        this.loadPhotos();
        this.youtubeService.triggerIframeTracking();
      });
    } else {
      this.logger.info("initialiseMetadata:lazyLoadingMetadata not initialised yet:");
    }
  }

  private loadPhotos() {
    this.photosLoaded = this.mediaItems.length;
    this.galleryRef.load(this.mediaItems.map(item => this.toGalleryItem(item)));
  }

  private addRemainingPhotos() {
    const remaining = this.mediaItems.slice(this.photosLoaded);
    this.photosLoaded = this.mediaItems.length;
    remaining.forEach(item => this.galleryRef.add(this.toGalleryItem(item)));
  }

  private toGalleryItem(item: ContentMetadataItem): ImageItem | IframeItem {
    return item.youtubeId
      ? new IframeItem({
        src: this.youtubeService.embedUrl(item.youtubeId, true),
        thumb: BLANK_THUMBNAIL
      })
      : new ImageItem({
        alt: imageAlt(item),
        src: this.urlService.imageSourceFor(item, this.lazyLoadingMetadata?.contentMetadata),
        thumb: BLANK_THUMBNAIL
      });
  }

  thumbnailFor(item: ContentMetadataItem): string {
    return item?.youtubeId ? this.youtubeService.thumbnailUrl(item.youtubeId, YouTubeQuality.HQ)
      : this.urlService.imageSourceFor(item, this.lazyLoadingMetadata?.contentMetadata);
  }

  get mediaItems(): ContentMetadataItem[] {
    return this.lazyLoadingMetadata?.availableSlides || [];
  }

  get hasMediaItems(): boolean {
    return this.mediaItems.length > 0;
  }

  indexChange() {
    this.youtubeService.triggerIframeTracking();
  }

}
