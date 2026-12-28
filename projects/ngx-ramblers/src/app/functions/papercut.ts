import { clamp, isEmpty, range, sum } from "es-toolkit/compat";
import {
  PAPERCUT_PANEL_WIDTH,
  PapercutBackground,
  PapercutOutline,
  PapercutPanel,
  PapercutPhotoPosition,
  PapercutPoint,
  PapercutShape
} from "../models/papercut.model";
import { ColourSelector, colourSelectors } from "../models/system.model";
import { FocalPoint } from "../models/image-cropper.model";

const FOCUS_COLUMNS = 12;
const FOCUS_ROWS = 9;
const CELL_PIXELS = 6;
const CENTRE_BIAS = 0.45;
const MINIMUM_WORD_LENGTH = 6;
const CHARACTER_WIDTH_IN_EMS = 0.62;
export const FOCUS_SAMPLE = {width: FOCUS_COLUMNS * CELL_PIXELS, height: FOCUS_ROWS * CELL_PIXELS};
export const CENTRE_FOCUS: FocalPoint = {x: 50, y: 50, zoom: 1};

export const PAPERCUT_OUTLINES: PapercutOutline[] = [
  {
    shape: PapercutShape.LANE,
    name: "Lane",
    panel: [[4, 0], [8, 11], [4, 34], [-4, 52], [-8, 65], [-10, 74], [-13, 100]],
    path: [[13, 0], [16, 14], [2, 54], [1, 75], [6, 100]]
  },
  {
    shape: PapercutShape.STREAM,
    name: "Stream",
    panel: [[-16, 0], [-6, 12], [4, 27], [6, 42], [-2, 56], [-12, 68], [-14, 82], [-6, 100]],
    path: [[-4, 0], [8, 13], [18, 28], [20, 44], [11, 60], [1, 72], [0, 83], [10, 100]]
  },
  {
    shape: PapercutShape.VALLEY,
    name: "Valley",
    panel: [[21, 0], [-2, 14], [-8, 32], [-9, 47], [-13, 74], [-26, 91], [-38, 100]],
    path: [[39, 0], [25, 5], [9, 22], [9, 39], [11, 48], [15, 74], [8, 90], [2, 100]]
  },
  {
    shape: PapercutShape.HILLSIDE,
    name: "Hillside",
    panel: [[-15, 0], [-13, 14], [-13, 27], [-9, 44], [-5, 56], [4, 69], [9, 84], [9, 92], [7, 100]],
    path: [[3, 0], [-1, 25], [-1, 46], [13, 85], [10, 100]]
  },
  {
    shape: PapercutShape.BRIDLEWAY,
    name: "Bridleway",
    panel: [[14, 0], [6, 16], [-6, 30], [-14, 48], [-12, 66], [-2, 82], [2, 100]],
    path: [[28, 0], [19, 15], [6, 32], [-1, 50], [2, 67], [13, 84], [18, 100]]
  },
  {
    shape: PapercutShape.ESTUARY,
    name: "Estuary",
    panel: [[-4, 0], [-7, 18], [-12, 36], [-10, 55], [-1, 72], [10, 87], [16, 100]],
    path: [[5, 0], [3, 18], [0, 36], [6, 54], [18, 70], [30, 85], [38, 100]]
  }
];

export const PAPERCUT_COLOURS: ColourSelector[] = ["colour-mintcake", "colour-sunset", "colour-sunrise", "colour-rosycheeks"]
  .map(colourClass => colourSelectors.find(selector => selector.class === colourClass));

export function defaultPapercutBackground(): PapercutBackground {
  return {shapes: [], colourClasses: [], panelWidth: PAPERCUT_PANEL_WIDTH.initial, photoPositions: []};
}

export function papercutOutline(points: PapercutPoint[]): string {
  const edge = points.map(([x, y]) => `${x} ${y}`).join("L");
  return `M-3000 -1L${points[0][0]} -1L${edge}L${points[points.length - 1][0]} 101L-3000 101Z`;
}

export function papercutPanelWidth(background: PapercutBackground | null, width = background?.panelWidth): number {
  return clamp(width || PAPERCUT_PANEL_WIDTH.initial, PAPERCUT_PANEL_WIDTH.min, PAPERCUT_PANEL_WIDTH.max);
}

