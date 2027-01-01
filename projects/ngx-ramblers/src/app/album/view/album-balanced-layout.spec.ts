import { sum } from "es-toolkit/compat";
import { balancedItems, balancedRows } from "./album-balanced-layout";

const LANDSCAPE = 1.5;
const PORTRAIT = 0.75;

describe("album balanced layout", () => {

  it("keeps photos in the order they were added", () => {
    const aspectRatios = [1.5, 0.75, 1.33, 0.56, 1.78, 0.8, 1.5, 0.67, 1.2];
    expect(balancedRows(aspectRatios, 2).flat()).toEqual(aspectRatios);
  });

  it("shares a row between landscape photos according to the chosen columns", () => {
    expect(balancedRows([LANDSCAPE, LANDSCAPE, LANDSCAPE, LANDSCAPE], 2)).toEqual([[LANDSCAPE, LANDSCAPE], [LANDSCAPE, LANDSCAPE]]);
  });

  it("does not leave a single photo alone on the last row", () => {
    expect(balancedRows([LANDSCAPE, LANDSCAPE, LANDSCAPE, LANDSCAPE, PORTRAIT], 2)).toEqual([[LANDSCAPE, LANDSCAPE], [LANDSCAPE, LANDSCAPE, PORTRAIT]]);
  });

  it("gives every photo in a row the same height and fills the row", () => {
    const items = balancedItems([1.5, 0.75, 1.33, 0.56, 1.78, 0.8, 1.5], 2);
    const rows = balancedRows(items.map(item => item.aspectRatio), 2);
    const rowStarts = rows.map((_, index) => sum(rows.slice(0, index).map(row => row.length)));
    rows.forEach((row, index) => {
      const rowItems = items.slice(rowStarts[index], rowStarts[index] + row.length);
      const heights = rowItems.map(item => item.rowShare / item.aspectRatio);
      expect(sum(rowItems.map(item => item.rowShare))).toBeCloseTo(1);
      expect(rowItems.every(item => item.rowWidth === 1)).toBe(true);
      heights.forEach(height => expect(height).toBeCloseTo(heights[0]));
    });
  });

  it("does not stretch a lone portrait photo across the whole album", () => {
    expect(balancedItems([PORTRAIT], 2)[0].rowWidth).toBe(0.5);
  });

  it("puts each photo on its own row in a single column", () => {
    expect(balancedRows([PORTRAIT, PORTRAIT, LANDSCAPE], 1)).toEqual([[PORTRAIT], [PORTRAIT], [LANDSCAPE]]);
  });

  it("copes with an album that has no photos", () => {
    expect(balancedItems([], 2)).toEqual([]);
  });
});
