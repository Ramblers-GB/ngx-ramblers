import { inboxFolder as inboxFolderModel } from "../mongo/models/inbox-folder";
import { inboxThread as inboxThreadModel } from "../mongo/models/inbox-thread";
import { InboxFolderDeleteContents, InboxFolderPathOptions, InboxFolderTreeNode, InboxUserFolder } from "../../../projects/ngx-ramblers/src/app/models/inbox.model";
import { inboxFolderDescendantIds, inboxFolderVisibleToRoles } from "../../../projects/ngx-ramblers/src/app/functions/inbox-folder-tree";
import { inboxFolderSlug, uniqueInboxFolderSlug } from "../../../projects/ngx-ramblers/src/app/functions/inbox-thread";
import { moveUserFolderThreadsToDeleted } from "./inbox-deleted";

export class InboxFolderTreeNotPermittedError extends Error {
  constructor() {
    super("This folder holds folders belonging to another committee role, so it cannot be deleted");
  }
}

export function storedFolderId(folder: InboxUserFolder): string {
  return folder.id || String((folder as unknown as {_id?: {toString(): string}})._id || "");
}

export function folderTreeNodes(folders: InboxUserFolder[]): (InboxFolderTreeNode & {roleType: string | null})[] {
  return folders.map(folder => ({id: storedFolderId(folder), name: folder.name, sortIndex: folder.sortIndex, parentId: folder.parentId ?? null, roleType: folder.roleType ?? null}));
}

export function folderTreeIds(rootFolderId: string, folders: (InboxFolderTreeNode & {roleType: string | null})[]): string[] {
  return [rootFolderId, ...inboxFolderDescendantIds(rootFolderId, folders)];
}

export function folderTreeVisibleToRoles(rootFolderId: string, folders: (InboxFolderTreeNode & {roleType: string | null})[], roleTypes: string[] | null): boolean {
  const treeIds = new Set(folderTreeIds(rootFolderId, folders));
  return !roleTypes || folders.filter(folder => treeIds.has(folder.id)).every(folder => inboxFolderVisibleToRoles(folder, roleTypes));
}

async function tenantFolderNodes(tenantSlug: string): Promise<(InboxFolderTreeNode & {roleType: string | null})[]> {
  return folderTreeNodes(await inboxFolderModel.find({tenantSlug}).select("_id name sortIndex parentId roleType").lean() as InboxUserFolder[]);
}

export async function deleteFolderTree(tenantSlug: string, rootFolderId: string, contents: InboxFolderDeleteContents, roleTypes: string[] | null): Promise<string[]> {
  const folders = await tenantFolderNodes(tenantSlug);
  if (!folderTreeVisibleToRoles(rootFolderId, folders, roleTypes)) {
    throw new InboxFolderTreeNotPermittedError();
  }
  const folderIds = folderTreeIds(rootFolderId, folders);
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
  const stored = await inboxFolderModel.find({tenantSlug}).select("_id name slug sortIndex parentId roleType").lean() as InboxUserFolder[];
  const visibleToRoleType = options.visibleToRoleType ?? options.roleType;
  const nodes = folderTreeNodes(stored).filter(folder => !visibleToRoleType || inboxFolderVisibleToRoles(folder, [visibleToRoleType]));
  const takenSlugs = stored.map(folder => folder.slug || inboxFolderSlug(folder.name));
  const highest = stored.reduce((max, folder) => Math.max(max, folder.sortIndex ?? 0), -1);
  const walked = await segments.reduce<Promise<{parentId: string | null; parentRoleType: string | null; sortIndex: number}>>(async (previousPromise, segment) => {
    const previous = await previousPromise;
    const match = nodes.find(folder => (folder.parentId ?? null) === previous.parentId && folder.name.toLowerCase() === segment.toLowerCase());
    if (match) {
      return {parentId: match.id, parentRoleType: match.roleType, sortIndex: previous.sortIndex};
    } else {
      const roleType = options.roleType ?? previous.parentRoleType;
      const slug = uniqueInboxFolderSlug(inboxFolderSlug(segment), takenSlugs);
      takenSlugs.push(slug);
      const created = await inboxFolderModel.create({
        tenantSlug,
        name: segment,
        slug,
        sortIndex: previous.sortIndex + 1,
        createdByMemberId: options.createdByMemberId,
        parentId: previous.parentId,
        roleType,
        importId: options.importId
      });
      const id = storedFolderId(created);
      nodes.push({id, name: segment, sortIndex: previous.sortIndex + 1, parentId: previous.parentId, roleType});
      return {parentId: id, parentRoleType: roleType, sortIndex: previous.sortIndex + 1};
    }
  }, Promise.resolve({parentId: null, parentRoleType: null, sortIndex: highest}));
  return walked.parentId;
}
