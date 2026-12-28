import { FocalPoint } from "./image-cropper.model";

export enum PapercutShape {
  LANE = "lane",
  VALLEY = "valley",
  HILLSIDE = "hillside",
  STREAM = "stream",
  ESTUARY = "estuary",
  BRIDLEWAY = "bridleway"
}

export type PapercutPoint = [x: number, y: number];

export interface PapercutOutline {
  shape: PapercutShape;
  name: string;
  panel: PapercutPoint[];
  path: PapercutPoint[];
}

export interface PapercutPhotoPosition {
  image: string;
  focalPoint: FocalPoint;
}

export interface PapercutBackground {
  shapes: PapercutShape[];
  colourClasses: string[];
  panelWidth: number;
  photoPositions: PapercutPhotoPosition[];
}

export interface PapercutPanel {
  key: string;
  active: boolean;
  colour: string;
  panelOutline: string;
  pathOutline: string;
}

export const PAPERCUT_PANEL_WIDTH = {min: 25, max: 70, initial: 38};
