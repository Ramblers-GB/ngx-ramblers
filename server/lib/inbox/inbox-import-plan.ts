import {
  ImportedThreadSummary,
  InboxImportFolderAction,
  InboxImportFolderActionChange,
  InboxImportFolderPlan,
  InboxImportOutcome,
  InboxImportSourceFolder,
  InboxImportSpecialUse,
  InboxImportStatus,
  InboxImportTotals
} from "../../../projects/ngx-ramblers/src/app/models/inbox-import.model";
import { INBOX_FOLDER_PATH_DELIMITER, InboxAddress, InboxMessage } from "../../../projects/ngx-ramblers/src/app/models/inbox.model";
import { normaliseEmail } from "../../../projects/ngx-ramblers/src/app/functions/strings";

const SENT_NAMES = ["sent", "sent items", "sent messages", "sent mail", "gesendet", "gesendete objekte", "gesendete elemente"];
const DRAFT_NAMES = ["drafts", "draft", "entwürfe", "entwuerfe"];
const DELETED_NAMES = ["trash", "deleted", "deleted items", "deleted messages", "bin", "papierkorb", "gelöschte objekte", "gelöschte elemente"];
const JUNK_NAMES = ["spam", "junk", "junk email", "junk e-mail", "bulk mail", "unerwünscht"];
const SKIPPED_SPECIAL_USES: string[] = [InboxImportSpecialUse.TRASH, InboxImportSpecialUse.JUNK, InboxImportSpecialUse.ALL, InboxImportSpecialUse.FLAGGED];

export function sourceFolderSegments(folder: Pick<InboxImportSourceFolder, "path" | "delimiter">): string[] {
  const delimiter = folder.delimiter || INBOX_FOLDER_PATH_DELIMITER;
  return folder.path.split(delimiter)
    .map(segment => segment.trim().split(INBOX_FOLDER_PATH_DELIMITER).join("-"))
    .filter(Boolean);
}

function lastSegment(folder: InboxImportSourceFolder): string {
  const segments = sourceFolderSegments(folder);
  return (segments[segments.length - 1] ?? "").toLowerCase();
}

function topLevel(folder: InboxImportSourceFolder): boolean {
  const segments = sourceFolderSegments(folder);
  return segments.length === 1 || (segments.length === 2 && segments[0].toUpperCase() === "INBOX");
}

export function sourceSentFolder(folder: InboxImportSourceFolder): boolean {
  return folder.specialUse === InboxImportSpecialUse.SENT || (!folder.specialUse && topLevel(folder) && SENT_NAMES.includes(lastSegment(folder)));
}

export function sentByImportedMailbox(folder: InboxImportSourceFolder, mailboxAddress: string, from: InboxAddress | null): boolean {
  const sender = normaliseEmail(from?.email || "");
  return sourceSentFolder(folder) || (!!sender && sender === normaliseEmail(mailboxAddress));
}

function offeredFolderAction(action: InboxImportFolderAction): InboxImportFolderAction {
  return action === InboxImportFolderAction.SENT ? InboxImportFolderAction.FOLDER : action;
}

export function withOfferedFolderAction(folder: InboxImportFolderPlan): InboxImportFolderPlan {
  const action = offeredFolderAction(folder.action);
  return action === folder.action ? folder : {...folder, action, destinationPath: destinationPath(folder, action)};
}

export function defaultFolderAction(folder: InboxImportSourceFolder): InboxImportFolderAction {
  const name = lastSegment(folder);
  if (folder.noSelect) {
    return InboxImportFolderAction.SKIP;
  } else if (folder.path.toUpperCase() === "INBOX" || folder.specialUse === InboxImportSpecialUse.INBOX) {
    return InboxImportFolderAction.INBOX;
  } else if (folder.specialUse === InboxImportSpecialUse.DRAFTS || (!folder.specialUse && topLevel(folder) && DRAFT_NAMES.includes(name))) {
    return InboxImportFolderAction.DRAFTS;
  } else if (SKIPPED_SPECIAL_USES.includes(folder.specialUse) || (!folder.specialUse && topLevel(folder) && [...DELETED_NAMES, ...JUNK_NAMES].includes(name))) {
    return InboxImportFolderAction.SKIP;
  } else {
    return InboxImportFolderAction.FOLDER;
  }
}

