import expect from "expect";
import { describe, it } from "mocha";
import { defaultFolderAction, destinationPath, folderAfterMessage, folderPlan, foldersWithActions, importTotals, rehearsalFinishStatus, rehearsalPlanWithoutScan, sentByImportedMailbox, threadSummaryFromMessages, withOfferedFolderAction } from "./inbox-import-plan";
import { INBOX_IMPORT_MAX_MESSAGE_BYTES, InboxImportFolderAction, InboxImportStatus, InboxImportFolderPlan, InboxImportPageQuery, InboxImportOutcome, InboxImportSourceFolder, InboxImportSpecialUse } from "../../../projects/ngx-ramblers/src/app/models/inbox-import.model";
import { InboxMessageDirection } from "../../../projects/ngx-ramblers/src/app/models/inbox.model";
import { friendlyImportError, messageIdFromSource, pageUids, sourceWithMessageId, uidsForPage } from "./inbox-import-page";

function bytes(text: string): Uint8Array {
  return Uint8Array.from(Buffer.from(text));
}

function sourceFolder(path: string, overrides: Partial<InboxImportSourceFolder> = {}): InboxImportSourceFolder {
  return {path, delimiter: "/", specialUse: null, noSelect: false, messageCount: 10, uidValidity: "1", sizeBytes: 1000, ...overrides};
}

describe("mailbox import folder plan", () => {
  it("stops a first rehearsal without scanning the remaining folders", () => {
    const folder = sourceFolder("Archive", {sizeBytes: null});
    const unscanned = rehearsalPlanWithoutScan(folder, undefined, true);
    expect(unscanned).toMatchObject({path: "Archive", action: InboxImportFolderAction.FOLDER, copied: 0});
    expect(rehearsalFinishStatus(true)).toEqual(InboxImportStatus.STOPPED);
  });

  it("scans a folder when the rehearsal has not been stopped", () => {
    expect(rehearsalPlanWithoutScan(sourceFolder("Archive"), undefined, false)).toBeNull();
    expect(rehearsalFinishStatus(false)).toEqual(InboxImportStatus.REHEARSED);
  });

  it("keeps a skipped folder's earlier plan without scanning it", () => {
    const previous = folderPlan(sourceFolder("Trash", {specialUse: InboxImportSpecialUse.TRASH}));
    expect(rehearsalPlanWithoutScan(sourceFolder("Trash"), previous, false)).toBe(previous);
  });

  it("sends Inbox, Sent and Drafts to their NGX equivalents and skips Deleted and Junk", () => {
    expect(defaultFolderAction(sourceFolder("INBOX"))).toEqual(InboxImportFolderAction.INBOX);
    expect(defaultFolderAction(sourceFolder("Sent Items", {specialUse: InboxImportSpecialUse.SENT}))).toEqual(InboxImportFolderAction.FOLDER);
    expect(defaultFolderAction(sourceFolder("Drafts", {specialUse: InboxImportSpecialUse.DRAFTS}))).toEqual(InboxImportFolderAction.DRAFTS);
    expect(defaultFolderAction(sourceFolder("Trash", {specialUse: InboxImportSpecialUse.TRASH}))).toEqual(InboxImportFolderAction.SKIP);
    expect(defaultFolderAction(sourceFolder("Spam", {specialUse: InboxImportSpecialUse.JUNK}))).toEqual(InboxImportFolderAction.SKIP);
  });

  it("recognises German folder names used by IONOS when the server gives no special use", () => {
    expect(defaultFolderAction(sourceFolder("Gesendete Objekte"))).toEqual(InboxImportFolderAction.FOLDER);
    expect(defaultFolderAction(sourceFolder("Entwürfe"))).toEqual(InboxImportFolderAction.DRAFTS);
    expect(defaultFolderAction(sourceFolder("Papierkorb"))).toEqual(InboxImportFolderAction.SKIP);
  });

  it("keeps a folder called Sent inside another folder as an ordinary folder", () => {
    expect(defaultFolderAction(sourceFolder("Paths/Sent"))).toEqual(InboxImportFolderAction.FOLDER);
  });

  it("skips folders that cannot hold mail", () => {
    expect(defaultFolderAction(sourceFolder("Paths", {noSelect: true}))).toEqual(InboxImportFolderAction.SKIP);
  });

  it("keeps the nesting of other folders, whatever the old server's separator, and drops a leading INBOX", () => {
    expect(destinationPath(sourceFolder("Paths/Canterbury/2019"), InboxImportFolderAction.FOLDER)).toEqual("Paths/Canterbury/2019");
    expect(destinationPath(sourceFolder("INBOX.Paths.Ashford", {delimiter: "."}), InboxImportFolderAction.FOLDER)).toEqual("Paths/Ashford");
    expect(destinationPath(sourceFolder("Highways.A2/A20", {delimiter: "."}), InboxImportFolderAction.FOLDER)).toEqual("Highways/A2-A20");
    expect(destinationPath(sourceFolder("INBOX"), InboxImportFolderAction.INBOX)).toBeNull();
  });

  it("keeps progress when rehearsed again, but starts a folder again when the old server renumbered it", () => {
    const previous = {...folderPlan(sourceFolder("Paths")), copied: 5, lastUid: 40};
    expect(folderPlan(sourceFolder("Paths"), InboxImportFolderAction.FOLDER, previous).lastUid).toEqual(40);
    expect(folderPlan(sourceFolder("Paths", {uidValidity: "2"}), InboxImportFolderAction.FOLDER, previous).lastUid).toEqual(0);
  });

  it("applies chosen actions and totals only the folders being copied", () => {
    const folders = [folderPlan(sourceFolder("INBOX")), folderPlan(sourceFolder("Paths")), folderPlan(sourceFolder("Trash", {specialUse: InboxImportSpecialUse.TRASH}))];
    const changed = foldersWithActions(folders, [{path: "Trash", action: InboxImportFolderAction.FOLDER}, {path: "Paths", action: InboxImportFolderAction.SKIP}]);
    expect(changed.map(folder => [folder.path, folder.action, folder.destinationPath])).toEqual([
      ["INBOX", InboxImportFolderAction.INBOX, null],
      ["Paths", InboxImportFolderAction.SKIP, null],
      ["Trash", InboxImportFolderAction.FOLDER, "Trash"]
    ]);
    expect(importTotals(changed)).toMatchObject({messages: 30, toCopy: 20, sizeBytes: 2000});
  });
});

