import { TestBed } from "@angular/core/testing";
import { LoggerTestingModule } from "ngx-logger/testing";
import { AlbumGridComponent } from "./album-grid";
import { UrlService } from "../../services/url.service";
import { DateUtilsService } from "../../services/date-utils.service";
import { ContentMetadataItem, LazyLoadingMetadata } from "../../models/content-metadata.model";
import { GridLayoutMode, GridViewOptions } from "../../models/content-text.model";

describe("AlbumGridComponent", () => {

  const photoShapes: Record<string, number> = {"wide.jpg": 2, "tall.jpg": 0.5};

  class FakeImage {
    onload: () => void;
    onerror: () => void;
    naturalWidth = 0;
    naturalHeight = 1;

    set src(source: string) {
      this.naturalWidth = photoShapes[source] || 0;
      queueMicrotask(() => this.naturalWidth ? this.onload() : this.onerror());
    }
  }

  function metadataFor(availableSlides: ContentMetadataItem[]): LazyLoadingMetadata {
    return {contentMetadata: null, availableSlides, selectedSlides: [], activeSlideIndex: 0};
  }

  function photos(count: number): ContentMetadataItem[] {
    return Array.from({length: count}, (_, index) => ({_id: `photo-${index}`, image: `photo-${index}.jpg`}));
  }

  function grid(slides: ContentMetadataItem[]): AlbumGridComponent {
    TestBed.configureTestingModule({
      imports: [LoggerTestingModule],
      providers: [
        {provide: UrlService, useValue: {imageSourceFor: (item: ContentMetadataItem) => item.image}},
        {provide: DateUtilsService, useValue: {}}
      ]
    });
    const component = TestBed.runInInjectionContext(() => new AlbumGridComponent());
    component.gridViewOptions = {layoutMode: GridLayoutMode.BALANCED, maxColumns: 2} as GridViewOptions;
    component.lazyLoadingMetadataValue = metadataFor(slides);
    return component;
  }

  beforeEach(() => vi.stubGlobal("Image", FakeImage));
  afterEach(() => vi.unstubAllGlobals());

  it("shows a few rows at a time until every photo is showing", async () => {
    const component = grid(photos(8));
    expect(component.slidesInView()).toHaveLength(0);
    await component.revealMore();
    expect(component.slidesInView()).toHaveLength(6);
    expect(component.moreToReveal()).toBe(true);
    await component.revealMore();
    expect(component.slidesInView()).toHaveLength(8);
    expect(component.moreToReveal()).toBe(false);
  });

  it("starts again when the album changes while photos are still on their way", async () => {
    const component = grid(photos(8));
    const position = component.revealPosition();
    const revealing = component.revealMore();
    component.lazyLoadingMetadataValue = metadataFor(photos(4));
    await revealing;
    expect(component.slidesInView()).toHaveLength(0);
    expect(component.revealPosition()).not.toEqual(position);
    await component.revealMore();
    expect(component.slidesInView()).toHaveLength(4);
  });

  it("gives each photo its own shape before it has been saved", async () => {
    const component = grid([{image: "wide.jpg"}, {image: "tall.jpg"}]);
    await component.revealMore();
    expect(component.balancedItemsFor(component.slidesInView()).map(item => item.aspectRatio)).toEqual([2, 0.5]);
  });
});
