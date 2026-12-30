import expect from "expect";
import { describe, it } from "mocha";
import { PageContentRow, PageContentType } from "../../../projects/ngx-ramblers/src/app/models/content-text.model";
import { withMembersLogin } from "./registration-members-login";

describe("members login page", () => {
  const row = (contentText: string, type = PageContentType.TEXT): PageContentRow => ({type, maxColumns: 1, showSwiper: false, columns: contentText ? [{columns: 12, contentText}] : []});
  const note = row("", PageContentType.MIGRATION_NOTE);

  it("replaces wording about the old site's login with how members log in here", () => {
    const page = withMembersLogin({path: "members-area", rows: [row("# Members Area"), row("This is a shared login.\n\nForgot your password? Forgot your username?"), note]});
    const text = page.rows[0].columns[0].contentText;
    expect(page.rows.map(item => item.type)).toEqual([PageContentType.TEXT, PageContentType.MIGRATION_NOTE]);
    expect(text).toMatch(/^# Members Area\n\n/);
    expect(text).toContain("[Login](/login)");
    expect(text).toContain("[Forgot Password](/forgot-password)");
    expect(text).toContain("(?contact-us&role=contact-us&redirect=members-area)");
    expect(text).not.toContain("shared login");
  });

  it("keeps the home page, pages with photos and pages mainly about something else", () => {
    const login = "Log in here. Forgot your password?";
    const home = {path: "home", rows: [row(login)]};
    const withPhoto = {path: "members-area", rows: [row(login), {...row("Hills"), columns: [{columns: 12, imageSource: "https://group.example/hills.jpg"}]}]};
    const walks = {path: "about", rows: [row("We walk every Sunday from the village hall. Forgot your password?")]};
    expect([home, withPhoto, walks].map(withMembersLogin)).toEqual([home, withPhoto, walks]);
  });

  it("keeps a members page that has other content", () => {
    const news = {path: "members-area", rows: [row("# Members Area"), row("Minutes of the last meeting are below.")]};
    const longPage = {path: "members-area", rows: [row(`Forgot your password? ${"Member news. ".repeat(60)}`)]};
    const withCards = {path: "members-area", rows: [row("Forgot your password?"), row("", PageContentType.ALBUM_INDEX)]};
    expect([news, longPage, withCards].map(withMembersLogin)).toEqual([news, longPage, withCards]);
  });
});
