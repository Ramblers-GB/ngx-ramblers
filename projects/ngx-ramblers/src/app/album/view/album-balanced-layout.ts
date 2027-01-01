import { clamp, last, sum } from "es-toolkit/compat";
import { BalancedItem } from "../../models/content-text.model";

export const TYPICAL_PHOTO_ASPECT_RATIO = 1.5;
export const ROW_WRAP_ALLOWANCE = 0.999;
export const YOUTUBE_ASPECT_RATIO = 16 / 9;

function distanceFromTarget(row: number[], target: number): number {
  return Math.abs(Math.log(sum(row) / target));
}

function filledRows(aspectRatios: number[], target: number): number[][] {
  return aspectRatios.reduce((rows: number[][], aspectRatio: number) => {
    const current = last(rows);
    const fitsCurrent = current && distanceFromTarget([...current, aspectRatio], target) <= distanceFromTarget(current, target);
    return fitsCurrent ? [...rows.slice(0, -1), [...current, aspectRatio]] : [...rows, [aspectRatio]];
  }, []);
}

function withLevelEnding(rows: number[][], target: number): number[][] {
  const ending = rows.slice(-2).flat();
  const worstRow = (candidate: number[][]) => Math.max(...candidate.map(row => distanceFromTarget(row, target)));
  const best = ending
    .map((_, index) => [ending.slice(0, index), ending.slice(index)].filter(row => row.length > 0))
    .reduce((chosen, candidate) => worstRow(candidate) < worstRow(chosen) ? candidate : chosen, rows.slice(-2));
  return [...rows.slice(0, -2), ...best];
}

export function balancedRows(aspectRatios: number[], columns: number): number[][] {
  const target = columns * TYPICAL_PHOTO_ASPECT_RATIO;
  return columns <= 1 ? aspectRatios.map(aspectRatio => [aspectRatio]) : withLevelEnding(filledRows(aspectRatios, target), target);
}

export function balancedItems(aspectRatios: number[], columns: number): BalancedItem[] {
  const narrowest = columns * TYPICAL_PHOTO_ASPECT_RATIO / 2;
  return balancedRows(aspectRatios, columns).flatMap(row => {
    const rowTotal = sum(row);
    const rowWidth = clamp(rowTotal / narrowest, 0, 1);
    return row.map(aspectRatio => ({
      aspectRatio,
      rowShare: aspectRatio / rowTotal,
      rowWidth,
      rowLength: row.length
    }));
  });
}
