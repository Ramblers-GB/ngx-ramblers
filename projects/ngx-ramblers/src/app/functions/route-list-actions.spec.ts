import { MapRoute } from "../models/content-text.model";
import { ROUTE_FOLLOW_ACTION, RouteDownload } from "../models/route-follow.model";
import { routeListActions } from "./route-list-actions";

const GPX: RouteDownload = {label: "GPX", url: "api/aws/s3/gpx-routes/hill.gpx", fileName: "hill.gpx"};
const ESRI: RouteDownload = {label: "ESRI", url: "api/aws/s3/gpx-routes/hill.zip", fileName: "hill.zip"};
const route: MapRoute = {id: "hill", name: "Hill walk", gpxFile: {awsFileName: "hill.gpx", originalFileName: "hill.gpx", title: "Hill walk"}};

function actionIds(mapRoute: MapRoute, downloads: RouteDownload[]): string[] {
  return routeListActions(mapRoute, downloads).map(action => action.id);
}

describe("route list actions", () => {

  it("offers following the route first, with the downloads after it", () => {
    expect(actionIds(route, [GPX, ESRI])).toEqual([ROUTE_FOLLOW_ACTION, "GPX", "ESRI"]);
  });

  it("only offers downloads for a network of paths", () => {
    expect(actionIds({...route, featureCount: 2500}, [GPX])).toEqual(["GPX"]);
    expect(actionIds({...route, spatialRouteId: "paths"}, [GPX])).toEqual(["GPX"]);
  });

  it("only offers the download when the route has no GPX file to follow", () => {
    expect(actionIds({...route, gpxFile: null}, [ESRI])).toEqual(["ESRI"]);
  });

  it("offers nothing when the route has no files", () => {
    expect(actionIds({...route, gpxFile: null}, [])).toEqual([]);
  });
});
