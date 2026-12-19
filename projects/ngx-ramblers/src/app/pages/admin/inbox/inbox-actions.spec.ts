import { describe, expect, it, vi } from "vitest";
import { InboxComponent } from "./inbox.component";
import { InboxConversationsService } from "../../../services/inbox/inbox-conversations.service";
import { InboxFolderAction, InboxFolderDeleteContents, InboxGroupingMode, InboxThread, InboxThreadFolder } from "../../../models/inbox.model";

function inbox(groupingMode = InboxGroupingMode.CONVERSATIONS): any {
  const instance = Object.create(InboxComponent.prototype);
  const threads = [{id: "thread-1", conversationKey: "conversation-1"}, {id: "thread-2", conversationKey: "conversation-1"}];
  Object.assign(instance, {
    conversations: new InboxConversationsService(),
    threads,
    layout: {groupingMode, scheduleFitShellToWindow: vi.fn()},
    siblingConversationThreads: vi.fn().mockReturnValue(threads),
    threadIdOf: (thread: InboxThread) => thread.id
  });
  return instance;
}

describe("inbox folder actions", () => {
  it("offers changing who emails belong to on top-level folders only", () => {
    const instance = inbox();
    instance.memberLoginService = {allowMemberAdminEdits: () => true};
    const offered = (parentId: string | null) => instance.folderActionItems({id: "folder-1", parentId})
      .filter((item: any) => !item.hidden).map((item: any) => item.id);
    expect(offered(null)).toContain(InboxFolderAction.CHANGE_ROLE);
    expect(offered("folder-2")).not.toContain(InboxFolderAction.CHANGE_ROLE);
    expect(offered("folder-2")).toContain(InboxFolderAction.DELETE);
  });

  it("does not let a folder be deleted or moved when that would affect things the member cannot see", () => {
    const instance = inbox();
    instance.memberLoginService = {allowMemberAdminEdits: () => false};
    const item = (action: InboxFolderAction, holds = {}) => instance.folderActionItems({id: "folder-1", parentId: null, ...holds})
      .find((candidate: any) => candidate.id === action);
    expect(item(InboxFolderAction.DELETE, {holdsHiddenFolders: true})).toMatchObject({disabled: true, extraLabel: "holds folders you can't see"});
    expect(item(InboxFolderAction.MOVE, {holdsHiddenFolders: true})).toMatchObject({disabled: true, extraLabel: "holds folders you can't see"});
    expect(item(InboxFolderAction.DELETE, {holdsUnreadableMail: true})).toMatchObject({disabled: true, extraLabel: "holds emails you can't read"});
    expect(item(InboxFolderAction.MOVE, {holdsUnreadableMail: true}).disabled).toBe(false);
    expect(item(InboxFolderAction.DELETE).disabled).toBe(false);
  });

  it("offers no changes while viewing as another member, by keyboard, swipe or drag", () => {
    const tried = (readOnly: boolean) => {
      const instance = inbox();
      Object.assign(instance, {
        readOnly, selectedMailboxView: "folder:archive", selectedThreadIds: new Set(["thread-1"]), touchStartX: 300, touchStartY: 0,
        threadListElement: () => null, deleteSelected: vi.fn(), scheduleConversationDelete: vi.fn()
      });
      instance.onThreadListKeydown({key: "Delete", preventDefault: vi.fn(), currentTarget: null});
      instance.finishThreadSwipe({changedTouches: [{clientX: 0, clientY: 0}]}, instance.threads[0]);
      return [instance.deleteSelected, instance.scheduleConversationDelete].map(call => call.mock.calls.length).concat(instance.canDragThreads ? 1 : 0);
    };
    expect(tried(true)).toEqual([0, 0, 0]);
    expect(tried(false)).toEqual([1, 1, 1]);
  });

  it("says in the folder menu who is being viewed, and offers only the way back", () => {
    const instance = inbox();
    instance.viewAsService = {viewedCookie: () => ({firstName: "Alex", lastName: "Reed"}), clear: vi.fn()};
    expect(instance.readOnlyFolderItems().map((item: any) => item.label)).toEqual(["Read-only while viewing as Alex Reed", "Return to my profile"]);
    instance.runFolderAction(InboxFolderAction.RETURN_TO_PROFILE, {id: "folder-1", name: "Archive"});
    expect(instance.viewAsService.clear).toHaveBeenCalledTimes(1);
  });
});

