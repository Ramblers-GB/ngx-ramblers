import { ExtendedFields } from "../../models/group-event.model";
import { FileNameData } from "../../models/aws-object.model";
import { RouteFollowWaypoint } from "../../models/route-follow.model";
import { sameRouteFile, withRouteFile } from "./walk-route";

describe("walk route file", () => {
  const first = {awsFileName: "first.gpx"} as FileNameData;
  const second = {awsFileName: "second.gpx"} as FileNameData;
  const waypoints = [{id: "turn-one"}] as RouteFollowWaypoint[];
  const fields = {gpxFile: first, routeWaypoints: waypoints, routeColor: "red"} as ExtendedFields;

  it("drops the previous route's waypoints when a different file is chosen, and keeps the line style", () => {
    expect(withRouteFile(fields, second)).toEqual({gpxFile: second, routeWaypoints: [], routeColor: "red"});
  });

  it("keeps the waypoints when the same file is chosen again", () => {
    expect(withRouteFile(fields, {...first}).routeWaypoints).toBe(waypoints);
  });

  it("copes with a walk that has no fields yet", () => {
    expect(withRouteFile(null, first)).toEqual({gpxFile: first, routeWaypoints: []});
  });

  it("treats a missing file and no file as the same", () => {
    expect(sameRouteFile(null, undefined)).toBe(true);
    expect(sameRouteFile(first, null)).toBe(false);
  });
});
