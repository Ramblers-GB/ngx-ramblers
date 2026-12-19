import { describe, expect, it } from "vitest";
import { ImageCropperAndResizerComponent } from "./image-cropper-and-resizer";

function cropperWith(imageSource: string, loadedFileName: string | null): ImageCropperAndResizerComponent {
  const component: ImageCropperAndResizerComponent = Object.create(ImageCropperAndResizerComponent.prototype);
  component.imageSource = imageSource;
  component.originalFile = loadedFileName ? new File([], loadedFileName) : null;
  return component;
}

describe("ImageCropperAndResizerComponent image source", () => {
  it("has nothing to load once a chosen file is already in the editor", () => {
    expect(cropperWith("venue-map.png", "venue-map.png").imageSourceLoadable()).toBe(false);
  });

  it("can load an address typed in place of the chosen file", () => {
    expect(cropperWith("https://group.example.org.uk/map.png", "venue-map.png").imageSourceLoadable()).toBe(true);
    expect(cropperWith("site-content/map.png", null).imageSourceLoadable()).toBe(true);
  });

  it("has nothing to load when the box is empty", () => {
    expect(cropperWith("  ", null).imageSourceLoadable()).toBe(false);
  });
});
