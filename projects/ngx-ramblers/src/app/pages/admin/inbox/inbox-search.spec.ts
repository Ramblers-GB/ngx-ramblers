import { describe, expect, it, vi } from "vitest";
import { InboxConversationsService } from "../../../services/inbox/inbox-conversations.service";
import { InboxComponent } from "./inbox.component";
import { InboxGroupingMode, InboxReadFilter, InboxViewScope } from "../../../models/inbox.model";
import { inboxUserFolderView } from "../../../functions/inbox-thread";
import { StoredValue } from "../../../models/ui-actions.model";

const folder = {id: "folder-1", name: "Sent Items", slug: "sent-items"} as any;
const openThread = {id: "thread-1", slug: "planning-application", userFolderId: "folder-1"};
const match = {id: "thread-2", slug: "late-emails", userFolderId: "folder-1"};

function inbox(search: string, threads: any[]): any {
  const instance = Object.create(InboxComponent.prototype);
  Object.assign(instance, {
    selectedMailboxView: inboxUserFolderView(folder),
    userFolders: [folder],
    conversations: new InboxConversationsService(),
    conversationSearchTerm: search,
    readFilter: InboxReadFilter.ALL,
    layout: {groupingMode: InboxGroupingMode.MESSAGES},
    threads,
    aliases: [],
    selectedThreadId: "thread-1",
    selectedThread: openThread,
    selectedMessages: [{messageId: "<one@example.org>"}],
    route: {snapshot: {queryParams: {[StoredValue.THREAD]: "planning-application"}}},
    logger: {error: vi.fn()},
    inboxService: {getThread: vi.fn().mockResolvedValue({thread: openThread, messages: []})},
    openThread: vi.fn(),
    clearSelectedMessages: vi.fn(),
    selectMailboxView: vi.fn()
  });
  return instance;
}

describe("searching a mail folder", () => {
  it("does not list the open email when it is not a match", async () => {
    const instance = inbox("late", []);
    expect(await instance.threadRequestedInUrl()).toBeNull();
    expect(instance.threads).toEqual([]);
    expect(instance.inboxService.getThread).not.toHaveBeenCalled();
  });

  it("still lists the open email when nothing is being searched for", async () => {
    const instance = inbox("", []);
    expect(await instance.threadRequestedInUrl()).toEqual(openThread);
    expect(instance.threads).toEqual([openThread]);
  });

  it("closes an open email that is not a match, without opening another", async () => {
    const instance = inbox("late", [match]);
    await instance.reloadVisibleConversation(match);
    expect(instance.selectedThread).toBeNull();
    expect(instance.openThread).not.toHaveBeenCalled();
  });

  it("keeps the open email when it is a match", async () => {
    const instance = inbox("planning", [match, openThread]);
    await instance.reloadVisibleConversation(match);
    expect(instance.selectedThread).toEqual(openThread);
  });

  it("says what was searched and offers every folder", () => {
    const instance = inbox(" late ", []);
    expect(instance.noSearchMatchesText).toEqual("No messages match \"late\" in Sent Items.");
    instance.searchAllFolders();
    expect(instance.selectMailboxView).toHaveBeenCalledWith(InboxViewScope.FOLDERS);
  });
});
