import { range } from "es-toolkit/compat";
import { looksPrinted, photoInterest, photoPosition, sampleSize } from "./photo-framing";
import { PhotoPixels } from "../models/photo-framing.model";

const SKY = [120, 170, 220];
const NAVY = [40, 50, 110];
const WHITE = [250, 250, 250];
const SKIN = [210, 150, 118];

function picture(width: number, height: number, colourAt: (x: number, y: number) => number[]): PhotoPixels {
  return {width, height, data: range(width * height).flatMap(pixel => [...colourAt(pixel % width, Math.floor(pixel / width)), 255])};
}

function landscape(x: number, y: number): number[] {
  return y < 60 ? SKY.map(channel => channel - y) : [90 + (x * 37 + y * 17) % 60, 120 + (x * 23 + y * 41) % 70, 50 + (x * 13 + y * 29) % 40];
}

describe("deciding how to show a photo", () => {
  it("recognises a book cover by the lettering printed over its photo", () => {
    expect(looksPrinted(picture(100, 140, (x, y) => y < 115 ? landscape(x, y) : (y % 8 < 4 && x > 10 && x < 80 && x % 5 < 2 ? WHITE : NAVY)))).toBe(true);
  });

  it("recognises a map or document by its plain background", () => {
    expect(looksPrinted(picture(100, 140, (x, y) => x % 9 === 0 || y % 11 === 0 ? NAVY : WHITE))).toBe(true);
  });

  it("doesn't mistake a photo with a clear sky for something printed", () => {
    expect(looksPrinted(picture(100, 140, landscape))).toBe(false);
  });

  it("keeps people in view when a photo has to be cropped", () => {
    const walkers = (x: number, y: number) => y > 110 && y < 130 && x > 60 && x < 85 ? SKIN.map(channel => channel - (x + y) % 3 * 20) : [110, 150, 90];
    const interest = photoInterest(picture(100, 140, walkers));
    expect(photoPosition(interest, 400, 300).y).toBeGreaterThan(80);
    expect(photoPosition(interest, 200, 600).x).toBeGreaterThan(50);
    expect(photoPosition(interest, 100, 140)).toEqual({x: 50, y: 50});
  });

  it("samples a photo without changing its shape", () => {
    expect(sampleSize(1500, 2000, 400)).toEqual({width: 300, height: 400});
  });
});
