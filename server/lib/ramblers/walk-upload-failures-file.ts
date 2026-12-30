import fs from "fs";
import path from "path";
import { WalkUploadFailure } from "../../../projects/ngx-ramblers/src/app/models/ramblers-walks-manager.model";

const FILE_NAME = "walk-upload-failures.json";

export function saveWalkUploadFailures(jobPath: string, failures: WalkUploadFailure[]): void {
  fs.writeFileSync(path.join(jobPath, FILE_NAME), JSON.stringify(failures));
}

export function walkUploadFailuresFromJobPath(jobPath: string): WalkUploadFailure[] | null {
  const filePath = jobPath ? path.join(jobPath, FILE_NAME) : null;
  return filePath && fs.existsSync(filePath) ? JSON.parse(fs.readFileSync(filePath, "utf8")) as WalkUploadFailure[] : null;
}
