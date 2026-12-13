import { INBOX_RESERVED_MAILBOX_NAMES } from "../models/inbox.model";
import { InboxImportFolderPlan } from "../models/inbox-import.model";
import { inboxFolderPathSegments } from "./inbox-folder-tree";

export function importDestinationSegments(rootSegments: string[], folder: Pick<InboxImportFolderPlan, "destinationPath" | "path">): string[] {
  const [first, ...rest] = [...rootSegments, ...inboxFolderPathSegments(folder.destinationPath || folder.path)];
  const reserved = rootSegments.length === 0 && INBOX_RESERVED_MAILBOX_NAMES.includes((first ?? "").toLowerCase());
  return first ? [reserved ? `Old ${first}` : first, ...rest] : [];
}
