import { beforeEach, describe, expect, it } from "vitest";
import { TestBed } from "@angular/core/testing";
import { ImageFit, PageContentColumn } from "../../../models/content-text.model";
import { UrlService } from "../../../services/url.service";
import { ColumnImageDisplaySettingsComponent } from "./column-image-display-settings";

describe("ColumnImageDisplaySettingsComponent", () => {

  beforeEach(() => TestBed.configureTestingModule({
    imports: [ColumnImageDisplaySettingsComponent],
    providers: [{provide: UrlService, useValue: {imageSource: (source: string) => source}}]
  }).compileComponents());

  function componentFor(column: Partial<PageContentColumn>) {
    const fixture = TestBed.createComponent(ColumnImageDisplaySettingsComponent);
    fixture.componentInstance.column = column as PageContentColumn;
    fixture.detectChanges();
    return fixture;
  }

  it("clears every size, crop and zoom setting when going back to default", () => {
    const fixture = componentFor({
      imageFit: ImageFit.COVER,
      imagePadding: 16,
      imageHeight: 320,
      imageFocalPoint: {x: 20, y: 30, zoom: 2},
      imageCropperPosition: {x1: 10, y1: 10, x2: 80, y2: 80}
    });
    fixture.componentInstance.resetImageSettings();
    expect(fixture.componentInstance.column).toEqual({
      imageFit: null,
      imagePadding: null,
      imageHeight: null,
      imageFocalPoint: null,
      imageCropperPosition: null
    } as PageContentColumn);
    expect(fixture.componentInstance.imageSettingsChanged()).toBe(false);
  });

  it("offers back to default when only a height or a crop remains", () => {
    expect(componentFor({imageHeight: 320}).componentInstance.imageSettingsChanged()).toBe(true);
    expect(componentFor({imageCropperPosition: {x1: 0, y1: 0, x2: 60, y2: 100}}).componentInstance.imageSettingsChanged()).toBe(true);
  });

  it("does not offer back to default for an uncropped image", () => {
    expect(componentFor({imageCropperPosition: {x1: 0, y1: 0, x2: 100, y2: 100}}).componentInstance.imageSettingsChanged()).toBe(false);
  });

  it("leaves the zoom alone when the mouse wheel scrolls over the image", () => {
    const fixture = componentFor({imageFocalPoint: {x: 50, y: 50, zoom: 1}});
    const wheel = new WheelEvent("wheel", {deltaY: -100, cancelable: true, bubbles: true});
    fixture.nativeElement.querySelector(".focal-point-container").dispatchEvent(wheel);
    expect(wheel.defaultPrevented).toBe(false);
    expect(fixture.componentInstance.column.imageFocalPoint.zoom).toEqual(1);
  });
});
