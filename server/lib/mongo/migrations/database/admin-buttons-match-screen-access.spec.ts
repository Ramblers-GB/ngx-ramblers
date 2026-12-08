import expect from "expect";
import { describe, it } from "mocha";
import { rowsWithScreenAccess } from "./20261208120000-admin-buttons-match-screen-access";

describe("admin buttons match screen access migration", () => {
  it("limits buttons to the people who can open the screen", () => {
    const result = rowsWithScreenAccess([{columns: [
      {title: "Member Admin", href: "admin/members/member-admin", accessLevel: "committee"},
      {title: "Member Bulk Load", href: "admin/members/member-bulk-load", accessLevel: "committee"},
      {title: "Site registrations", href: "admin/platform-admin/registrations", accessLevel: "committee"},
      {title: "Member Login Audit", href: "admin/members/member-login-audit", accessLevel: "committee"}
    ]}]);
    expect(result.rows[0].columns.map(column => column.accessLevel)).toEqual(["memberAdmin", "memberAdmin", "environmentAdmin", "committee"]);
    expect(result.changedTitles).toEqual(["Member Admin", "Member Bulk Load", "Site registrations"]);
  });

  it("leaves hidden and already limited buttons alone", () => {
    const result = rowsWithScreenAccess([{columns: [
      {title: "Member Admin", href: "admin/members/member-admin", accessLevel: "hidden"},
      {title: "Committee Settings", href: "admin/settings/committee-settings", accessLevel: "memberAdmin"},
      {title: "Member Bulk Load", href: "admin/members/member-bulk-load", accessLevel: "environmentAdmin"}
    ]}]);
    expect(result.changedTitles).toEqual([]);
    expect(result.rows[0].columns.map(column => column.accessLevel)).toEqual(["hidden", "memberAdmin", "environmentAdmin"]);
  });
});
