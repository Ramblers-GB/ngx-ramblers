import { IconDefinition } from "@fortawesome/fontawesome-common-types";
import { AlbumView, GridLayoutMode } from "./content-text.model";

export interface AlbumViewChoice {
  view: AlbumView;
  label: string;
  tooltip: string;
  icon: IconDefinition;
}

export interface AlbumLayoutTile {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface AlbumLayoutChoice {
  mode: GridLayoutMode;
  label: string;
  tooltip: string;
  tiles: AlbumLayoutTile[];
}

export const ALBUM_LAYOUT_CHOICES: AlbumLayoutChoice[] = [
  {
    mode: GridLayoutMode.BALANCED,
    label: "Balanced",
    tooltip: "Whole photos with level edges",
    tiles: [
      {x: 0, y: 0, width: 29, height: 16},
      {x: 32, y: 0, width: 16, height: 16},
      {x: 0, y: 19, width: 16, height: 15},
      {x: 19, y: 19, width: 29, height: 15}
    ]
  },
  {
    mode: GridLayoutMode.MASONRY,
    label: "Masonry",
    tooltip: "Whole photos in columns",
    tiles: [
      {x: 0, y: 0, width: 22.5, height: 13},
      {x: 0, y: 16, width: 22.5, height: 11},
      {x: 25.5, y: 0, width: 22.5, height: 20},
      {x: 25.5, y: 23, width: 22.5, height: 11}
    ]
  },
  {
    mode: GridLayoutMode.JUSTIFIED,
    label: "Justified",
    tooltip: "Rows of equal height, with photos trimmed to fit",
    tiles: [
      {x: 0, y: 0, width: 12, height: 9.3},
      {x: 15, y: 0, width: 19, height: 9.3},
      {x: 37, y: 0, width: 11, height: 9.3},
      {x: 0, y: 12.3, width: 22, height: 9.3},
      {x: 25, y: 12.3, width: 23, height: 9.3},
      {x: 0, y: 24.6, width: 11, height: 9.3},
      {x: 14, y: 24.6, width: 12, height: 9.3},
      {x: 29, y: 24.6, width: 19, height: 9.3}
    ]
  },
  {
    mode: GridLayoutMode.FIXED_ASPECT,
    label: "Uniform",
    tooltip: "Every photo trimmed to the same shape",
    tiles: [
      {x: 0, y: 0, width: 14, height: 15.5},
      {x: 17, y: 0, width: 14, height: 15.5},
      {x: 34, y: 0, width: 14, height: 15.5},
      {x: 0, y: 18.5, width: 14, height: 15.5},
      {x: 17, y: 18.5, width: 14, height: 15.5},
      {x: 34, y: 18.5, width: 14, height: 15.5}
    ]
  }
];

export const ALBUM_GAP_LABELS: Record<number, string> = {
  0: "None",
  0.25: "Small",
  0.5: "Medium",
  0.75: "Normal",
  1: "Large",
  1.25: "Bigger",
  1.5: "Huge",
  1.75: "Massive",
  2: "Extreme"
};
