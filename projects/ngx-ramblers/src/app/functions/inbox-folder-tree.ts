import { uniq } from "es-toolkit/compat";
import { INBOX_FOLDER_PATH_DELIMITER, InboxFolderAccess, InboxFolderTreeNode, InboxFolderTreeRow } from "../models/inbox.model";

function foldersById<T extends InboxFolderTreeNode>(folders: T[]): Map<string, T> {
  return new Map(folders.map(folder => [folder.id, folder]));
}

function chainUpFrom<T extends InboxFolderTreeNode>(folder: T, byId: Map<string, T>, visited: string[] = []): string[] {
  const parent = folder.parentId ? byId.get(folder.parentId) : null;
  if (!parent || visited.includes(folder.id)) {
    return visited.concat(folder.id);
  } else {
    return chainUpFrom(parent, byId, visited.concat(folder.id));
  }
}

export function inboxFolderParentId<T extends InboxFolderTreeNode>(folder: T, byId: Map<string, T>): string | null {
  const parent = folder.parentId ? byId.get(folder.parentId) : null;
  const cyclic = !!parent && chainUpFrom(parent, byId).includes(folder.id);
  return parent && !cyclic ? parent.id : null;
}

export function compareInboxFolderNames(first: InboxFolderTreeNode, second: InboxFolderTreeNode): number {
  return first.name.localeCompare(second.name, undefined, {numeric: true, sensitivity: "base"});
}

function siblingsUnder<T extends InboxFolderTreeNode>(folders: T[], parentId: string | null, byId: Map<string, T>): T[] {
  return folders
    .filter(folder => inboxFolderParentId(folder, byId) === parentId)
    .sort(compareInboxFolderNames);
}

export function inboxFolderTreeRows<T extends InboxFolderTreeNode>(folders: T[], expandedIds: Set<string>): InboxFolderTreeRow<T>[] {
  const byId = foldersById(folders);
  const rowsUnder = (parentId: string | null, depth: number): InboxFolderTreeRow<T>[] => siblingsUnder(folders, parentId, byId)
    .flatMap(folder => {
      const hasChildren = siblingsUnder(folders, folder.id, byId).length > 0;
      const expanded = hasChildren && expandedIds.has(folder.id);
      const row: InboxFolderTreeRow<T> = {folder, depth, hasChildren, expanded};
      return expanded ? [row, ...rowsUnder(folder.id, depth + 1)] : [row];
    });
  return rowsUnder(null, 0);
}

export function inboxFolderAncestorIds<T extends InboxFolderTreeNode>(folderId: string, folders: T[]): string[] {
  const byId = foldersById(folders);
  const climb = (id: string): string[] => {
    const folder = byId.get(id);
    const parentId = folder ? inboxFolderParentId(folder, byId) : null;
    return parentId ? [parentId, ...climb(parentId)] : [];
  };
  return climb(folderId);
}

export function inboxFolderPathNames<T extends InboxFolderTreeNode>(folder: T, folders: T[]): string[] {
  const byId = foldersById(folders);
  return inboxFolderAncestorIds(folder.id, folders)
    .reverse()
    .map(id => byId.get(id)?.name ?? "")
    .concat(folder.name);
}

export function inboxFolderPath<T extends InboxFolderTreeNode>(folder: T, folders: T[], delimiter: string = INBOX_FOLDER_PATH_DELIMITER): string {
  return inboxFolderPathNames(folder, folders).join(delimiter);
}

export function inboxFolderDescendantIds<T extends InboxFolderTreeNode>(folderId: string, folders: T[]): string[] {
  const byId = foldersById(folders);
  const childrenOf = (id: string): string[] => folders
    .filter(folder => folder.id !== folderId && inboxFolderParentId(folder, byId) === id)
    .flatMap(folder => [folder.id, ...childrenOf(folder.id)]);
  return childrenOf(folderId);
}

export function inboxFolderPathSegments(path: string, delimiter: string = INBOX_FOLDER_PATH_DELIMITER): string[] {
  return path.split(delimiter).map(segment => segment.trim()).filter(Boolean);
}

export function inboxFolderByPath<T extends InboxFolderTreeNode>(path: string, folders: T[], delimiter: string = INBOX_FOLDER_PATH_DELIMITER): T | null {
  const byId = foldersById(folders);
  return inboxFolderPathSegments(path, delimiter).reduce<{found: T | null; parentId: string | null; missing: boolean}>((state, segment) => {
    if (state.missing) {
      return state;
    } else {
      const match = folders.find(folder => inboxFolderParentId(folder, byId) === state.parentId && folder.name.toLowerCase() === segment.toLowerCase()) ?? null;
      return match ? {found: match, parentId: match.id, missing: false} : {found: null, parentId: null, missing: true};
    }
  }, {found: null, parentId: null, missing: false}).found;
}

export function inboxFolderRoleTypes(folder: InboxFolderAccess | null | undefined): string[] {
  return uniq([folder?.roleType, ...(folder?.sharedRoleTypes ?? [])].filter(Boolean));
}

export function inboxFolderAccessFor(roleTypes: string[], currentRoleType: string | null = null): {roleType: string | null; sharedRoleTypes: string[]} {
  const chosen = uniq((roleTypes ?? []).filter(Boolean));
  const roleType = chosen.includes(currentRoleType) ? currentRoleType : chosen[0] ?? null;
  return {roleType, sharedRoleTypes: chosen.filter(item => item !== roleType)};
}

export function inboxFolderSharedWithRoles(folder: InboxFolderAccess, roleTypes: string[]): boolean {
  return inboxFolderRoleTypes(folder).some(roleType => roleTypes.includes(roleType));
}

export function inboxFolderVisibleToRoles(folder: InboxFolderAccess, roleTypes: string[]): boolean {
  const folderRoleTypes = inboxFolderRoleTypes(folder);
  return roleTypes.length > 0 && (folderRoleTypes.length === 0 || inboxFolderSharedWithRoles(folder, roleTypes));
}