describe("mailbox import messages", () => {
  it("reads the Message-ID header, including one folded onto the next line", () => {
    expect(messageIdFromSource(bytes("Subject: Hi\r\nMessage-ID: <abc@example.com>\r\n\r\nMessage-ID: <body@example.com>\r\n"))).toEqual("<abc@example.com>");
    expect(messageIdFromSource(bytes("Subject: Hi\r\nMessage-Id:\r\n <folded@example.com>\r\n\r\nbody"))).toEqual("<folded@example.com>");
    expect(messageIdFromSource(bytes("Subject: Hi\r\n\r\nMessage-ID: <body@example.com>"))).toBeNull();
  });

  it("gives a message without a Message-ID the same made-up one every time it is read", () => {
    const raw = bytes("Subject: Old note\r\n\r\nNo identifier here");
    const first = sourceWithMessageId(raw);
    expect(first.messageId).toMatch(/^<import-[0-9a-f]{40}@ngx-import\.invalid>$/);
    expect(sourceWithMessageId(raw).messageId).toEqual(first.messageId);
    expect(messageIdFromSource(Uint8Array.from(first.raw))).toEqual(first.messageId);
  });

  it("explains connection and sign-in failures in plain words", () => {
    expect(friendlyImportError({authenticationFailed: true})).toEqual("The old mailbox did not accept that username or password");
    expect(friendlyImportError({code: "ENOTFOUND"})).toContain("could not be found");
    expect(friendlyImportError({code: "ETIMEDOUT"})).toContain("did not answer");
  });
});

