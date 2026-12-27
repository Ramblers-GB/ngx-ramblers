import expect from "expect";
import sharp from "sharp";
import { describe, it } from "mocha";
import { reviewLogo, selectedLogoFrom } from "./annual-review-logos";
import { SystemConfig } from "../../../projects/ngx-ramblers/src/app/models/system.model";

describe("annual review group logos", () => {
  it("uses the logo a group has chosen for its own website header", () => {
    const config = {
      header: {selectedLogo: "wide.png"},
      logos: {images: [{originalFileName: "tall.png", awsFileName: "logos/1.png"}, {originalFileName: "wide.png", awsFileName: "logos/2.png"}]}
    } as SystemConfig;
    expect(selectedLogoFrom(config)).toBe("logos/2.png");
    expect(selectedLogoFrom({...config, header: {...config.header, selectedLogo: "gone.png"}})).toBeNull();
    expect(selectedLogoFrom(null)).toBeNull();
  });

  it("trims the surrounding space and keeps the logo to a sensible size", async () => {
    const mark = await sharp({create: {width: 2000, height: 400, channels: 3, background: "#204a30"}}).png().toBuffer();
    const source = await sharp({create: {width: 3000, height: 800, channels: 3, background: "#ffffff"}}).composite([{input: mark, gravity: "centre"}]).jpeg().toBuffer();
    const {width, height, format} = await sharp(await reviewLogo(source)).metadata();
    expect(format).toBe("png");
    expect(width).toBe(900);
    expect(height).toBeLessThan(190);
  });
});
