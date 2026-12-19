import { inboxFolder as inboxFolderModel } from "../mongo/models/inbox-folder";
import { inboxThread as inboxThreadModel } from "../mongo/models/inbox-thread";
import { InboxFolderDeleteContents, InboxFolderAccess, InboxFolderAccessNode, InboxFolderPathOptions, InboxFolderRequester, InboxUserFolder } from "../../../projects/ngx-ramblers/src/app/models/inbox.model";
import { inboxFolderAccessFor, inboxFolderDescendantIds, inboxFolderRoleTypes, inboxFolderVisibleToRoles } from "../../../projects/ngx-ramblers/src/app/functions/inbox-folder-tree";
import { inboxFolderSlug, uniqueInboxFolderSlug } from "../../../projects/ngx-ramblers/src/app/functions/inbox-thread";
import { startingFolderAccess } from "./inbox-access";
import { moveUserFolderThreadsToDeleted } from "./inbox-deleted";

export class InboxFolderTreeNotPermittedError extends Error {
  constructor(holds: string, action: string) {
    super(`This folder holds ${holds}, so it can't be ${action}`);
  }
}

export function storedFolderId(folder: InboxUserFolder): string {
  return folder.id || String((folder as unknown as {_id?: {toString(): string}})._id || "");
}

export function folderTreeNodes(folders: InboxUserFolder[]): InboxFolderAccessNode[] {
  return folders.map(folder => ({id: storedFolderId(folder), name: folder.name, sortIndex: folder.sortIndex, parentId: folder.parentId ?? null, roleType: folder.roleType ?? null, sharedRoleTypes: folder.sharedRoleTypes ?? []}));
}

export function folderTreeIds(rootFolderId: string, folders: InboxFolderAccessNode[]): string[] {
  return [rootFolderId, ...inboxFolderDescendantIds(rootFolderId, folders)];
}

export function folderTreeVisibleToRoles(rootFolderId: string, folders: InboxFolderAccessNode[], roleTypes: string[] | null): boolean {
  const treeIds = new Set(folderTreeIds(rootFolderId, folders));
  return !roleTypes || folders.filter(folder => treeIds.has(folder.id)).every(folder => inboxFolderVisibleToRoles(folder, roleTypes));
}

export function requireVisibleFolderTree(rootFolderId: string, folders: InboxFolderAccessNode[], roleTypes: string[], action: string): void {
  if (!folderTreeVisibleToRoles(rootFolderId, folders, roleTypes)) {
    throw new InboxFolderTreeNotPermittedError("folders you can't see", action);
  }
}

export async function folderIdsWithUnreadableMail(tenantSlug: string, {readableRoleTypes, sharedFolderIds}: InboxFolderRequester, folderIds: string[]): Promise<string[]> {
  return inboxThreadModel.distinct("userFolderId", {tenantSlug, userFolderId: {$in: folderIds.filter(id => !sharedFolderIds.includes(id))}, roleType: {$nin: readableRoleTypes}});
}

export async function requireReadableMail(tenantSlug: string, requester: InboxFolderRequester, folderIds: string[], action: string): Promise<void> {
  if ((await folderIdsWithUnreadableMail(tenantSlug, requester, folderIds)).length > 0) {
    throw new InboxFolderTreeNotPermittedError("emails you can't read", action);
  }
}

export async function tenantFolderNodes(tenantSlug: string): Promise<InboxFolderAccessNode[]> {
  return folderTreeNodes(await inboxFolderModel.find({tenantSlug}).select("_id name sortIndex parentId roleType sharedRoleTypes").lean() as InboxUserFolder[]);
}

export async function deleteFolderTree(tenantSlug: string, rootFolderId: string, contents: InboxFolderDeleteContents, requester: InboxFolderRequester | null): Promise<string[]> {
  const folders = await tenantFolderNodes(tenantSlug);
  const folderIds = folderTreeIds(rootFolderId, folders);
  if (requester) {
    requireVisibleFolderTree(rootFolderId, folders, requester.folderRoleTypes, "deleted");
    await requireReadableMail(tenantSlug, requester, folderIds, "deleted");
  }
  await folderIds.reduce<Promise<void>>(async (previous, id) => {
    await previous;
    if (contents === InboxFolderDeleteContents.DELETED) {
      await moveUserFolderThreadsToDeleted(id, tenantSlug);
    } else {
      await inboxThreadModel.updateMany({tenantSlug, userFolderId: id}, {$unset: {userFolderId: 1}});
    }
  }, Promise.resolve());
  await inboxFolderModel.deleteMany({_id: {$in: folderIds}, tenantSlug});
  return folderIds;
}


export async function ensureFolderPath(tenantSlug: string, segments: string[], options: InboxFolderPathOptions): Promise<string | null> {
  const stored = await inboxFolderModel.find({tenantSlug}).select("_id name slug sortIndex parentId roleType sharedRoleTypes").lean() as InboxUserFolder[];
  const visibleToRoleType = options.visibleToRoleType ?? options.roleType;
  const startingAccess = await startingFolderAccess(options.roleType);
  const nodes = folderTreeNodes(stored).filter(folder => !visibleToRoleType || inboxFolderVisibleToRoles(folder, [visibleToRoleType]));
  const takenSlugs = stored.map(folder => folder.slug || inboxFolderSlug(folder.name));
  const highest = stored.reduce((max, folder) => Math.max(max, folder.sortIndex ?? 0), -1);
  const walked = await segments.reduce<Promise<{parentId: string | null; parentAccess: InboxFolderAccess; sortIndex: number}>>(async (previousPromise, segment) => {
    const previous = await previousPromise;
    const match = nodes.find(folder => (folder.parentId ?? null) === previous.parentId && folder.name.toLowerCase() === segment.toLowerCase());
    if (match) {
      return {parentId: match.id, parentAccess: inboxFolderAccessFor(inboxFolderRoleTypes(match), match.roleType), sortIndex: previous.sortIndex};
    } else {
      const access = previous.parentAccess.roleType ? previous.parentAccess : startingAccess;
      const slug = uniqueInboxFolderSlug(inboxFolderSlug(segment), takenSlugs);
      takenSlugs.push(slug);
      const created = await inboxFolderModel.create({
        tenantSlug,
        name: segment,
        slug,
        sortIndex: previous.sortIndex + 1,
        createdByMemberId: options.createdByMemberId,
        parentId: previous.parentId,
        ...access,
        importId: options.importId
      });
      const id = storedFolderId(created);
      nodes.push({id, name: segment, sortIndex: previous.sortIndex + 1, parentId: previous.parentId, ...access});
      return {parentId: id, parentAccess: access, sortIndex: previous.sortIndex + 1};
    }
  }, Promise.resolve({parentId: null, parentAccess: inboxFolderAccessFor([]), sortIndex: highest}));
  return walked.parentId;
}
