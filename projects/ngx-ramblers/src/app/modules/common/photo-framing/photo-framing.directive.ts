import { computed, Directive, ElementRef, inject, OnDestroy, signal } from "@angular/core";
import { DOCUMENT } from "@angular/common";
import { NgxLoggerLevel } from "ngx-logger";
import { INTEREST_SAMPLE, looksPrinted, photoInterest, photoPixels, photoPosition, PRINT_SAMPLE, sampleSize } from "../../../functions/photo-framing";
import { PhotoInterest, PhotoPosition } from "../../../models/photo-framing.model";
import { Logger, LoggerFactory } from "../../../services/logger-factory.service";

@Directive({
  selector: "img[appPhotoFraming]",
  exportAs: "photoFraming",
  host: {
    "(load)": "examine()",
    "[style.object-position]": "objectPosition()",
    "[attr.data-settling]": "examined() ? null : ''"
  }
})
export class PhotoFramingDirective implements OnDestroy {
  private readonly logger: Logger = inject(LoggerFactory).createLogger("PhotoFramingDirective", NgxLoggerLevel.ERROR);
  private readonly photo: HTMLImageElement = inject(ElementRef).nativeElement;
  private readonly document = inject(DOCUMENT);
  private readonly ResizeObserverType = this.document.defaultView?.ResizeObserver;
  private readonly position = signal<PhotoPosition | null>(null);
  private interest: PhotoInterest | null = null;
  private resizeObserver: ResizeObserver | null = null;
  readonly whole = signal(false);
  readonly examined = signal(false);
  readonly objectPosition = computed(() => this.position() && !this.whole() ? `${this.position().x}% ${this.position().y}%` : null);

  async examine() {
    try {
      const {naturalWidth, naturalHeight} = this.photo;
      const print = sampleSize(naturalWidth, naturalHeight, PRINT_SAMPLE);
      const interest = sampleSize(naturalWidth, naturalHeight, INTEREST_SAMPLE);
      const file = await (await fetch(this.photo.currentSrc)).blob();
      const sample = await createImageBitmap(file, {resizeWidth: print.width, resizeHeight: print.height, resizeQuality: "high"});
      this.whole.set(naturalHeight > naturalWidth && looksPrinted(photoPixels(sample, this.document, print.width, print.height)));
      this.interest = photoInterest(photoPixels(sample, this.document, interest.width, interest.height));
      sample.close();
      this.reposition();
      if (this.ResizeObserverType && !this.resizeObserver && this.photo.isConnected) {
        this.resizeObserver = new this.ResizeObserverType(() => this.reposition());
        this.resizeObserver.observe(this.photo);
      }
    } catch (error) {
      this.logger.warn("photo can't be examined, so it keeps its usual position:", this.photo.src, error);
    } finally {
      this.examined.set(true);
    }
  }

  ngOnDestroy() {
    this.resizeObserver?.disconnect();
  }

  private reposition() {
    if (this.interest && this.photo.clientWidth && this.photo.clientHeight) {
      this.position.set(photoPosition(this.interest, this.photo.clientWidth, this.photo.clientHeight));
    }
  }
}
