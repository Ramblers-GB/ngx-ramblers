import { describe, expect, it } from "vitest";
import { MailboxImportComponent } from "./mailbox-import";
import { InboxImport, InboxImportDetectionSource, InboxImportFolderAction, InboxImportFolderPlan, InboxImportHostDetection, InboxImportSignIn, InboxImportStatus } from "../../../models/inbox-import.model";

function page(): MailboxImportComponent {
  const instance = Object.create(MailboxImportComponent.prototype) as MailboxImportComponent;
  Object.assign(instance, {chosenActions: {}, passwords: {}, aliases: [], host: "", port: 993, username: "", hostEdited: false, portEdited: false, detection: null, detecting: false});
  return instance;
}

function folder(path: string, delimiter = "/"): InboxImportFolderPlan {
  return {path, delimiter, specialUse: null, noSelect: false, messageCount: 3, uidValidity: "1", sizeBytes: 10, action: InboxImportFolderAction.FOLDER, destinationPath: path, alreadyInNgx: 0, copied: 0, skipped: 0, failed: 0, lastUid: 0};
}

function anImport(overrides: Partial<InboxImport> = {}): InboxImport {
  return {
    id: "import-1",
    tenantSlug: "default",
    roleType: "footpaths",
    source: {host: "imap.ionos.co.uk", port: 993, secure: true, username: "old@example.org.uk"},
    status: InboxImportStatus.RUNNING,
    folders: [],
    totals: {messages: 200, toCopy: 200, alreadyInNgx: 0, copied: 40, skipped: 8, failed: 2, sizeBytes: 0},
    currentFolderPath: null,
    createdAt: 0,
    createdByMemberId: null,
    updatedAt: 0,
    rehearsedAt: null,
    startedAt: null,
    finishedAt: null,
    error: null,
    lastErrors: [],
    ...overrides
  };
}

describe("mailbox import page", () => {
  it("indents nested folders and shows only the last part of the name", () => {
    const instance = page();
    expect(instance.folderDepth(folder("Paths/Canterbury/2019"))).toEqual(2);
    expect(instance.folderName(folder("INBOX.Paths.Ashford", "."))).toEqual("Ashford");
  });

  it("counts copied, already present and failed messages towards progress", () => {
    expect(page().percentDone(anImport({folders: [{...folder("Archive/2019"), copied: 40, skipped: 8, failed: 2}]}))).toEqual(25);
  });

  it("leaves folders that are not being copied out of the progress", () => {
    const earlier = {...folder("Sent Items"), action: InboxImportFolderAction.SKIP, copied: 190};
    const ticked = {...folder("Archive/2019"), copied: 50};
    expect(page().progressLabel(anImport({folders: [earlier, ticked]}))).toEqual("50 of 200 copied (25%)");
  });

  it("uses a chosen folder action over the rehearsed one", () => {
    const instance = page();
    const item = anImport();
    const paths = folder("Paths");
    instance.chooseAction(item, paths, InboxImportFolderAction.SKIP);
    expect(instance.actionFor(item, paths)).toEqual(InboxImportFolderAction.SKIP);
  });

  it("asks for the password again once an import has removed it", () => {
    const instance = page();
    expect(instance.passwordReady(anImport({hasPassword: false}))).toBe(false);
    instance.passwords["import-1"] = "typed";
    expect(instance.passwordReady(anImport({hasPassword: false}))).toBe(true);
  });

  it("greys out a folder only when it is being left behind", () => {
    const instance = page();
    const item = anImport();
    const paths = folder("Paths");
    expect(instance.skipped(item, paths)).toBe(false);
    instance.chooseAction(item, paths, InboxImportFolderAction.SKIP);
    expect(instance.skipped(item, paths)).toBe(true);
  });

  it("fills in the mail server found from the email address and gives the sign-in advice", async () => {
    const instance = page();
    const detection: InboxImportHostDetection = {domain: "gmail.com", host: "imap.gmail.com", port: 993, provider: "Gmail", signIn: InboxImportSignIn.APP_PASSWORD, source: InboxImportDetectionSource.KNOWN_ADDRESS};
    Object.assign(instance, {username: "secretary@gmail.com", inboxService: {detectImportHost: async () => detection}});
    await instance.detectHost();
    expect(instance.host).toEqual("imap.gmail.com");
    expect(instance.detectionSummary).toEqual("Gmail mail server recognised from the email address.");
    expect(instance.signInAdvice).toContain("app password");
  });

  it("leaves a mail server the person typed alone", async () => {
    const instance = page();
    Object.assign(instance, {username: "secretary@example.org.uk", host: "mail.example.org.uk", hostEdited: true, inboxService: {detectImportHost: async () => { throw new Error("should not look up"); }}});
    await instance.detectHost();
    expect(instance.host).toEqual("mail.example.org.uk");
  });

  it("asks for the server when it cannot be found", async () => {
    const instance = page();
    const detection: InboxImportHostDetection = {domain: "example.org.uk", host: null, port: 993, provider: null, signIn: InboxImportSignIn.PASSWORD, source: null};
    Object.assign(instance, {username: "secretary@example.org.uk", inboxService: {detectImportHost: async () => detection}});
    await instance.detectHost();
    expect(instance.host).toEqual("");
    expect(instance.detectionSummary).toContain("Could not find the mail server for example.org.uk");
    expect(instance.signInAdvice).toBeNull();
  });

  it("sends only the domain of the old address to the mail server lookup", async () => {
    const instance = page();
    const asked: string[] = [];
    Object.assign(instance, {username: "secretary@example.org.uk", inboxService: {detectImportHost: async (domain: string) => { asked.push(domain); return null; }}});
    await instance.detectHost();
    expect(asked).toEqual(["example.org.uk"]);
  });

  it("keeps a port the person typed when the lookup fills in the server", async () => {
    const instance = page();
    const detection: InboxImportHostDetection = {domain: "example.org.uk", host: "mail.stackmail.com", port: 993, provider: "Stackmail", signIn: InboxImportSignIn.PASSWORD, source: InboxImportDetectionSource.MAIL_SERVERS};
    Object.assign(instance, {username: "secretary@example.org.uk", port: 9993, portEdited: true, inboxService: {detectImportHost: async () => detection}});
    await instance.detectHost();
    expect(instance.host).toEqual("mail.stackmail.com");
    expect(instance.port).toEqual(9993);
  });
});
