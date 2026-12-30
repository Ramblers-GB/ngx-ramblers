import expect from "expect";
import { describe, it } from "mocha";
import { PageContentRow, PageContentType } from "../../../projects/ngx-ramblers/src/app/models/content-text.model";
import { RegistrationPage } from "../../../projects/ngx-ramblers/src/app/models/site-registration.model";
import { contentHtmlFromPage } from "../migration/content-root";
import { withoutLayoutImages } from "../migration/image-filter";
import { openingParagraphs, walksListingLinks, withWalksIntroduction } from "./registration-walks-introduction";
import { registrationCommitteeCandidatesFromMarkdown } from "./registration-committee";
import { pageHoldsContent, pagesWorthKeeping, repeatsParentPage, withHeadingsOnly, withMaximumImageHeights, withMenuNamesOnCards, withoutChildLinkLines, withPlainHeadings, withRowsBeforeMigrationNote, withTableRowsTogether } from "./registration-page-finish";

describe("finishing imported pages", () => {
  const row = (column: object, type = PageContentType.TEXT): PageContentRow => ({type, maxColumns: 1, showSwiper: false, columns: [{columns: 12, ...column}]});

  it("saves photos no taller than 400, including those in nested rows, and leaves other rows alone", () => {
    const button = row({imageSource: "c.jpg"}, PageContentType.ACTION_BUTTONS);
    const rows = withMaximumImageHeights([row({imageSource: "a.jpg", imageHeight: 450}), row({rows: [row({imageSource: "b.jpg"}), row({imageSource: "d.jpg", imageHeight: 250})]}), row({contentText: "Words"}), button]);
    expect(rows[0].columns[0].imageHeight).toBe(400);
    expect(rows[1].columns[0].rows.map(item => item.columns[0].imageHeight)).toEqual([400, 250]);
    expect(rows[2]).toEqual(row({contentText: "Words"}));
    expect(rows[3]).toEqual(button);
  });

  it("adds rows above the migration note", () => {
    const note = row({}, PageContentType.MIGRATION_NOTE);
    expect(withRowsBeforeMigrationNote([row({contentText: "Words"}), note], [row({contentText: "Added"})]).map(item => item.type)).toEqual([PageContentType.TEXT, PageContentType.TEXT, PageContentType.MIGRATION_NOTE]);
  });

  it("removes bold from a heading that is all bold, but not from text", () => {
    expect(withPlainHeadings("# **Dogs on walks**\n\n**Important**")).toBe("# Dogs on walks\n\n**Important**");
  });

  it("takes only headings from a content template, never its example sentences", () => {
    expect(withHeadingsOnly([row({contentText: "# 2026\n\nPhotos from our walks in 2026."})])[0].columns[0].contentText).toBe("# 2026");
  });

  it("recognises a page that is only a heading", () => {
    expect(pageHoldsContent({path: "contact-us/webmaster", rows: [row({contentText: "# Webmaster\n\n## Contact Form"}), row({}, PageContentType.MIGRATION_NOTE)]})).toBe(false);
    expect(pageHoldsContent({path: "news/magazine", rows: [row({contentText: "# Magazine\n\n## [Read the magazine](https://magazine.example)"})]})).toBe(true);
    expect(pageHoldsContent({path: "about", rows: [row({contentText: "# About\n\nWe walk."})]})).toBe(true);
  });

  it("leaves the old site's contact form out of the text, but not a page wrapped in a form", () => {
    const content = (html: string) => contentHtmlFromPage(`<main>${html}</main>`, "https://group.example/contact.html", "main");
    expect(content("<h1>Webmaster</h1><form><label>Name *</label><input type='text'><textarea></textarea></form>")).toBe("<h1>Webmaster</h1>");
    expect(content("<p>Members only</p><form>Username * <input><input type='password'></form>")).toBe("<p>Members only</p>");
    expect(content(`<form><p>${"We walk over the hills. ".repeat(50)}</p><select><option>One</option></select></form>`)).toContain("We walk over the hills.");
    expect(content("<form id='aspnetForm'><input type='hidden' name='__VIEWSTATE' value='x'><p>We walk on Sundays.</p><select><option>One</option></select></form>")).toContain("We walk on Sundays.");
  });

  it("leaves out small icons embedded in the old page, but keeps photos", () => {
    const html = withoutLayoutImages("<img src='data:image/png;base64,iVBORw0KGgo='><img src='/images/hills.jpg'>", "https://group.example/holidays.html");
    expect(html).not.toContain("data:image");
    expect(html).toContain("https://group.example/images/hills.jpg");
  });

  it("puts the rows of a table back together", () => {
    expect(withTableRowsTogether("| Name | Role |\n\n| --- | --- |\n\n| Sam | Secretary |\n\nWords")).toBe("| Name | Role |\n| --- | --- |\n| Sam | Secretary |\n\nWords");
  });

  it("removes a list of links that the cards beneath it repeat, and keeps every other link", () => {
    const index = {...row({}, PageContentType.ALBUM_INDEX), albumIndex: {contentPaths: [{contentPath: "about"}]}} as any;
    const page = {path: "about", rows: [row({contentText: "Our group.\n\n## [History](/about/history)\n\n[His](/about/history)[tory](/about/history)\n\n[Join](https://join.example)\n\nSee [History](/about/history) too."}), index]};
    expect(withoutChildLinkLines(page, new Set(["about", "about/history"])).rows[0].columns[0].contentText).toBe("Our group.\n\n[Join](https://join.example)\n\nSee [History](/about/history) too.");
  });

  it("recognises a page that only repeats the page above it, such as a login message", () => {
    const pages = [{path: "members", rows: [row({contentText: "# Members\n\nPlease log in."})]}, {path: "members/history", rows: [row({contentText: "# History\n\nPlease log in."})]}];
    expect(repeatsParentPage(pages[1], pages)).toBe(true);
    expect(repeatsParentPage(pages[0], pages)).toBe(false);
  });

  it("keeps a repeated page when a page beneath it is kept, and leaves out a whole branch that only repeats", () => {
    const page = (path: string, words: string) => ({path, rows: [row({contentText: `# ${path}\n\n${words}`})]});
    const history = [page("about", "Our story."), page("about/history", "Our story."), page("about/history/founders", "Sam began it.")];
    expect(pagesWorthKeeping(history).map(item => item.path)).toEqual(["about", "about/history", "about/history/founders"]);
    const members = [page("members", "Please log in."), page("members/news", "Please log in."), page("members/news/old", "Please log in.")];
    expect(pagesWorthKeeping(members).map(item => item.path)).toEqual(["members"]);
  });

  it("keeps a page with only a heading once its walking routes have been added", () => {
    const heading = row({contentText: "# Our routes"});
    expect(pagesWorthKeeping([{path: "walks/routes", rows: [heading]}])).toEqual([]);
    expect(pagesWorthKeeping([{path: "walks/routes", rows: [heading, row({}, PageContentType.MAP)]}])).toHaveLength(1);
  });

  it("replaces the previous site's introduction even when the new site shares no wording with it or has none", () => {
    const walks = {path: "walks", rows: [row({contentText: "# Walks"}), row({contentText: "Added by hand."}), row({}, PageContentType.EVENTS)]};
    const first = withWalksIntroduction(walks, [row({contentText: "Words from the wrong site."})]);
    const texts = (introduction: PageContentRow[]) => withWalksIntroduction(first, introduction).rows.map(item => item.columns[0].contentText);
    expect(texts([row({contentText: "Words from the right site."})])).toEqual(["# Walks", "Words from the right site.", "Added by hand.", undefined]);
    expect(texts([])).toEqual(["# Walks", "Added by hand.", undefined]);
  });

  it("replaces the introduction on the Walks page when the site is imported again", () => {
    const walks = {path: "walks", rows: [row({contentText: "# Walks"}), row({}, PageContentType.EVENTS)]};
    const once = withWalksIntroduction(walks, [row({contentText: "Join us.\n\nAll welcome."})]);
    const twice = withWalksIntroduction(once, [row({contentText: "Join us.\n\nDogs welcome."})]);
    expect(once.rows.map(item => item.type)).toEqual([PageContentType.TEXT, PageContentType.TEXT, PageContentType.EVENTS]);
    expect(twice.rows.map(item => item.columns[0].contentText)).toEqual(["# Walks", "Join us.\n\nDogs welcome.", undefined]);
  });

  it("leaves out introduction paragraphs that another page already covers, including from an earlier import", () => {
    const repeated = "On the day, allow plenty of time to find the starting place and park the car.";
    const welcome = "Try a couple of walks with us before you decide to join.";
    const walks = {path: "walks", rows: [row({contentText: "# Walks"}), row({contentText: `${repeated}\n\n${welcome}`}), row({}, PageContentType.EVENTS)]};
    const preparing = {path: "walks/preparing", rows: [row({contentText: `# Preparing\n\n${repeated.replace("starting place", "starting point")}`})]};
    const introduction = [row({contentText: `${repeated}\n\n${welcome}`})];
    expect(withWalksIntroduction(walks, introduction, [preparing]).rows.map(item => item.columns[0].contentText)).toEqual(["# Walks", welcome, undefined]);
    expect(withWalksIntroduction(walks, [row({contentText: repeated})], [preparing]).rows.map(item => item.type)).toEqual([PageContentType.TEXT, PageContentType.EVENTS]);
  });

  it("names the cards on a section page as the old site's menu does, however long the page's own heading is", () => {
    const index = {type: PageContentType.ALBUM_INDEX, maxColumns: 2, showSwiper: false, columns: [], albumIndex: {contentPaths: [], columnOverrides: [{href: "about-us/story", contentText: "Kept"}]}} as PageContentRow;
    const menu = [{path: "about-us/story", title: "Sam's story"}, {path: "about-us/story/more", title: "More"}, {path: "walks/dogs", title: "Dogs"}] as RegistrationPage[];
    const named = withMenuNamesOnCards({path: "about-us", rows: [index]}, menu);
    expect(named.rows[0].albumIndex.columnOverrides).toEqual([{href: "about-us/story", contentText: "Kept", title: "Sam's story"}]);
    expect(withMenuNamesOnCards(named, menu)).toEqual(named);
    const photosOnly = [{path: "about-us/story", rows: [row({contentText: "# Work in April"}), row({}, PageContentType.ALBUM)]}];
    expect(withMenuNamesOnCards({path: "about-us", rows: [index]}, menu, photosOnly).rows[0].albumIndex.columnOverrides[0].contentText).toBe("Work in April");
  });

  it("finds the old site's walks programme from its walks page", () => {
    expect(walksListingLinks("[Next walks](https://group.example/walks/walks-programme.html) [Our walking routes](https://group.example/walks/our-walks.html)", "https://group.example")).toEqual(["https://group.example/walks/walks-programme.html"]);
  });

  it("takes the opening paragraphs of the old walks page and stops at its list of links", () => {
    const first = "Details of our walks, and maps showing the starting point, are found here.";
    expect(openingParagraphs(`${first}\n\nShort.\n\n## [Dogs](/dogs)\n\nBringing your dog on one of our walks is welcome if it is kept on a lead.`)).toEqual([first]);
  });

  it("does not mistake a form heading for a person", () => {
    expect(registrationCommitteeCandidatesFromMarkdown("* Webmaster\n\n## Contact Form\n\nSend an Email")).toEqual([]);
  });
});