describe("the mailbox and folder list at the top", () => {
  it("warns only when the open mailbox still has to be connected", () => {
    const notConnected = (alias: any, internalInbox: boolean) => {
      const instance = inbox();
      Object.assign(instance, {selectedAlias: () => alias, internalInbox});
      return instance.selectedMailboxNotConnected;
    };
    expect(notConnected({roleType: "chair"}, false)).toBe(true);
    expect(notConnected({roleType: "chair", mailboxConnection: {hasRefreshToken: true}}, false)).toBe(false);
    expect(notConnected({roleType: "chair"}, true)).toBe(false);
    expect(notConnected(null, false)).toBe(false);
  });

  it("names the open folder by its full path, with the levels around it", () => {
    const listed = (selectedUserFolderId: string | null) => {
      const instance = inbox();
      const folder = (id: string, parentId: string | null = null) => ({id, name: id, parentId});
      instance.userFolders = [folder("paths"), folder("archive", "paths"), folder("2026", "archive"), folder("drafts", "paths"), folder("lanes"), folder("old", "lanes")];
      Object.defineProperty(instance, "selectedUserFolderId", {value: selectedUserFolderId});
      return instance.mailboxMenuFolders.map((item: any) => instance.userFolderPathLabel(item));
    };
    expect(listed(null)).toEqual(["lanes", "paths"]);
    expect(listed("archive")).toEqual(["lanes", "paths", "paths / archive", "paths / archive / 2026", "paths / drafts"]);
  });
});

describe("folders inside the open folder", () => {
  const userFolders = [{id: "paths", name: "paths", slug: "paths", parentId: null}, {id: "archive", name: "archive", slug: "archive", parentId: "paths"}];

  function opened(selectedUserFolderId: string, searching = false): any {
    const instance = inbox();
    Object.assign(instance, {userFolders: [], expandedFolderIds: new Set(), inboxService: {listFolders: vi.fn().mockResolvedValue({folders: userFolders})}});
    Object.defineProperty(instance, "selectedUserFolderId", {value: selectedUserFolderId});
    Object.defineProperty(instance, "searching", {value: searching});
    return instance;
  }

  it("lists them even when the folder has messages of its own, but not during a search", async () => {
    const instance = opened("paths");
    await instance.loadUserFolders();
    expect(instance.threads.length).toBeGreaterThan(0);
    expect(instance.showSubfolders).toBe(true);
    const search = opened("paths", true);
    await search.loadUserFolders();
    expect(search.showSubfolders).toBe(false);
    const leaf = opened("archive");
    await leaf.loadUserFolders();
    expect(leaf.showSubfolders).toBe(false);
  });

  it("opens the folder on the left at first, and leaves it closed on a refresh if it was closed by hand", async () => {
    const instance = opened("paths");
    await instance.loadUserFolders();
    expect([...instance.expandedFolderIds]).toEqual(["paths"]);
    instance.toggleUserFolderExpanded("paths");
    await instance.loadUserFolders();
    expect([...instance.expandedFolderIds]).toEqual([]);
  });
});

