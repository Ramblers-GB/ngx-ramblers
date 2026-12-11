import expect from "expect";
import { ContentMigrationVisibility } from "../../../projects/ngx-ramblers/src/app/models/system.model";
import { crawlLegacySite, isPageUrl, legacyPathKey, linkForStoredKey, migrationNoteUrls, oldSitePagesNotOnNgx, oldSitePagesToList, readablePath } from "./legacy-site-crawl";
import { replaceUrlsInText } from "./image-migration-engine";
import { contentTextVisibility, extractExternalUrlsFromText, pageVisibility } from "./image-migration-scanner";

describe("legacy site crawl", () => {
  it("gives every form of an old page address the same key", () => {
    expect(legacyPathKey("https://www.group.example.org.uk/Council/")).toEqual("/council/index.htm");
    expect(legacyPathKey("https://www.group.example.org.uk/Council")).toEqual("/council/index.htm");
    expect(legacyPathKey("https://www.group.example.org.uk/Council/Index.htm")).toEqual("/council/index.htm");
  });

  it("tells pages apart from files", () => {
    expect(isPageUrl("https://www.group.example.org.uk/walks/index.htm")).toBe(true);
    expect(isPageUrl("https://www.group.example.org.uk/walks/")).toBe(true);
    expect(isPageUrl("https://www.group.example.org.uk/walks/map.pdf")).toBe(false);
  });

  it("links stored keys through the file server and leaves site paths alone", () => {
    expect(linkForStoredKey("site-content/minutes draft.pdf")).toEqual("/api/aws/s3/site-content/minutes%20draft.pdf");
    expect(linkForStoredKey("/council/agm")).toEqual("/council/agm");
  });

  it("follows linked pages on the old host and collects their files", async () => {
    const site: Record<string, string> = {
      "https://www.group.example.org.uk/": `<a href="walks/index.htm">Walks</a><a href="https://elsewhere.example.com/">x</a>`,
      "https://www.group.example.org.uk/walks/index.htm": `<a href="walk_1.htm">1</a><img src="map.jpg"><a href="route.pdf">route</a>`,
      "https://www.group.example.org.uk/walks/walk_1.htm": `<a href="index.htm">back</a><a href="walk_1.gpx">gpx</a>`
    };
    const {pages, failed} = await crawlLegacySite(["https://www.group.example.org.uk/", "https://www.group.example.org.uk/missing.htm"], "www.group.example.org.uk",
      async url => site[url] ? {html: site[url], finalUrl: url} : {status: "HTTP 404"});
    expect(pages.map(page => page.pathKey).sort()).toEqual(["/index.htm", "/walks/index.htm", "/walks/walk_1.htm"]);
    expect(pages.flatMap(page => page.files).sort()).toEqual([
      "https://www.group.example.org.uk/walks/map.jpg",
      "https://www.group.example.org.uk/walks/route.pdf",
      "https://www.group.example.org.uk/walks/walk_1.gpx"
    ]);
    expect(failed).toEqual({"https://www.group.example.org.uk/missing.htm": "HTTP 404"});
  });
});

describe("scan result classes", () => {
  it("names pages readably", () => {
    expect(readablePath("publications/the-wealdway")).toEqual("Publications › The wealdway");
  });

  it("marks saved copies of page sections and migration working copies as not shown", () => {
    expect(contentTextVisibility({name: "row-4-column-3", category: "#home-content", text: ""}).visibility).toEqual(ContentMigrationVisibility.NOT_SHOWN);
    expect(contentTextVisibility({name: "row-1-nested-row-2-nested-column-1", category: "join-us", text: ""}).visibility).toEqual(ContentMigrationVisibility.NOT_SHOWN);
    expect(contentTextVisibility({name: "migrated-content-feedback-0", category: "migrated-content", text: ""}).visibility).toEqual(ContentMigrationVisibility.NOT_SHOWN);
    expect(contentTextVisibility({name: "bookings-summary-help", category: "admin", text: ""}).visibility).toEqual(ContentMigrationVisibility.HELP_PAGE);
  });

  it("classes pages, help guides and shared sections", () => {
    expect(pageVisibility("council/agm", []).visibility).toEqual(ContentMigrationVisibility.ON_PAGE);
    expect(pageVisibility("how-to/committee/example", []).visibility).toEqual(ContentMigrationVisibility.HELP_PAGE);
    expect(pageVisibility("fragments/footer", ["home", "about-us"]).visibilityNote).toEqual("Shown on Home, About us.");
    expect(pageVisibility("fragments/unused", []).visibility).toEqual(ContentMigrationVisibility.NOT_SHOWN);
  });
});

