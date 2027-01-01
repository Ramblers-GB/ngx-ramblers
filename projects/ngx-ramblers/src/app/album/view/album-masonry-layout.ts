import { minBy, range } from "es-toolkit/compat";
import { MasonryColumn } from "../../models/content-text.model";

export function masonryColumns<T>(items: T[], columnCount: number, aspectRatioFor: (item: T) => number): T[][] {
  const columns: MasonryColumn<T>[] = range(0, Math.max(1, columnCount)).map(() => ({height: 0, items: []}));
  items.forEach(item => {
    const shortest = minBy(columns, column => column.height);
    shortest.items.push(item);
    shortest.height += 1 / aspectRatioFor(item);
  });
  return columns.map(column => column.items);
}