describe("moving conversations to a folder", () => {
  function menuFor(selectedUserFolderId: string | null, extraFolders: any[] = []): any {
    const instance = inbox();
    const folder = (id: string, parentId: string | null = null) => ({id, name: id, parentId});
    Object.assign(instance, {userFolders: [folder("paths"), folder("archive", "paths"), folder("2025", "archive"), folder("2026", "archive"), folder("drafts", "paths"), ...extraFolders]});
    ["selectedUserFolderId", "canFileSelectedConversations", "canMarkSelectedJunk", "viewingJunk", "viewingDeleted", "viewingUserFolder", "viewingAllFolders", "memberAdmin"]
      .forEach(name => Object.defineProperty(instance, name, {value: name === "selectedUserFolderId" ? selectedUserFolderId : name === "canFileSelectedConversations"}));
    instance.resetMoveMenuFolders();
    return instance;
  }

  const folders = (instance: any) => instance.selectionActionItems.filter((item: any) => item.depth >= 0).map((item: any) => [item.label, item.depth]);

  it("starts with the top folders and opens one level at a time", () => {
    const instance = menuFor(null, [{id: "lanes", name: "lanes", parentId: null}]);
    expect(folders(instance)).toEqual([["lanes", 0], ["paths", 0]]);
    instance.toggleMoveMenuFolder("folder:paths");
    expect(folders(instance)).toEqual([["lanes", 0], ["paths", 0], ["archive", 1], ["drafts", 1]]);
    instance.toggleMoveMenuFolder("folder:paths");
    expect(folders(instance)).toEqual([["lanes", 0], ["paths", 0]]);
  });

  it("offers Move here only on the folder that was clicked, and never on the current one", () => {
    const instance = menuFor("2026");
    const offered = () => instance.selectionActionItems.filter((item: any) => item.action).map((item: any) => item.label);
    expect(offered()).toEqual([]);
    instance.openMoveMenuFolder("folder:drafts");
    expect(offered()).toEqual(["drafts"]);
    instance.openMoveMenuFolder("folder:archive");
    expect(offered()).toEqual(["archive"]);
    expect(folders(instance)).toContainEqual(["2025", 2]);
    instance.openMoveMenuFolder("folder:archive");
    expect(folders(instance)).not.toContainEqual(["2025", 2]);
    instance.openMoveMenuFolder("folder:archive");
    instance.openMoveMenuFolder("folder:2026");
    expect(offered()).toEqual([]);
  });

  it("opens the only top folder, and ticks the current folder", () => {
    expect(folders(menuFor(null))).toEqual([["paths", 0], ["archive", 1], ["drafts", 1]]);
    const items = menuFor("2026").selectionActionItems;
    expect(items.filter((item: any) => item.selected).map((item: any) => item.label)).toEqual(["2026"]);
  });

  it("says exactly where conversations went, and puts each one back where it was on Undo", async () => {
    const instance = menuFor(null);
    const moveThreadsToFolder = vi.fn().mockImplementation(async (ids: string[]) => ({matched: ids.length, modified: ids.length}));
    Object.assign(instance, {
      threads: [{id: "thread-1", userFolderId: "drafts"}, {id: "thread-2"}],
      selectedActionIds: () => ["thread-1", "thread-2"],
      clearThreadSelection: vi.fn(),
      refresh: vi.fn().mockResolvedValue(null),
      inboxService: {moveThreadsToFolder},
      stringUtils: {pluraliseWithCount: (count: number, word: string) => `${count} ${word}s`},
      notify: {success: vi.fn(), error: vi.fn()}
    });
    await instance.moveSelectedToUserFolder("2026");
    expect(instance.lastMove).toMatchObject({title: "2 conversations moved", destination: "paths / archive / 2026", folder: {id: "2026"}});
    moveThreadsToFolder.mockClear();
    await instance.undoLastMove();
    expect(moveThreadsToFolder.mock.calls).toEqual([[["thread-1"], "drafts"], [["thread-2"], null]]);
    expect(instance.lastMove).toBeNull();
    expect(instance.notify.error).not.toHaveBeenCalled();
    await instance.moveSelectedToUserFolder("2026");
    instance.notify.success.mockClear();
    moveThreadsToFolder.mockResolvedValue({matched: 0, modified: 0});
    await instance.undoLastMove();
    expect(instance.notify.success).not.toHaveBeenCalled();
    expect(instance.notify.error).toHaveBeenCalledWith({title: "Undo move", message: "2 conversations could not be put back"});
    instance.selectedActionIds = () => ["thread-1", "thread-not-loaded"];
    await instance.moveSelectedToUserFolder(null);
    expect(instance.lastMove).toMatchObject({destination: "Inbox", folder: null, previous: []});
  });

  it("keeps Delete above the folders", () => {
    const ids = menuFor(null).selectionActionItems.map((item: any) => item.id);
    expect(ids.indexOf("delete")).toBeLessThan(ids.indexOf("folder:paths"));
  });
});

