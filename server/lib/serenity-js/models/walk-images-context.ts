import { UploadedWalkRow } from "../../models/walk-upload-metadata";

export interface WalkImagesContext {
  walksListUrl: string;
  uploadedRows: UploadedWalkRow[];
  listedBefore: string[];
}
