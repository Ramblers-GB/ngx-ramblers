import { Request } from "express";
import { InboxThread, InboxThreadFolder, InboxThreadMovedFrom, InboxUserFolder } from "../../../projects/ngx-ramblers/src/app/models/inbox.model";
import { inboxFolderVisibleToRoles } from "../../../projects/ngx-ramblers/src/app/functions/inbox-folder-tree";
import { isInboxThreadMongoId } from "../../../projects/ngx-ramblers/src/app/functions/inbox-thread";
import { inboxFolder as inboxFolderModel } from "../mongo/models/inbox-folder";
import { inboxThread as inboxThreadModel } from "../mongo/models/inbox-thread";
import { dateTimeNow } from "../shared/dates";
import { inboxFolderRequester, requestingMemberId } from "./inbox-access";
import { defaultTenantSlug } from "./inbox-aliases";

const UNDO_WINDOW_HOURS = 1;

function undoCutoff(): number {
  return dateTimeNow().minus({hours: UNDO_WINDOW_HOURS}).toMillis();
}

export function movedFromFolder(req: Request, userFolderId: string | null): InboxThreadMovedFrom | null {
  const memberId = requestingMemberId(req);
  return memberId ? {memberId, userFolderId, movedAt: dateTimeNow().toMillis()} : null;
}

export function undoMoveConditions(req: Request, userFolderId: string | null): Record<string, unknown>[] {
  const memberId = requestingMemberId(req);
  return memberId && userFolderId
    ? [{"movedFrom.memberId": memberId, "movedFrom.userFolderId": userFolderId, "movedFrom.movedAt": {$gte: undoCutoff()}}]
    : [];
}

export async function visibleFolder(req: Request, id: string): Promise<InboxUserFolder | null> {
  const [requester, folder] = await Promise.all([
    inboxFolderRequester(req),
    inboxFolderModel.findOne({_id: id, tenantSlug: defaultTenantSlug()}).lean() as Promise<InboxUserFolder | null>
  ]);
  return folder && inboxFolderVisibleToRoles(folder, requester.folderRoleTypes) ? folder : null;
}

export async function threadDeletedByMember(req: Request, threadId: string): Promise<InboxThread | null> {
  const memberId = requestingMemberId(req);
  const thread = memberId && isInboxThreadMongoId(threadId)
    ? await inboxThreadModel.findOne({
      _id: threadId,
      tenantSlug: defaultTenantSlug(),
      folder: InboxThreadFolder.DELETED,
      "movedFrom.memberId": memberId,
      "movedFrom.userFolderId": {$ne: null},
      "movedFrom.movedAt": {$gte: undoCutoff()}
    }).lean() as InboxThread | null
    : null;
  return thread && await visibleFolder(req, thread.movedFrom.userFolderId) ? thread : null;
}