export function destinationPath(folder: InboxImportSourceFolder, action: InboxImportFolderAction): string | null {
  if (action !== InboxImportFolderAction.FOLDER) {
    return null;
  } else {
    const segments = sourceFolderSegments(folder);
    const withoutInbox = segments.length > 1 && segments[0].toUpperCase() === "INBOX" ? segments.slice(1) : segments;
    return withoutInbox.join(INBOX_FOLDER_PATH_DELIMITER) || null;
  }
}

export function folderPlan(folder: InboxImportSourceFolder, action: InboxImportFolderAction = defaultFolderAction(folder), previous?: InboxImportFolderPlan): InboxImportFolderPlan {
  const sameMailbox = !!previous && previous.uidValidity === folder.uidValidity;
  return withOfferedFolderAction({
    ...folder,
    action,
    destinationPath: destinationPath(folder, action),
    alreadyInNgx: previous?.alreadyInNgx ?? 0,
    copied: sameMailbox ? previous.copied : 0,
    skipped: sameMailbox ? previous.skipped : 0,
    failed: sameMailbox ? previous.failed : 0,
    lastUid: sameMailbox ? previous.lastUid : 0,
    failedUids: sameMailbox ? previous.failedUids ?? [] : []
  });
}

export function rehearsalPlanWithoutScan(folder: InboxImportSourceFolder, previous: InboxImportFolderPlan | undefined, stopping: boolean): InboxImportFolderPlan | null {
  if (previous?.action === InboxImportFolderAction.SKIP) {
    return previous;
  } else if (stopping) {
    return previous ?? folderPlan(folder);
  } else {
    return null;
  }
}

export function rehearsalFinishStatus(stopping: boolean): InboxImportStatus {
  return stopping ? InboxImportStatus.STOPPED : InboxImportStatus.REHEARSED;
}

export function foldersWithActions(folders: InboxImportFolderPlan[], changes: InboxImportFolderActionChange[]): InboxImportFolderPlan[] {
  const byPath = new Map(changes.map(change => [change.path, change.action]));
  return folders.map(folder => {
    const requested = byPath.get(folder.path);
    const permitted = requested && !folder.noSelect ? requested : folder.action;
    return withOfferedFolderAction(permitted === folder.action ? folder : {...folder, action: permitted, destinationPath: destinationPath(folder, permitted)});
  });
}

export function importTotals(folders: InboxImportFolderPlan[]): InboxImportTotals {
  const included = folders.filter(folder => folder.action !== InboxImportFolderAction.SKIP);
  const sum = (values: number[]) => values.reduce((total, value) => total + (value || 0), 0);
  return {
    messages: sum(folders.map(folder => folder.messageCount)),
    toCopy: sum(included.map(folder => Math.max(0, folder.messageCount - folder.alreadyInNgx))),
    alreadyInNgx: sum(included.map(folder => folder.alreadyInNgx)),
    copied: sum(folders.map(folder => folder.copied)),
    skipped: sum(folders.map(folder => folder.skipped)),
    failed: sum(folders.map(folder => folder.failed)),
    sizeBytes: sum(included.map(folder => folder.sizeBytes ?? 0))
  };
}

export function folderAfterMessage(folder: InboxImportFolderPlan, uid: number, outcome: InboxImportOutcome): InboxImportFolderPlan {
  const otherFailures = (folder.failedUids ?? []).filter(failedUid => failedUid !== uid);
  const failedUids = outcome === InboxImportOutcome.FAILED ? [...otherFailures, uid] : otherFailures;
  return {
    ...folder,
    lastUid: Math.max(folder.lastUid, uid),
    copied: folder.copied + (outcome === InboxImportOutcome.COPIED ? 1 : 0),
    skipped: folder.skipped + (outcome === InboxImportOutcome.SKIPPED ? 1 : 0),
    failed: failedUids.length,
    failedUids
  };
}

function messageTime(message: Pick<InboxMessage, "receivedAt" | "sentAt">): number {
  return message.receivedAt ?? message.sentAt ?? 0;
}

export function threadSummaryFromMessages(messages: Pick<InboxMessage, "messageId" | "receivedAt" | "sentAt" | "direction">[]): ImportedThreadSummary | null {
  if (messages.length === 0) {
    return null;
  } else {
    const ordered = [...messages].sort((first, second) => messageTime(first) - messageTime(second));
    const last = ordered[ordered.length - 1];
    return {
      messageIds: [...new Set(ordered.map(message => message.messageId).filter(Boolean))],
      firstSeenAt: messageTime(ordered[0]),
      lastSeenAt: messageTime(last),
      lastDirection: last.direction
    };
  }
}
