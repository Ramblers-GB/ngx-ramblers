import expect from "expect";
import { describe, it } from "mocha";
import { PageContentRow, PageContentType } from "../../../projects/ngx-ramblers/src/app/models/content-text.model";
import { withContactCards } from "./registration-contact-cards";
import { removeFormWordingFromCommittee, webpageEditorRoleType } from "./registration-committee";
import { spacedRows, withFramedPhotos } from "./registration-photo-framing";

describe("photos and contacts on imported pages", () => {
  const row = (column: object, type = PageContentType.TEXT): PageContentRow => ({type, maxColumns: 1, showSwiper: false, columns: [{columns: 12, ...column}]});
  const photo = (name: string) => row({imageSource: `https://group.example/${name}.jpg`, imageHeight: 400});
  const shapes: Record<string, number> = {portrait: 0.75, landscape: 1.5, banner: 3};
  const shapeOf = async (source: string) => shapes[source.split("/").pop().replace(".jpg", "")] || null;
  const framed = async (rows: PageContentRow[]) => (await withFramedPhotos([{path: "volunteering", rows}], shapeOf))[0].rows;

  it("puts a photo that a banner would crop beside the text at half width, no taller than 400", async () => {
    const portrait = await framed([row({contentText: "# Paths"}), photo("portrait"), row({contentText: "We look after paths."})]);
    expect(portrait).toHaveLength(2);
    expect(portrait[1].columns.map(column => [column.columns, column.contentText, column.imageHeight])).toEqual([[6, "We look after paths.", undefined], [6, undefined, 400]]);
    const landscape = await framed([photo("landscape"), row({contentText: "Words"})]);
    expect(landscape[0].columns.map(column => [column.columns, column.imageHeight])).toEqual([[6, undefined], [6, 356]]);
  });

  it("leaves banners, unreadable photos and photos with no text beneath them where they are", async () => {
    const rows = [photo("banner"), row({contentText: "Words"}), photo("unknown"), row({contentText: "Words"}), photo("landscape")];
    expect(await framed(rows)).toEqual(rows);
  });

  it("puts a title from a column in its own full-width row and leaves space after rows of photos or videos", () => {
    const text = "Early in the year.";
    const besidePhoto = {type: PageContentType.TEXT, maxColumns: 2, showSwiper: false, columns: [{columns: 6, contentText: `## Training films\n\n${text}`}, {columns: 6, imageSource: "https://group.example/portrait.jpg"}]};
    const rows = spacedRows([row({contentText: "# Guidelines"}), besidePhoto, row({contentText: "More"}), row({contentText: "Last"})]);
    expect(rows.map(item => [item.columns.map(column => column.contentText), item.marginTop])).toEqual([
      [["# Guidelines"], undefined], [["## Training films"], undefined], [[text, undefined], undefined], [["More"], 3], [["Last"], undefined]]);
    const cards = {type: PageContentType.TEXT, maxColumns: 2, showSwiper: false, columns: [{columns: 6, contentText: "## One\n\nText"}, {columns: 6, contentText: "## Two\n\nText"}]};
    expect(spacedRows([cards])).toEqual([cards]);
    expect(spacedRows(rows)).toEqual(rows);
    const note = {type: PageContentType.MIGRATION_NOTE, maxColumns: 1, showSwiper: false, columns: []} as PageContentRow;
    expect(spacedRows([photo("landscape"), note]).map(item => [item.marginTop, item.marginBottom])).toEqual([[undefined, 3], [undefined, undefined]]);
  });

  it("shows the upper part of a portrait photo on a card, where people's faces are", async () => {
    const cards = await framed([row({imageSource: "https://group.example/portrait.jpg"}, PageContentType.ACTION_BUTTONS)]);
    expect(cards[0].columns[0].imageFocalPoint).toEqual({x: 50, y: 20, zoom: 1});
  });

  it("turns the old site's contact form pages into cards that open our contact form", () => {
    const page = {path: "contact-us", rows: [row({contentText: "# Contact Us"}), row({contentText: "| Name | Details |\n| --- | --- |\n| [Chairman](/contact/chairman) | Chairman |\n| Webmaster | Webmaster |"})]};
    const forms = ["Chairman", "Webmaster"].map(name => ({path: `contact-us/${name.toLowerCase()}`, rows: [row({contentText: `# ${name}\n\n## Contact Form`})]}));
    const result = withContactCards(page, forms);
    expect(result.rows).toHaveLength(2);
    expect(result.rows[1].columns.map(column => column.contentText)).toEqual([
      "## Chairman\n\n[Contact us](?contact-us&role=contact-us&subject=Chairman&redirect=contact-us)",
      "## Webpage Editor\n\n[Contact us](?contact-us&role=contact-us&subject=Webpage%20Editor&redirect=contact-us)"]);
    expect(withContactCards(page, [])).toEqual(page);
  });

  it("clears a form heading that an earlier import saved as a committee member", async () => {
    const updates: any[] = [];
    const deletions: any[] = [];
    const role = (type: string, fullName: string) => ({type, description: type, fullName, vacant: false, memberId: "1", email: ""});
    const db = {collection: (name: string) => ({
      findOne: async () => ({value: {roles: [role("webmaster", "Contact Form"), role("chairman", "Sam Jordan"), role("contact-us", "Contact Us")], contactUs: {}}}),
      updateOne: async (query: object, update: any) => updates.push(update.$set),
      deleteMany: async (query: any) => deletions.push([name, query.createdBy])
    })} as any;
    await removeFormWordingFromCommittee(db);
    expect(updates[0]["value.roles"].map((item: any) => item.fullName)).toEqual(["(Vacant)", "Sam Jordan", "Contact Us"]);
    expect(updates[0]["value.roles"].map((item: any) => item.type)).toEqual(["webpage-editor", "chairman", "contact-us"]);
    expect(deletions).toEqual([["members", "site-registration"]]);
  });

  describe("webpage editor role", () => {
    const role = (type: string, description: string, fullName = "(Vacant)") => ({type, description, fullName, vacant: fullName === "(Vacant)", memberId: null as string, email: ""});
    const databaseWith = (roles: object[], updates: any[] = []) => ({collection: () => ({
      findOne: async () => ({value: {roles, contactUs: {}}}), updateOne: async (query: object, update: any) => updates.push(update), deleteMany: async () => null
    })}) as any;

    it("leaves a vacant Webmaster alone when the committee already has a Webpage Editor", async () => {
      const updates: any[] = [];
      await removeFormWordingFromCommittee(databaseWith([role("webmaster", "Webmaster"), role("webpage-editor", "Webpage Editor", "Sam Jordan")], updates));
      expect(updates).toEqual([]);
    });

    it("finds the role that contact links should open", async () => {
      expect(await webpageEditorRoleType(databaseWith([role("webmaster", "Webmaster", "Sam Jordan")]))).toBe("webmaster");
      expect(await webpageEditorRoleType(databaseWith([role("webmaster", "Webmaster")]))).toBe("webpage-editor");
      expect(await webpageEditorRoleType(databaseWith([role("webmaster", "Webmaster", "Pat Taylor"), role("webpage-editor", "Webpage Editor", "Sam Jordan")]))).toBe("webpage-editor");
    });
  });
});
