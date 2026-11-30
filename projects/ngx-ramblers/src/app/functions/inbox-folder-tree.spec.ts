import { describe, expect, it } from "vitest";
import {
  inboxFolderAncestorIds,
  inboxFolderByPath,
  inboxFolderDescendantIds,
  inboxFolderPath,
  inboxFolderTreeRows
} from "./inbox-folder-tree";
import { InboxFolderTreeNode } from "../models/inbox.model";

const folders: InboxFolderTreeNode[] = [
  {id: "paths", name: "Paths", sortIndex: 1, parentId: null},
  {id: "admin", name: "Admin", sortIndex: 0, parentId: null},
  {id: "canterbury", name: "Canterbury", sortIndex: 0, parentId: "paths"},
  {id: "2019", name: "2019", sortIndex: 0, parentId: "canterbury"},
  {id: "ashford", name: "Ashford", sortIndex: 1, parentId: "paths"}
];

describe("inbox folder tree", () => {
  it("lists top-level folders in order and shows children only under an expanded folder", () => {
    expect(inboxFolderTreeRows(folders, new Set()).map(row => [row.folder.id, row.depth, row.hasChildren])).toEqual([
      ["admin", 0, false],
      ["paths", 0, true]
    ]);
    expect(inboxFolderTreeRows(folders, new Set(["paths", "canterbury"])).map(row => [row.folder.id, row.depth])).toEqual([
      ["admin", 0],
      ["paths", 0],
      ["canterbury", 1],
      ["2019", 2],
      ["ashford", 1]
    ]);
  });

  it("treats a folder whose parent is missing as top level", () => {
    const rows = inboxFolderTreeRows([{id: "orphan", name: "Orphan", sortIndex: 0, parentId: "gone"}], new Set());
    expect(rows.map(row => row.folder.id)).toEqual(["orphan"]);
  });

  it("does not loop or hide folders when parents point at each other", () => {
    const cyclic: InboxFolderTreeNode[] = [
      {id: "a", name: "A", sortIndex: 0, parentId: "b"},
      {id: "b", name: "B", sortIndex: 1, parentId: "a"}
    ];
    expect(inboxFolderTreeRows(cyclic, new Set(["a", "b"])).map(row => row.folder.id)).toEqual(["a", "b"]);
  });

  it("builds a folder's full path and finds a folder from its path", () => {
    const year = folders.find(folder => folder.id === "2019");
    expect(inboxFolderPath(year, folders)).toEqual("Paths/Canterbury/2019");
    expect(inboxFolderByPath("paths/canterbury/2019", folders)?.id).toEqual("2019");
    expect(inboxFolderByPath("Paths/Dover", folders)).toBeNull();
    expect(inboxFolderByPath("Canterbury", folders)).toBeNull();
  });

  it("lists every folder inside a folder, and every folder above one", () => {
    expect(inboxFolderDescendantIds("paths", folders).sort()).toEqual(["2019", "ashford", "canterbury"]);
    expect(inboxFolderAncestorIds("2019", folders)).toEqual(["canterbury", "paths"]);
  });
});
