import { BookletPhoto, BookletSize } from "../../../projects/ngx-ramblers/src/app/models/annual-review.model";

export const BOOKLET_SUMMARY_HEADER = "x-booklet-summary";

export interface BookletRequest {
  size: BookletSize;
  forPrinters: boolean;
}

export interface BookletSummary {
  pages: number;
  lowResolution: BookletPhoto[];
}

export interface RenderedPdf<T> {
  pdf: T;
  summary: BookletSummary | null;
}

export interface BookletPlan {
  zoom: number;
  pages: number;
  target: number;
}

export interface BookletPhotoPages {
  chapterPhotos: number;
  closingPhotos: number;
}

export interface PrintedPhoto {
  path: string;
  place: string;
  caption: string;
  width: number;
  height: number;
}

export interface BookletMeasures {
  zoom: number;
  viewportWidth: number;
}
