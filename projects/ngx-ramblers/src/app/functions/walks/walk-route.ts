import { FileNameData } from "../../models/aws-object.model";
import { ExtendedFields } from "../../models/group-event.model";

export function sameRouteFile(first: FileNameData | null | undefined, second: FileNameData | null | undefined): boolean {
  return (first?.awsFileName || null) === (second?.awsFileName || null);
}

export function withRouteFile(fields: ExtendedFields, gpxFile: FileNameData): ExtendedFields {
  return {
    ...fields,
    gpxFile,
    routeWaypoints: sameRouteFile(fields?.gpxFile, gpxFile) ? fields?.routeWaypoints : []
  };
}