export function papercutPanel(background: PapercutBackground, index: number, active: boolean): PapercutPanel {
  const chosenOutlines = PAPERCUT_OUTLINES.filter(outline => background.shapes?.includes(outline.shape));
  const outlines = isEmpty(chosenOutlines) ? PAPERCUT_OUTLINES : chosenOutlines;
  const chosenColours = PAPERCUT_COLOURS.filter(colour => background.colourClasses?.includes(colour.class));
  const colours = isEmpty(chosenColours) ? PAPERCUT_COLOURS : chosenColours;
  const outline = outlines[index % outlines.length];
  return {
    key: `papercut-${index}`,
    active,
    colour: colours[index % colours.length].colour,
    panelOutline: papercutOutline(outline.panel),
    pathOutline: papercutOutline(outline.path)
  };
}

export function longestWordInEms(text: string): number {
  return Math.max(MINIMUM_WORD_LENGTH, ...(text || "").split(/\s+/).map(word => word.length)) * CHARACTER_WIDTH_IN_EMS;
}

export function photoPositionFor(background: PapercutBackground, image: string): FocalPoint | null {
  return background?.photoPositions?.find(position => position.image === image)?.focalPoint || null;
}

export function withPhotoPosition(positions: PapercutPhotoPosition[], image: string, focalPoint: FocalPoint | null): PapercutPhotoPosition[] {
  const others = (positions || []).filter(position => position.image !== image);
  return focalPoint ? [...others, {image, focalPoint}] : others;
}

export function draggedFocus(start: FocalPoint, moved: { x: number; y: number }, frame: { width: number; height: number }, photo: { width: number; height: number }): FocalPoint {
  const scale = Math.max(frame.width / photo.width, frame.height / photo.height);
  const dragged = (from: number, distance: number, hidden: number) => hidden < 1 ? from : clamp(from - distance / hidden * 100, 0, 100);
  return {
    x: dragged(start.x, moved.x, photo.width * scale - frame.width),
    y: dragged(start.y, moved.y, photo.height * scale - frame.height),
    zoom: 1
  };
}

export function photoFocus(pixels: ArrayLike<number>): FocalPoint {
  const {width, height} = FOCUS_SAMPLE;
  const channel = (x: number, y: number, offset: number) => pixels[(y * width + x) * 4 + offset];
  const difference = (x: number, y: number, otherX: number, otherY: number) =>
    sum([0, 1, 2].map(offset => Math.abs(channel(x, y, offset) - channel(otherX, otherY, offset))));
  const cells = range(FOCUS_COLUMNS * FOCUS_ROWS).map(cell => {
    const column = cell % FOCUS_COLUMNS;
    const row = Math.floor(cell / FOCUS_COLUMNS);
    const detail = sum(range(CELL_PIXELS * CELL_PIXELS).map(pixel => {
      const x = column * CELL_PIXELS + pixel % CELL_PIXELS;
      const y = row * CELL_PIXELS + Math.floor(pixel / CELL_PIXELS);
      return difference(x, y, Math.min(x + 1, width - 1), y) + difference(x, y, x, Math.min(y + 1, height - 1));
    }));
    const fromCentre = Math.hypot((column + 0.5) / FOCUS_COLUMNS - 0.5, (row + 0.5) / FOCUS_ROWS - 0.5) / Math.SQRT1_2;
    return {column, row, score: detail * (1 - CENTRE_BIAS * fromCentre)};
  });
  const neighbours = (column: number, row: number) => cells.filter(cell => Math.abs(cell.column - column) <= 1 && Math.abs(cell.row - row) <= 1);
  const busiest = cells
    .map(cell => ({cell, total: sum(neighbours(cell.column, cell.row).map(neighbour => neighbour.score))}))
    .reduce((best, candidate) => candidate.total > best.total ? candidate : best);
  if (busiest.total === 0) {
    return CENTRE_FOCUS;
  } else {
    const around = neighbours(busiest.cell.column, busiest.cell.row);
    const centreOf = (position: (cell: { column: number; row: number }) => number, size: number) =>
      Math.round(sum(around.map(cell => (position(cell) + 0.5) * cell.score)) / busiest.total / size * 100);
    return {x: centreOf(cell => cell.column, FOCUS_COLUMNS), y: centreOf(cell => cell.row, FOCUS_ROWS), zoom: 1};
  }
}
