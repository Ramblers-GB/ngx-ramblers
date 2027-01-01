import { masonryColumns } from "./album-masonry-layout";

describe("album masonry layout", () => {

  const aspectRatios = [1.5, 0.75, 1.33, 0.56, 1.78, 0.8, 1.5, 0.67, 1.2];
  const columnsFor = (ratios: number[], columnCount: number) =>
    masonryColumns(ratios.map((ratio, index) => ({ratio, index})), columnCount, item => item.ratio);

  it("adds each photo to the shortest column", () => {
    expect(columnsFor([1, 2, 2, 2], 2).map(column => column.map(item => item.index))).toEqual([[0, 3], [1, 2]]);
  });

  it("never moves a photo that is already showing when more are added", () => {
    const before = columnsFor(aspectRatios.slice(0, 5), 3);
    const after = columnsFor(aspectRatios, 3);
    before.forEach((column, index) => expect(after[index].slice(0, column.length)).toEqual(column));
  });

  it("shows every photo once", () => {
    const shown = columnsFor(aspectRatios, 4).flat().map(item => item.index).sort();
    expect(shown).toEqual(aspectRatios.map((_, index) => index));
  });
});
