import { clamp, max, range, sum } from "es-toolkit/compat";
import { CommonColour, PhotoInterest, PhotoPixels, PhotoPosition } from "../models/photo-framing.model";

export const PRINT_SAMPLE = 400;
export const INTEREST_SAMPLE = 100;
const ROW_STEP = 3;
const LETTERED_ROWS = .04;
const COLOURS = 4096;
const PLAIN_BACKGROUND = .45;
const HEADROOM = .12;
const KEPT_IN_VIEW = .95;
const PREFERRED_START = .35;
const PREFERENCE = .1;

export function sampleSize(width: number, height: number, longestSide: number): { width: number; height: number } {
  const scale = longestSide / Math.max(width, height, 1);
  return {width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale))};
}

export function photoPixels(photo: ImageBitmap, document: Document, width: number, height: number): PhotoPixels {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", {willReadFrequently: true});
  context.imageSmoothingQuality = "high";
  context.drawImage(photo, 0, 0, width, height);
  return {data: context.getImageData(0, 0, width, height).data, width, height};
}

function colourBucket(data: ArrayLike<number>, offset: number): number {
  return (data[offset] >> 4) << 8 | (data[offset + 1] >> 4) << 4 | data[offset + 2] >> 4;
}

function commonestColour({data, width}: PhotoPixels, row: number, columns: number[], overall: Uint32Array): CommonColour {
  const counts = new Uint32Array(COLOURS);
  return columns.reduce((best, column) => {
    const bucket = colourBucket(data, (row * width + column) * 4);
    counts[bucket]++;
    overall[bucket]++;
    return counts[bucket] > best.count ? {bucket, count: counts[bucket]} : best;
  }, {bucket: 0, count: 0});
}

function looksLettered({data, width}: PhotoPixels, row: number, columns: number[], {bucket, count}: CommonColour): boolean {
  const start = row * width * 4;
  if (count < width * .15) {
    return false;
  } else {
    const background = [0, 0, 0];
    columns.map(column => start + column * 4)
      .filter(offset => colourBucket(data, offset) === bucket)
      .forEach(offset => background.forEach((total, channel) => background[channel] = total + data[offset + channel]));
    const [red, green, blue] = background.map(total => total / count);
    const tally = {plain: 0, smooth: 0, letters: 0, onBackground: true};
    const ink: number[] = [];
    columns.forEach(column => {
      const offset = start + column * 4;
      const difference = Math.abs(data[offset] - red) + Math.abs(data[offset + 1] - green) + Math.abs(data[offset + 2] - blue);
      if (difference < 36) {
        const step = column === 0 ? 255 : Math.abs(data[offset] - data[offset - 4]) + Math.abs(data[offset + 1] - data[offset - 3]) + Math.abs(data[offset + 2] - data[offset - 2]);
        tally.plain++;
        tally.smooth += step < 9 ? 1 : 0;
        tally.letters += tally.onBackground ? 0 : 1;
        tally.onBackground = true;
      } else if (difference > 110) {
        ink.push(offset);
        tally.onBackground = false;
      }
    });
    if (tally.plain < width * .4 || tally.smooth < tally.plain * .7 || tally.letters < 6) {
      return false;
    } else {
      const directions = ink.map(offset => [data[offset] - red, data[offset + 1] - green, data[offset + 2] - blue]);
      const inkColour = [0, 1, 2].map(channel => sum(directions.map(direction => direction[channel])));
      const strength = Math.hypot(...inkColour);
      const oneColour = directions.filter(direction => sum(direction.map((value, channel) => value * inkColour[channel])) > .96 * strength * Math.hypot(...direction));
      return oneColour.length > ink.length * .85;
    }
  }
}

export function looksPrinted(pixels: PhotoPixels): boolean {
  const columns = range(pixels.width);
  const rows = range(0, pixels.height, ROW_STEP);
  const overall = new Uint32Array(COLOURS);
  const colours = rows.map(row => commonestColour(pixels, row, columns, overall));
  return max(overall) > pixels.width * rows.length * PLAIN_BACKGROUND
    || rows.filter((row, index) => looksLettered(pixels, row, columns, colours[index])).length > rows.length * LETTERED_ROWS;
}

export function photoInterest({data, width, height}: PhotoPixels): PhotoInterest {
  const brightness = (column: number, row: number) => {
    const offset = (clamp(row, 0, height - 1) * width + clamp(column, 0, width - 1)) * 4;
    return .51 * data[offset] + .71 * data[offset + 1] + .07 * data[offset + 2];
  };
  const interest = {columns: range(width).map(() => 0), rows: range(height).map(() => 0)};
  range(width * height).forEach(pixel => {
    const column = pixel % width;
    const row = Math.floor(pixel / width);
    const [red, green, blue] = [data[pixel * 4], data[pixel * 4 + 1], data[pixel * 4 + 2]];
    const light = brightness(column, row);
    const detail = Math.min(255, Math.abs(4 * light - brightness(column - 1, row) - brightness(column + 1, row) - brightness(column, row - 1) - brightness(column, row + 1))) / 255;
    const strength = Math.hypot(red, green, blue) || 1;
    const closeness = 1 - Math.hypot(red / strength - .78, green / strength - .57, blue / strength - .44);
    const skin = closeness > .8 && light > 64 && light < 242 ? (closeness - .8) / .2 : 0;
    const score = detail * .2 + skin * skin * .63 * (detail + .1);
    interest.columns[column] += score;
    interest.rows[row] += score;
  });
  return interest;
}

function bestStart(scores: number[], length: number, headroom = 0): number {
  const spare = scores.length - length;
  if (spare <= 0) {
    return 50;
  } else {
    const totals = range(spare + 1).map(start => sum(scores.slice(start, start + length)) * (1 - PREFERENCE * Math.abs(start / spare - PREFERRED_START)));
    const best = totals.indexOf(max(totals));
    const highest = Math.max(0, best - Math.round(length * headroom));
    const inView = (start: number) => sum(scores.slice(start, start + length));
    const start = range(highest, best).find(candidate => inView(candidate) >= inView(best) * KEPT_IN_VIEW) ?? best;
    return Math.round(start / spare * 100);
  }
}

export function photoPosition(interest: PhotoInterest, frameWidth: number, frameHeight: number): PhotoPosition {
  const width = interest.columns.length;
  const height = interest.rows.length;
  const frame = frameWidth / frameHeight;
  return {
    x: bestStart(interest.columns, Math.round(Math.min(width, height * frame))),
    y: bestStart(interest.rows, Math.round(Math.min(height, width / frame)), HEADROOM)
  };
}