describe("replaceUrlsInText", () => {
  it("rewrites images to stored keys, links to working addresses, and leaves longer URLs alone", () => {
    const text = [
      "![Map](https://www.group.example.org.uk/map.jpg)",
      "[Minutes](https://www.group.example.org.uk/agm/minutes.pdf)",
      "See https://www.group.example.org.uk/walks/index.htm for walks",
      "[Walk](https://www.group.example.org.uk/walks/index.htm#w1)"
    ].join("\n");
    const result = replaceUrlsInText(text, {
      "https://www.group.example.org.uk/map.jpg": "site-content/map.jpg",
      "https://www.group.example.org.uk/agm/minutes.pdf": "site-content/abc.pdf",
      "https://www.group.example.org.uk/walks/index.htm": "/walks"
    });
    expect(result).toContain("![Map](site-content/map.jpg)");
    expect(result).toContain("[Minutes](/api/aws/s3/site-content/abc.pdf)");
    expect(result).toContain("See /walks for walks");
    expect(result).toContain("[Walk](https://www.group.example.org.uk/walks/index.htm#w1)");
  });
});

describe("automatically migrated from notes", () => {
  const oldPage = "https://www.group.example.org.uk/KentWalks/GW/index.htm";
  const note = `Automatically migrated from ${oldPage} on 2025-12-11 10:54`;
  const markdownNote = `Automatically migrated from [${oldPage}](${oldPage}) on 2025-12-11`;

  it("reads the old page each NGX page came from", () => {
    expect(migrationNoteUrls(JSON.stringify([{columns: [{contentText: note}]}]))).toEqual([oldPage]);
    expect(migrationNoteUrls(markdownNote)).toEqual([oldPage]);
  });

  it("never lists the note's own link as something to migrate", () => {
    const context = {hostPattern: "www.group.example.org.uk", legacyHost: true, pageTargets: new Map<string, string>()};
    expect(extractExternalUrlsFromText(note, context)).toEqual([]);
    expect(extractExternalUrlsFromText(`${markdownNote}\n\n[Map](${oldPage})`, context)).toEqual([oldPage]);
  });

  it("never rewrites the note when the same link is changed elsewhere", () => {
    const result = replaceUrlsInText(`[Map](${oldPage})\n\n${markdownNote}\n\n${note}`, {[oldPage]: "/walks/routes/greensand-way"});
    expect(result).toContain("[Map](/walks/routes/greensand-way)");
    expect(result).toContain(markdownNote);
    expect(result).toContain(note);
  });
});

describe("old site pages to list", () => {
  const site = "https://www.group.example.org.uk";
  const page = (path: string, files: string[]) => ({url: `${site}/${path}`, title: path, pathKey: legacyPathKey(`${site}/${path}`), files});
  const books = page("Books/index.htm", [`${site}/Books/BookWorm.gif`, `${site}/Books/order.pdf`]);
  const walks = page("Walks/index.htm", [`${site}/Walks/map.gif`]);

  it("keeps an old page whose files are all already stored, so the page itself is still saved", () => {
    const stored = new Set([`${site}/Walks/map.gif`]);
    expect(oldSitePagesToList([walks], new Set<string>(), stored)).toEqual([{page: walks, urls: [walks.url]}]);
  });

  it("lists only the files not yet stored for a page already saved", () => {
    const stored = new Set([`${site}/Books/BookWorm.gif`]);
    expect(oldSitePagesToList([books], new Set([books.pathKey]), stored)).toEqual([{page: books, urls: [`${site}/Books/order.pdf`]}]);
  });

  it("leaves out a page already saved once all its files are stored", () => {
    const stored = new Set(books.files);
    expect(oldSitePagesToList([books], new Set([books.pathKey]), stored)).toEqual([]);
  });

  it("leaves out pages already rebuilt on NGX", () => {
    expect(oldSitePagesNotOnNgx([books, walks], new Map([[books.pathKey, "books"]]))).toEqual([walks]);
  });
});