describe("mailbox import pages", () => {
  function query(overrides: Partial<InboxImportPageQuery> = {}): InboxImportPageQuery {
    return {folderPath: "INBOX", afterUid: 10, retryUids: [], maxMessages: 3, maxSourceBytes: 1000, ...overrides};
  }

  it("retries earlier failures first, then carries on after the last message copied", () => {
    expect(pageUids(query({retryUids: [4, 12]}), [9, 11, 13, 12])).toEqual([4, 11, 12, 13]);
  });

  it("stops a page at the message limit", () => {
    expect(uidsForPage([1, 2, 3, 4, 5], new Map([[1, 10], [2, 10], [3, 10], [4, 10], [5, 10]]), query())).toEqual([1, 2, 3]);
  });

  it("stops a page once the messages add up to the size limit, always taking at least one", () => {
    expect(uidsForPage([1, 2, 3], new Map([[1, 600], [2, 600], [3, 10]]), query())).toEqual([1, 2]);
    expect(uidsForPage([1, 2], new Map([[1, 5000], [2, 10]]), query())).toEqual([1]);
  });

  it("counts an oversized message at the per-message cap so it does not hold up the page", () => {
    expect(uidsForPage([1, 2], new Map([[1, INBOX_IMPORT_MAX_MESSAGE_BYTES * 2], [2, 10]]), query({maxSourceBytes: INBOX_IMPORT_MAX_MESSAGE_BYTES * 3}))).toEqual([1, 2]);
  });
});

describe("mailbox import progress", () => {
  function plan(overrides: Partial<InboxImportFolderPlan> = {}): InboxImportFolderPlan {
    return {...sourceFolder("INBOX"), action: InboxImportFolderAction.INBOX, destinationPath: null, alreadyInNgx: 0, copied: 0, skipped: 0, failed: 0, lastUid: 0, failedUids: [], ...overrides};
  }

  it("remembers a failed message so the next run retries it", () => {
    const after = folderAfterMessage(plan(), 7, InboxImportOutcome.FAILED);
    expect(after.lastUid).toEqual(7);
    expect(after.failedUids).toEqual([7]);
    expect(after.failed).toEqual(1);
  });

  it("forgets a failure once the retry copies the message", () => {
    const after = folderAfterMessage(plan({lastUid: 9, failedUids: [4, 7], failed: 2}), 4, InboxImportOutcome.COPIED);
    expect(after.lastUid).toEqual(9);
    expect(after.failedUids).toEqual([7]);
    expect(after.failed).toEqual(1);
    expect(after.copied).toEqual(1);
  });

  it("does not count a message failing twice as two failures", () => {
    const after = folderAfterMessage(plan({lastUid: 9, failedUids: [4], failed: 1}), 4, InboxImportOutcome.FAILED);
    expect(after.failedUids).toEqual([4]);
    expect(after.failed).toEqual(1);
  });
});

describe("conversation after an import is removed", () => {
  it("recalculates dates, message ids and direction from the messages that remain", () => {
    const summary = threadSummaryFromMessages([
      {messageId: "<b@x>", receivedAt: 300, sentAt: null, direction: InboxMessageDirection.OUTBOUND},
      {messageId: "<a@x>", receivedAt: 100, sentAt: null, direction: InboxMessageDirection.INBOUND}
    ]);
    expect(summary).toEqual({messageIds: ["<a@x>", "<b@x>"], firstSeenAt: 100, lastSeenAt: 300, lastDirection: InboxMessageDirection.OUTBOUND});
  });

  it("reports nothing left when every message came from the import", () => {
    expect(threadSummaryFromMessages([])).toBeNull();
  });

  it("copies an earlier plan's Sent folder into a folder of its own", () => {
    const earlier = {...folderPlan(sourceFolder("Sent Items")), action: InboxImportFolderAction.SENT, destinationPath: null};
    expect(withOfferedFolderAction(earlier)).toMatchObject({action: InboxImportFolderAction.FOLDER, destinationPath: "Sent Items"});
  });

  it("recognises mail the old mailbox sent, by its Sent folder or its own address", () => {
    const sender = (email: string) => ({name: null, email});
    expect(sentByImportedMailbox(sourceFolder("Sent Items"), "backup@example.com", sender("paths@group.example.org.uk"))).toBe(true);
    expect(sentByImportedMailbox(sourceFolder("Archive/2021"), "paths@group.example.org.uk", sender("Paths@group.example.org.uk"))).toBe(true);
    expect(sentByImportedMailbox(sourceFolder("Archive/2021"), "paths@group.example.org.uk", sender("alex.reed@example.com"))).toBe(false);
  });
});
