import expect from "expect";
import { describe, it } from "mocha";
import { InboxThreadFolder, InboxUserFolderQuery } from "../../../projects/ngx-ramblers/src/app/models/inbox.model";
import { threadListLocation } from "./inbox-thread-list-controllers";

describe("threadListLocation", () => {
  it("shows the inbox only, outside your folders, for an ordinary list or search", () => {
    expect(threadListLocation(false, null, false)).toEqual({folder: {$nin: [InboxThreadFolder.JUNK, InboxThreadFolder.DELETED, InboxThreadFolder.SENT, InboxThreadFolder.DRAFTS]}, userFolderId: null});
  });

  it("looks in the inbox, Sent and your folders when searching for a person or address", () => {
    expect(threadListLocation(false, null, true)).toEqual({folder: {$nin: [InboxThreadFolder.JUNK, InboxThreadFolder.DELETED, InboxThreadFolder.DRAFTS]}});
  });

  it("stays inside a folder you are viewing, even for a person search", () => {
    expect(threadListLocation(false, "folder-1", true)).toEqual({folder: {$nin: [InboxThreadFolder.JUNK, InboxThreadFolder.DELETED, InboxThreadFolder.SENT, InboxThreadFolder.DRAFTS]}, userFolderId: "folder-1"});
    expect(threadListLocation(false, InboxUserFolderQuery.ALL, true)).toEqual({folder: {$nin: [InboxThreadFolder.JUNK, InboxThreadFolder.DELETED, InboxThreadFolder.SENT, InboxThreadFolder.DRAFTS]}, userFolderId: {$ne: null}});
  });

  it("keeps Deleted to itself", () => {
    expect(threadListLocation(true, null, true)).toEqual({folder: InboxThreadFolder.DELETED});
  });
});
