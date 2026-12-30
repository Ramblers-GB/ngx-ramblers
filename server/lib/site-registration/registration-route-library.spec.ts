import expect from "expect";
import { afterEach, describe, it } from "mocha";
import sinon from "sinon";
import { PageContent, PageContentType, PaletteColor } from "../../../projects/ngx-ramblers/src/app/models/content-text.model";
import * as publicSiteFetch from "./public-site-fetch";
import { saveImportedRoutes, sourceRouteStoredName, withRouteLibraries } from "./registration-route-library";

describe("withRouteLibraries", () => {
  const pageUrl = "https://group.example/walks/routes.html";
  const pages: PageContent[] = [
    {path: "walks/our-routes", rows: [{type: PageContentType.TEXT, maxColumns: 1, showSwiper: false, columns: [{columns: 12, contentText: "Our routes"}]}]},
    {path: "about", rows: []}
  ];
  const sourcePages = [{path: "walks/our-routes", url: pageUrl, title: "Our routes", selected: true}] as any[];
  const route = (name: string) => ({title: name, description: `About ${name}`, fileName: `${name}.gpx`, url: `https://group.example/images/${name}.gpx`});

  const sandbox = sinon.createSandbox();

  afterEach(() => sandbox.restore());

  it("adds the copied routes to their page as one map, leaving out any that cannot be copied", async () => {
    sandbox.stub(publicSiteFetch, "fetchPublicSiteDocument").callsFake(async url => {
      if (url.includes("missing")) {
        throw new Error("not found");
      } else {
        return Buffer.from("<gpx/>");
      }
    });
    const messages: string[] = [];
    const result = await withRouteLibraries(pages, sourcePages, [{pageUrl, routes: [route("hill"), route("missing"), route("river")]}],
      async source => ({awsFileName: `saved-${source.fileName}`, originalFileName: source.fileName}), message => messages.push(message));
    const map = result[0].rows[1].map;
    expect(map.routes.map(item => [item.name, item.gpxFile.awsFileName, item.gpxFile.description])).toEqual([
      ["hill", "saved-hill.gpx", "About hill"], ["river", "saved-river.gpx", "About river"]]);
    expect(result[1]).toEqual(pages[1]);
    expect(messages).toContain("Could not copy the route missing: not found");
  });

  it("adds each route to Walks admin once, keeping its number and settings when imported again", async () => {
    const stored = new Map<string, any>();
    const numbers = {seq: 0};
    const db = {listCollections: () => ({next: async () => null}), collection: (name: string) => name === "counters"
      ? {findOneAndUpdate: async () => ({seq: ++numbers.seq})}
      : {
        createIndex: async () => "",
        findOne: async ({routeId}) => stored.get(routeId) || null,
        updateOne: async ({routeId}, update) => stored.set(routeId, {...stored.get(routeId), ...update.$set})
      }} as any;
    const gpxFile = (name: string) => ({awsFileName: `${name}.gpx`, title: name});
    const imported = [{path: "walks/our-routes", rows: [{type: PageContentType.MAP, columns: [], map: {routes: ["hill", "river"].map(name => ({id: name, name, gpxFile: gpxFile(name)}))}}]}] as any[];
    expect(await saveImportedRoutes(db, imported)).toBe(2);
    stored.set("gpx-hill", {...stored.get("gpx-hill"), color: "sunset"});
    expect(await saveImportedRoutes(db, imported)).toBe(2);
    expect([...stored.values()].map(item => [item.routeId, item.number, item.url, item.visibility, item.color])).toEqual([
      ["gpx-hill", 1, "hill", "group", "sunset"], ["gpx-river", 2, "river", "group", PaletteColor.COBALT]]);
  });

  it("stores a route under the same name each time", () => {
    expect(sourceRouteStoredName(route("hill"))).toBe(sourceRouteStoredName(route("hill")));
    expect(sourceRouteStoredName(route("hill"))).not.toBe(sourceRouteStoredName(route("river")));
  });

  it("leaves pages alone when the library's page was not chosen for the new site", async () => {
    expect(await withRouteLibraries(pages, [], [{pageUrl, routes: [route("hill")]}], async () => ({}))).toEqual(pages);
  });
});
