import { isArray, isString } from "es-toolkit/compat";
import { SourceRoute, SourceRouteLibrary } from "../../../projects/ngx-ramblers/src/app/models/migration-scraping.model";
import { hasFileExtension } from "../shared/string-utils";
import debug from "debug";
import { envConfig } from "../env-config/env-config";

const debugLog = debug(envConfig.logNamespace("route-library"));
debugLog.enabled = true;

const SCRIPT_DATA = /\bvar\s+data\s*=\s*'((?:[^'\\]|\\[\s\S])*)'/g;

function scriptData(literal: string): any {
  try {
    const quotesEscaped = literal.replace(/\\'/g, "'").replace(/\\[\s\S]|"/g, found => found === "\"" ? "\\\"" : found);
    return JSON.parse(JSON.parse(`"${quotesEscaped}"`));
  } catch (error) {
    debugLog("could not read the script data on the page:", error.message);
    return null;
  }
}

function tidied(value: unknown): string {
  return (isString(value) ? value : "").replace(/\s+,/g, ",").replace(/\s+/g, " ").trim();
}

function sourceRoutes(data: any, pageUrl: string): SourceRoute[] {
  const folder = isString(data?.folder) ? data.folder.replace(/^\/+|\/+$/g, "") : null;
  const items: any[] = folder && isArray(data.items) ? data.items : [];
  return items.filter(item => isString(item?.filename) && hasFileExtension(item.filename, ".gpx")).map(item => ({
    title: tidied(item.title) || item.filename.replace(/\.gpx$/i, "").replace(/_/g, " "),
    description: tidied(item.description),
    fileName: item.filename,
    url: new URL(`/${[...folder.split("/"), item.filename].map(encodeURIComponent).join("/")}`, pageUrl).href
  }));
}

export function routeLibraryFromHtml(html: string, pageUrl: string): SourceRouteLibrary | null {
  const routes = [...html.matchAll(SCRIPT_DATA)].flatMap(match => sourceRoutes(scriptData(match[1]), pageUrl));
  return routes.length ? {pageUrl, routes} : null;
}
