import { range } from "es-toolkit/compat";
import { PAPERCUT_COLOURS, PAPERCUT_OUTLINES, CENTRE_FOCUS, defaultPapercutBackground, draggedFocus, FOCUS_SAMPLE, longestWordInEms, papercutPanel, papercutPanelWidth, photoFocus, photoPositionFor, withPhotoPosition } from "./papercut";
import { PAPERCUT_PANEL_WIDTH, PapercutShape } from "../models/papercut.model";

function photoWithDetail(left: number, top: number, size: number): number[] {
  return range(FOCUS_SAMPLE.width * FOCUS_SAMPLE.height).flatMap(pixel => {
    const x = pixel % FOCUS_SAMPLE.width;
    const y = Math.floor(pixel / FOCUS_SAMPLE.width);
    const detailed = x >= left && x < left + size && y >= top && y < top + size;
    const shade = detailed && (x + y) % 2 === 0 ? 0 : 200;
    return [shade, shade, shade, 255];
  });
}

describe("papercut", () => {

  it("draws every outline from top to bottom with the path beyond the panel", () => {
    PAPERCUT_OUTLINES.forEach(outline => {
      [outline.panel, outline.path].forEach(points => {
        const heights = points.map(([, y]) => y);
        expect(heights[0]).toBe(0);
        expect(heights[heights.length - 1]).toBe(100);
        expect(heights).toEqual([...heights].sort((a, b) => a - b));
      });
      expect(outline.path[0][0]).toBeGreaterThan(outline.panel[0][0]);
    });
  });

  it("lets every shape and the default colours take turns when none are chosen", () => {
    const panels = range(PAPERCUT_OUTLINES.length).map(index => papercutPanel(defaultPapercutBackground(), index, true));
    expect(new Set(panels.map(panel => panel.panelOutline)).size).toBe(PAPERCUT_OUTLINES.length);
    expect(new Set(panels.map(panel => panel.colour)).size).toBe(PAPERCUT_COLOURS.length);
  });

  it("uses only the chosen shapes and colours", () => {
    const background = {...defaultPapercutBackground(), shapes: [PapercutShape.STREAM], colourClasses: ["colour-sunset"]};
    const panels = range(4).map(index => papercutPanel(background, index, true));
    expect(new Set(panels.map(panel => panel.panelOutline)).size).toBe(1);
    expect(new Set(panels.map(panel => panel.colour))).toEqual(new Set(["rgb(240, 128, 80)"]));
  });

  it("keeps the panel width within limits", () => {
    expect(papercutPanelWidth(null)).toBe(PAPERCUT_PANEL_WIDTH.initial);
    expect(papercutPanelWidth(null, 5)).toBe(PAPERCUT_PANEL_WIDTH.min);
    expect(papercutPanelWidth(null, 95)).toBe(PAPERCUT_PANEL_WIDTH.max);
  });

  it("allows room for the longest word in a title", () => {
    expect(longestWordInEms("Walk with Canterbury Ramblers")).toBeCloseTo(6.2);
    expect(longestWordInEms("Walk on")).toBe(longestWordInEms(null));
  });

  it("finds the busiest part of a photo", () => {
    const right = photoFocus(photoWithDetail(48, 18, 12));
    expect(right.x).toBeGreaterThan(65);
    expect(right.x).toBeLessThan(85);
    expect(photoFocus(photoWithDetail(6, 18, 12)).x).toBeLessThan(30);
  });

  it("centres a photo with no detail", () => {
    expect(photoFocus(photoWithDetail(0, 0, 0))).toEqual(CENTRE_FOCUS);
  });

  it("moves a photo with the pointer, only where part of it is hidden", () => {
    const frame = {width: 400, height: 400};
    const photo = {width: 1600, height: 800};
    expect(draggedFocus(CENTRE_FOCUS, {x: 100, y: 50}, frame, photo)).toEqual({x: 25, y: 50, zoom: 1});
    expect(draggedFocus(CENTRE_FOCUS, {x: -900, y: 0}, frame, photo).x).toBe(100);
  });

  it("remembers one position for each photo and forgets it on request", () => {
    const focalPoint = {x: 20, y: 30, zoom: 1};
    const positions = withPhotoPosition(withPhotoPosition([], "a.jpg", CENTRE_FOCUS), "a.jpg", focalPoint);
    expect(positions).toEqual([{image: "a.jpg", focalPoint}]);
    expect(photoPositionFor({...defaultPapercutBackground(), photoPositions: positions}, "a.jpg")).toEqual(focalPoint);
    expect(withPhotoPosition(positions, "a.jpg", null)).toEqual([]);
  });
});
