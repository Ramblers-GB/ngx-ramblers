import expect from "expect";
import { describe, it } from "mocha";
import { folderTreeVisibleToRoles } from "./inbox-folder-store";

const folders = [
  {id: "shared", name: "Projects", sortIndex: 0, parentId: null, roleType: null},
  {id: "mine", name: "Walks", sortIndex: 1, parentId: "shared", roleType: "secretary"},
  {id: "theirs", name: "Accounts", sortIndex: 2, parentId: "shared", roleType: "treasurer"}
];

describe("inbox folder tree delete permission", () => {
  it("refuses a tree holding a folder that belongs to another role", () => {
    expect(folderTreeVisibleToRoles("shared", folders, ["secretary"])).toBe(false);
  });

  it("allows a tree when every folder in it is visible to the requester", () => {
    expect(folderTreeVisibleToRoles("mine", folders, ["secretary"])).toBe(true);
    expect(folderTreeVisibleToRoles("shared", folders, ["secretary", "treasurer"])).toBe(true);
  });

  it("allows the system to delete any tree when no roles are given", () => {
    expect(folderTreeVisibleToRoles("shared", folders, null)).toBe(true);
  });
});
