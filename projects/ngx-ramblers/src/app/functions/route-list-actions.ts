import { faDownload, faPersonWalking } from "@fortawesome/free-solid-svg-icons";
import { ButtonDropdownItem } from "../models/button-dropdown.model";
import { MapRoute } from "../models/content-text.model";
import { PATH_NETWORK_MIN_FEATURES } from "../models/map.model";
import { ROUTE_FOLLOW_ACTION, RouteDownload } from "../models/route-follow.model";

export function isPathNetwork(route: MapRoute): boolean {
  return !!route.spatialRouteId || (route.featureCount || 0) > PATH_NETWORK_MIN_FEATURES;
}

export function routeListActions(route: MapRoute, downloads: RouteDownload[]): ButtonDropdownItem[] {
  const followable = !!route.gpxFile?.awsFileName && !isPathNetwork(route);
  return [
    ...(followable ? [{id: ROUTE_FOLLOW_ACTION, label: "Follow", icon: faPersonWalking}] : []),
    ...downloads.map(download => ({id: download.label, label: `Download ${download.label}`, icon: faDownload}))
  ];
}
