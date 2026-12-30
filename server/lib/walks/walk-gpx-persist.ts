import { RouteAudit, RouteContributor } from "../../../projects/ngx-ramblers/src/app/models/audit.model";
import { dateTimeNowAsValue } from "../shared/dates";
import { RootFolder } from "../../../projects/ngx-ramblers/src/app/models/system.model";
import { ServerFileNameData } from "../../../projects/ngx-ramblers/src/app/models/aws-object.model";
import { generateAwsFileName, createFileNameData, isAwsUploadErrorResponse } from "../aws/aws-utils";
import { putBufferDirect, S3ClientAndBucket } from "../aws/aws-controllers";
import { hasFileExtension } from "../shared/string-utils";
import { parseExportedGpx } from "../os-maps/exported-gpx-parser";
import { envConfig } from "../env-config/env-config";
import debug from "debug";
import { gpxWithHeights } from "../map-routes/gpx-height-enrichment";

const debugLog: debug.Debugger = debug(envConfig.logNamespace("walk-gpx-persist"));
debugLog.enabled = true;

export async function persistGpxContent(
  originalFileName: string,
  content: string,
  title?: string,
  walker?: RouteContributor,
  target?: S3ClientAndBucket,
  storedName?: string
): Promise<ServerFileNameData> {
  const enrichedContent = await gpxWithHeights(content);
  const safeName = hasFileExtension(originalFileName, ".gpx") ? originalFileName : `${originalFileName}.gpx`;
  const awsFileName = storedName || generateAwsFileName(safeName);
  const resolvedTitle = title || safeName.replace(/\.gpx$/i, "");
  const fileNameData = createFileNameData(RootFolder.gpxRoutes, safeName, awsFileName, resolvedTitle);
  Object.assign(fileNameData, gpxAudit(walker));
  try {
    const summary = parseExportedGpx(enrichedContent, safeName);
    fileNameData.startLat = summary.startLat;
    fileNameData.startLng = summary.startLng;
    fileNameData.previewPoints = summary.previewPoints;
    fileNameData.distanceMetres = summary.totalDistanceMetres;
    if (summary.walkedAt) {
      fileNameData.walkedAt = summary.walkedAt;
    }
  } catch (error) {
    debugLog("Could not parse GPX start point:", error);
    fileNameData.startLat = 0;
    fileNameData.startLng = 0;
  }
  if (walker?.memberId) {
    fileNameData.walkedByMemberId = walker.memberId;
  }
  if (walker?.name) {
    fileNameData.walkedByName = walker.name;
  }
  debugLog("Uploading GPX file:", safeName, "as", awsFileName, "with start point:", fileNameData.startLat, fileNameData.startLng);
  const response = await putBufferDirect(RootFolder.gpxRoutes, awsFileName, Buffer.from(enrichedContent, "utf8"), "application/gpx+xml", target);
  if (isAwsUploadErrorResponse(response)) {
    throw new Error(response.error || "Upload failed");
  } else {
    return fileNameData;
  }
}

export function gpxAudit(contributor: RouteContributor | null = null): RouteAudit {
  const timestamp = dateTimeNowAsValue();
  return {createdDate: timestamp, createdBy: contributor?.memberId || null, createdByName: contributor?.name || null,
    updatedDate: timestamp, updatedBy: contributor?.memberId || null, updatedByName: contributor?.name || null};
}
