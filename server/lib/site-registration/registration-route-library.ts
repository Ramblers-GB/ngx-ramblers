import { PageContent, PageContentRow, PageContentType, MapRoute } from "../../../projects/ngx-ramblers/src/app/models/content-text.model";
import { AREA_COLOR_PALETTE } from "../../../projects/ngx-ramblers/src/app/models/color-palette.model";
import { MapProvider } from "../../../projects/ngx-ramblers/src/app/models/map.model";
import { AccessLevel } from "../../../projects/ngx-ramblers/src/app/models/member-resource.model";
import { FileNameData } from "../../../projects/ngx-ramblers/src/app/models/aws-object.model";
import { SourceRoute, SourceRouteLibrary } from "../../../projects/ngx-ramblers/src/app/models/migration-scraping.model";
import { RegistrationPage } from "../../../projects/ngx-ramblers/src/app/models/site-registration.model";
import { generateUid, pluraliseWithCount } from "../shared/string-utils";
import { ImportedRouteNumberCounter, osMapsImportedRoute, OsMapsImportedRouteRecord } from "../mongo/models/os-maps-imported-route";
import { ensureCollectionIndexesInDatabase } from "../mongo/utils/collection-indexes";
import { fileImportedRouteId, fileImportedRouteRecord, ROUTE_NUMBER_COUNTER_ID } from "../os-maps/os-maps-imported-route-store";
import { createHash } from "crypto";
import { Db } from "mongodb";
import { fetchPublicSiteDocument } from "./public-site-fetch";
import { registrationSourceUrl } from "./registration-content";
import { withRowsBeforeMigrationNote } from "./registration-page-finish";
import { SourceSiteUnavailableError } from "./source-site-limiter";

type RouteSaver = (route: SourceRoute, gpx: string) => Promise<FileNameData>;

function mapRow(routes: MapRoute[]): PageContentRow {
  return {
    type: PageContentType.MAP, maxColumns: 1, showSwiper: false, columns: [{columns: 12, accessLevel: AccessLevel.PUBLIC}],
    map: {
      routes, markers: [], mapHeight: 500, autoFitBounds: true, provider: MapProvider.OSM,
      showControlsDefault: true, allowControlsToggle: true, showWaypointsDefault: false, allowWaypointsToggle: true
    }
  };
}

export function sourceRouteStoredName(route: SourceRoute): string {
  return `${createHash("sha256").update(route.url).digest("hex").slice(0, 32)}.gpx`;
}

export async function saveImportedRoutes(db: Db, pages: PageContent[]): Promise<number> {
  const gpxFiles = pages.flatMap(page => page.rows || []).filter(row => row.type === PageContentType.MAP).flatMap(row => row.map?.routes || []).map(route => route.gpxFile).filter(gpxFile => gpxFile?.awsFileName);
  if (gpxFiles.length > 0) {
    await ensureCollectionIndexesInDatabase(db, osMapsImportedRoute);
  }
  const routes = db.collection<OsMapsImportedRouteRecord>(osMapsImportedRoute.collection.collectionName);
  return gpxFiles.reduce(async (previous, gpxFile) => {
    const saved = await previous;
    const routeId = fileImportedRouteId(gpxFile);
    const existing = await routes.findOne({routeId});
    const counter = existing?.number ? null : await db.collection<ImportedRouteNumberCounter>("counters").findOneAndUpdate(
      {_id: ROUTE_NUMBER_COUNTER_ID}, {$inc: {seq: 1}}, {upsert: true, returnDocument: "after"});
    await routes.updateOne({routeId}, {$set: fileImportedRouteRecord(routeId, existing?.number || counter.seq, gpxFile, existing)}, {upsert: true});
    return saved + 1;
  }, Promise.resolve(0));
}

async function savedRoute(route: SourceRoute, index: number, saveRoute: RouteSaver, onProgress: (message: string) => void): Promise<MapRoute | null> {
  try {
    const gpx = (await fetchPublicSiteDocument(route.url)).toString("utf8");
    const gpxFile = await saveRoute(route, gpx);
    return {
      id: generateUid(), name: route.title, color: AREA_COLOR_PALETTE[index % AREA_COLOR_PALETTE.length], visible: true, weight: 4, opacity: 0.8,
      gpxFile: {...gpxFile, ...(route.description ? {description: route.description} : {})}
    };
  } catch (error) {
    if (error instanceof SourceSiteUnavailableError) {
      throw error;
    } else {
      onProgress(`Could not copy the route ${route.title}: ${error.message}`);
      return null;
    }
  }
}

export async function withRouteLibraries(pages: PageContent[], sourcePages: RegistrationPage[], libraries: SourceRouteLibrary[], saveRoute: RouteSaver, onProgress: (message: string) => void = () => undefined): Promise<PageContent[]> {
  return libraries.reduce(async (previous, library) => {
    const current = await previous;
    const path = sourcePages.find(page => page.url && !page.proposed && registrationSourceUrl(page.url) === registrationSourceUrl(library.pageUrl))?.path;
    if (!current.some(page => page.path === path)) {
      return current;
    } else {
      onProgress(`Copying ${pluraliseWithCount(library.routes.length, "walking route")} from ${library.pageUrl}`);
      const routes = await library.routes.reduce(async (copied, route, index) => {
        const done = await copied;
        const saved = await savedRoute(route, index, saveRoute, onProgress);
        return saved ? [...done, saved] : done;
      }, Promise.resolve([] as MapRoute[]));
      onProgress(`Copied ${routes.length} of ${pluraliseWithCount(library.routes.length, "walking route")}`);
      return routes.length ? current.map(page => page.path === path ? {...page, rows: withRowsBeforeMigrationNote(page.rows, [mapRow(routes)])} : page) : current;
    }
  }, Promise.resolve(pages));
}