describe("inbox conversation actions", () => {
  it("moves the keyboard selection with the opened message before filing", async () => {
    const instance = inbox(InboxGroupingMode.MESSAGES);
    const threads = instance.threads;
    Object.defineProperty(instance, "filteredThreads", {get: () => threads});
    Object.assign(instance, {
      selectedThreadIds: new Set(["thread-1"]),
      threadListElement: () => null,
      currentConversationIndex: () => 0,
      openThread: vi.fn().mockResolvedValue(null),
      clearThreadSelection: vi.fn(),
      refresh: vi.fn().mockResolvedValue(null),
      userFolders: [{id: "folder-1", name: "Walking break"}],
      inboxService: {moveThreadsToFolder: vi.fn().mockResolvedValue(null)},
      stringUtils: {pluraliseWithCount: () => "1 conversation"},
      notify: {success: vi.fn(), error: vi.fn()}
    });
    instance.onThreadListKeydown(new KeyboardEvent("keydown", {key: "ArrowDown"}));
    expect(instance.openThread).toHaveBeenCalledWith(threads[1]);
    expect([...instance.selectedThreadIds]).toEqual(["thread-2"]);
    await instance.moveSelectedToUserFolder("folder-1");
    expect(instance.inboxService.moveThreadsToFolder).toHaveBeenCalledWith(["thread-2"], "folder-1");
  });

  it("keeps shift-arrow range selection when extending the selection", () => {
    const instance = inbox(InboxGroupingMode.MESSAGES);
    const threads = instance.threads;
    Object.defineProperty(instance, "filteredThreads", {get: () => threads});
    Object.assign(instance, {
      selectedThreadIds: new Set(["thread-1"]),
      keyboardSelectionAnchorIndex: 0,
      threadListElement: () => null,
      currentConversationIndex: () => 0,
      openThread: vi.fn().mockResolvedValue(null)
    });
    instance.onThreadListKeydown(new KeyboardEvent("keydown", {key: "ArrowDown", shiftKey: true}));
    expect([...instance.selectedThreadIds]).toEqual(["thread-1", "thread-2"]);
  });

  it("does not file a cancelled drag even when it is over a folder", () => {
    const instance = inbox(InboxGroupingMode.MESSAGES);
    Object.assign(instance, {
      selectedActionIds: () => ["thread-1"],
      selectedThreadIds: new Set(["thread-1"]),
      ngZone: {runOutsideAngular: (action: () => void) => action(), run: (action: () => void) => action()},
      updateFileDropAtPoint: vi.fn(),
      fileThreadsToFolder: vi.fn(),
      moveDroppedThreadsToDeleted: vi.fn()
    });
    instance.beginRowGesture({pointerId: 1, clientX: 200, clientY: 200}, 0, instance.threads[0], true);
    instance.fileDragActive = true;
    instance.fileDropOverFolder = true;
    instance.fileDropFolderId = "folder-1";
    document.dispatchEvent(Object.assign(new Event("pointercancel"), {pointerId: 1}));
    expect(instance.fileThreadsToFolder).not.toHaveBeenCalled();
    expect(instance.moveDroppedThreadsToDeleted).not.toHaveBeenCalled();
    expect(instance.fileDragActive).toBe(false);
    expect(instance.rangeSelectCleanup).toBeNull();
  });

  it("opens a folder on the first click and its menu on the next", () => {
    const instance = inbox();
    const folder = {id: "folder-1", name: "Archive", parentId: null};
    const menu = {toggleMenu: vi.fn()};
    const event = {stopPropagation: vi.fn()};
    Object.assign(instance, {selectedMailboxView: "all-accessible", selectMailboxView: vi.fn((view: string) => instance.selectedMailboxView = view)});
    instance.onFolderClick(event, folder, menu);
    expect(instance.selectMailboxView).toHaveBeenCalledTimes(1);
    expect(menu.toggleMenu).not.toHaveBeenCalled();
    instance.onFolderClick(event, folder, menu);
    expect(instance.selectMailboxView).toHaveBeenCalledTimes(1);
    expect(menu.toggleMenu).toHaveBeenCalledTimes(1);
  });

  it("says beside the folder why a delete was refused, and keeps the folder", async () => {
    const instance = inbox();
    const folder = {id: "folder-1", name: "Archive", parentId: null};
    const refusal = "This folder holds folders belonging to another committee role, so it cannot be deleted";
    Object.assign(instance, {
      userFolders: [folder],
      folderPendingDeleteId: "folder-1",
      inboxService: {deleteFolder: vi.fn().mockRejectedValue({status: 403, message: "Http failure response", error: {error: refusal}})}
    });
    await instance.confirmDeleteUserFolder(folder, InboxFolderDeleteContents.INBOX);
    expect(instance.folderFailure).toEqual({folderId: "folder-1", title: "Archive was not deleted", message: refusal});
    expect(instance.folderPendingDeleteId).toBeNull();
    expect(instance.userFolders).toEqual([folder]);
    expect(instance.busy).toBe(false);
  });

  it("includes every sibling when acting on a grouped conversation", () => {
    const instance = inbox();
    expect(instance.expandThreadIdsForAction(["thread-1"])).toEqual(["thread-1", "thread-2"]);
  });

  it("keeps actions limited to the chosen thread in message mode", () => {
    const instance = inbox(InboxGroupingMode.MESSAGES);
    expect(instance.expandThreadIdsForAction(["thread-1"])).toEqual(["thread-1"]);
  });

  it("preserves supplied IDs outside the currently loaded list", () => {
    const instance = inbox();
    expect(instance.expandThreadIdsForAction(["thread-1", "unloaded-thread"])).toEqual(["thread-1", "unloaded-thread", "thread-2"]);
  });

  it("ignores modified or already handled mailbox shortcuts", () => {
    const instance = inbox();
    instance.busy = false;
    instance.selectedMailboxView = "inbox";
    const body = document.body;
    expect(instance.canHandleMailboxShortcut({key: "Backspace", ctrlKey: true, metaKey: false, altKey: false, defaultPrevented: false, target: body})).toBe(false);
    expect(instance.canHandleMailboxShortcut({key: "Backspace", ctrlKey: false, metaKey: true, altKey: false, defaultPrevented: false, target: body})).toBe(false);
    expect(instance.canHandleMailboxShortcut({key: "Delete", ctrlKey: false, metaKey: false, altKey: true, defaultPrevented: false, target: body})).toBe(false);
    expect(instance.canHandleMailboxShortcut({key: "Delete", ctrlKey: false, metaKey: false, altKey: false, defaultPrevented: true, target: body})).toBe(false);
    expect(instance.canHandleMailboxShortcut({key: "Delete", ctrlKey: false, metaKey: false, altKey: false, defaultPrevented: false, target: body})).toBe(true);
  });

  it("refreshes after a partial grouped deletion instead of restoring deleted siblings", async () => {
    const instance = inbox();
    const threads = instance.threads;
    Object.defineProperty(instance, "filteredThreads", {get: () => threads});
    Object.assign(instance, {
      dismissPendingDelete: vi.fn(),
      currentConversationIndex: () => 0,
      conversationUnread: () => false,
      threadRowKey: (thread: InboxThread) => thread.id,
      selectedMailboxView: "inbox",
      selectedThreadIds: {delete: vi.fn()},
      clearSelectedMessages: vi.fn(),
      layout: {groupingMode: InboxGroupingMode.CONVERSATIONS, mobileShowDetail: false},
      inboxService: {
        deleteThread: vi.fn((id: string) => id === "thread-2" ? Promise.reject(new Error("mailbox failed")) : Promise.resolve())
      },
      refresh: vi.fn().mockResolvedValue(null),
      restoreRemovedThreads: vi.fn(),
      openThread: vi.fn(),
      notify: {error: vi.fn(), success: vi.fn()},
      logger: {error: vi.fn()},
      selectedThread: threads[0],
      selectedThreadId: "thread-1",
      threadListTotalCount: 1,
      threadListUnreadCount: 0,
      pendingDelete: null
    });
    await instance.scheduleConversationDelete(threads[0]);
    expect(instance.inboxService.deleteThread.mock.calls).toEqual([["thread-1"], ["thread-2"]]);
    expect(instance.restoreRemovedThreads).not.toHaveBeenCalled();
    expect(instance.refresh).toHaveBeenCalledWith(false);
    expect(instance.pendingDelete).toBeNull();
    expect(instance.notify.error).toHaveBeenCalled();
    expect(instance.notify.success).not.toHaveBeenCalled();
  });

  it("does not run a keyboard deletion without a focused conversation", async () => {
    const instance = inbox();
    instance.selectedThread = null;
    instance.inboxService = {deleteThread: vi.fn()};
    await instance.deleteFocusedThread(document.createElement("div"));
    expect(instance.inboxService.deleteThread).not.toHaveBeenCalled();
  });

  it("restores every deleted sibling when undoing a conversation deletion", async () => {
    const instance = inbox();
    const removedThreads = [...instance.threads];
    Object.assign(instance, {
      pendingDelete: {threadIds: ["thread-1", "thread-2"], removedThreads, insertionIndex: 0, selectedThread: removedThreads[0], timer: null},
      inboxService: {restoreThread: vi.fn().mockResolvedValue(null)},
      restoreRemovedThreads: vi.fn(),
      openThread: vi.fn().mockResolvedValue(null),
      notify: {error: vi.fn()},
      logger: {error: vi.fn()}
    });
    await instance.undoPendingDelete();
    expect(instance.inboxService.restoreThread.mock.calls).toEqual([["thread-1"], ["thread-2"]]);
    expect(instance.restoreRemovedThreads).toHaveBeenCalledWith(removedThreads, 0, removedThreads[0]);
    expect(instance.pendingDelete).toBeNull();
    expect(instance.notify.error).not.toHaveBeenCalled();
  });
  it("allows folder arrows to leave Drafts while keeping message shortcuts disabled", () => {
    const instance = inbox();
    instance.busy = false;
    instance.selectedMailboxView = InboxThreadFolder.DRAFTS;
    const event = new KeyboardEvent("keydown", {key: "ArrowDown"});
    expect(instance.canHandleMailboxShortcut(event, true)).toBe(true);
    expect(instance.canHandleMailboxShortcut(event)).toBe(false);
  });

});
