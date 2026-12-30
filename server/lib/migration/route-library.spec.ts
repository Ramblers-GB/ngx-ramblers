import expect from "expect";
import { describe, it } from "mocha";
import { routeLibraryFromHtml } from "./route-library";

describe("routeLibraryFromHtml", () => {
  const pageUrl = "https://group.example/walks/routes.html";
  const script = (data: object) => `<script>var mapOptions='{\\"cluster\\":true}';var data='${JSON.stringify(data).replace(/\\/g, "\\\\").replace(/"/g, "\\\"").replace(/'/g, "\\'")}';</script>`;

  it("reads the routes listed on the page with an address for each file", () => {
    const html = script({folder: "images/GPX", items: [
      {filename: "Hill_and_River.gpx", title: "Hill ,  River ,  King's Wood", description: "Start at the \"Red Lion\""},
      {filename: "Mill Lane.gpx", title: "", description: ""},
      {filename: "notes.txt", title: "Notes"}
    ]});
    expect(routeLibraryFromHtml(html, pageUrl)).toEqual({pageUrl, routes: [
      {title: "Hill, River, King's Wood", description: "Start at the \"Red Lion\"", fileName: "Hill_and_River.gpx", url: "https://group.example/images/GPX/Hill_and_River.gpx"},
      {title: "Mill Lane", description: "", fileName: "Mill Lane.gpx", url: "https://group.example/images/GPX/Mill%20Lane.gpx"}
    ]});
  });

  it("reads a list written as ordinary JSON, with its quotes not escaped", () => {
    const html = "<script>var data = '{\"folder\":\"gpx\",\"items\":[{\"title\":\"King\\'s Wood\",\"filename\":\"wood.gpx\"}]}';</script>";
    expect(routeLibraryFromHtml(html, pageUrl)?.routes).toEqual([{title: "King's Wood", description: "", fileName: "wood.gpx", url: "https://group.example/gpx/wood.gpx"}]);
  });

  it("ignores pages without a route library, and data it cannot read", () => {
    expect(routeLibraryFromHtml("<p>Our walks</p>", pageUrl)).toBeNull();
    expect(routeLibraryFromHtml("<script>var data='not json';</script>", pageUrl)).toBeNull();
    expect(routeLibraryFromHtml(script({items: [{filename: "a.gpx"}]}), pageUrl)).toBeNull();
  });
});
