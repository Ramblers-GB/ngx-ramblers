export interface PhotoPixels {
  data: ArrayLike<number>;
  width: number;
  height: number;
}

export interface PhotoInterest {
  columns: number[];
  rows: number[];
}

export interface PhotoPosition {
  x: number;
  y: number;
}

export interface CommonColour {
  bucket: number;
  count: number;
}
