import { Request, Response } from "express";
import debug from "debug";
import { difference, groupBy, isArray, isEqual, isString, sortBy, sumBy, toPairs, values } from "es-toolkit/compat";
import { createErrorDebugLog } from "../shared/error-debug-log";
import { envConfig } from "../env-config/env-config";
import { errorResponse } from "../shared/error-response";
import { inboxFolder as inboxFolderModel } from "../mongo/models/inbox-folder";
import { inboxThread as inboxThreadModel } from "../mongo/models/inbox-thread";
import {
  foldersExcludedFromInboxList,
  InboxFolderDeleteContents,
  InboxThread,
  InboxThreadMoveRequest,
  InboxUserFolder,
  InboxUserFoldersResponse,
  InboxUserFolderView
} from "../../../projects/ngx-ramblers/src/app/models/inbox.model";
import { inboxFolderSlug, inboxFolderMovedToTrash, inboxThreadId, uniqueInboxFolderSlug } from "../../../projects/ngx-ramblers/src/app/functions/inbox-thread";
import { inboxFolderAccessFor, inboxFolderDescendantIds, inboxFolderRoleTypes, inboxFolderVisibleToRoles } from "../../../projects/ngx-ramblers/src/app/functions/inbox-folder-tree";
import { committeeRoleTypes, inboxConfigurationAdministrator, inboxFolderRequester, permittedInboxRoleTypes, readableThreadConditions, requestingMemberId, requireInboxConfigurationAdministrator, startingFolderAccess } from "./inbox-access";
import { defaultTenantSlug } from "./inbox-aliases";
import { movedFromFolder, undoMoveConditions, visibleFolder } from "./inbox-thread-undo";
import { conversationCount, unreadConditionForMember } from "./inbox-unread-counts";
import { deleteFolderTree, folderIdsWithUnreadableMail, folderTreeIds, folderTreeNodes, folderTreeVisibleToRoles, InboxFolderTreeNotPermittedError, requireReadableMail, requireVisibleFolderTree } from "./inbox-folder-store";

const messageType = "inbox";
const debugLog = debug(envConfig.logNamespace(messageType));
debugLog.enabled = true;
const errorDebugLog = createErrorDebugLog(messageType);

function folderId(folder: InboxUserFolder): string {
  return folder.id || String((folder as unknown as {_id?: {toString(): string}})._id || "");
}

function trimmedFolderName(value: unknown): string {
  return isString(value) ? value.trim() : "";
}

function folderView(folder: InboxUserFolder, unreadCount: number): InboxUserFolderView {
  return {
    id: folderId(folder),
    name: folder.name,
    slug: folder.slug || inboxFolderSlug(folder.name),
    sortIndex: folder.sortIndex,
    unreadCount,
    parentId: folder.parentId ?? null,
    roleType: folder.roleType ?? null,
    sharedRoleTypes: folder.sharedRoleTypes ?? []
  };
}

function folderChangeFailed(error: unknown, action: string, res: Response): void {
  if (error instanceof InboxFolderTreeNotPermittedError) {
    res.status(403).json({request: {messageType}, error: error.message});
  } else {
    errorDebugLog(`Error ${action} inbox folder:`, (error as Error).message);
    res.status(500).json({request: {messageType}, error: errorResponse(error)});
  }
}

async function uniqueFolderSlugForTenant(tenantSlug: string, name: string, excludeId?: string): Promise<string> {
  const folders = await inboxFolderModel.find({tenantSlug}).select("slug name").lean() as InboxUserFolder[];
  const taken = folders
    .filter(folder => folderId(folder) !== excludeId)
    .map(folder => folder.slug || inboxFolderSlug(folder.name));
  return uniqueInboxFolderSlug(inboxFolderSlug(name), taken);
}

export async function listInboxFolders(req: Request, res: Response): Promise<void> {
  try {
    const requester = await inboxFolderRequester(req);
    const {folderRoleTypes, readableRoleTypes, sharedFolderIds} = requester;
    const allFolders = req.query?.allFolders === "true" && inboxConfigurationAdministrator(req);
    const stored = await inboxFolderModel.find({tenantSlug: defaultTenantSlug()}).sort({sortIndex: 1, name: 1}).lean() as InboxUserFolder[];
    const nodes = folderTreeNodes(stored);
    const folders = stored
      .filter(folder => !inboxFolderMovedToTrash(folder.name) && (allFolders || inboxFolderVisibleToRoles(folder, folderRoleTypes)));
    const unreadableFolderIds = await folderIdsWithUnreadableMail(defaultTenantSlug(), requester, nodes.map(node => node.id));
    const memberId = requestingMemberId(req);
    const views = await Promise.all(folders.map(async folder => {
      const shared = sharedFolderIds.includes(folderId(folder));
      const unreadCount = readableRoleTypes.length === 0 && !shared
        ? 0
        : await conversationCount({
          tenantSlug: defaultTenantSlug(),
          ...(shared ? {} : {roleType: {$in: readableRoleTypes}}),
          folder: {$nin: foldersExcludedFromInboxList()},
          userFolderId: folderId(folder),
          ...unreadConditionForMember(memberId)
        });
      return {
        ...folderView(folder, unreadCount),
        holdsHiddenFolders: !folderTreeVisibleToRoles(folderId(folder), nodes, folderRoleTypes),
        holdsUnreadableMail: folderTreeIds(folderId(folder), nodes).some(id => unreadableFolderIds.includes(id))
      };
    }));
    const response: InboxUserFoldersResponse = {folders: views};
    res.json({request: {messageType}, response});
  } catch (error) {
    errorDebugLog("Error listing inbox folders:", (error as Error).message);
    res.status(500).json({request: {messageType}, error: errorResponse(error)});
  }
}

export async function createInboxFolder(req: Request, res: Response): Promise<void> {
  try {
    const name = trimmedFolderName(req.body?.name);
    if (!name) {
      res.status(400).json({request: {messageType}, error: "A folder name is required"});
    } else if (inboxFolderMovedToTrash(name)) {
      res.status(400).json({request: {messageType}, error: "A folder cannot be created in Deleted"});
    } else {
      const tenantSlug = defaultTenantSlug();
      const parentId = isString(req.body?.parentId) && req.body.parentId ? req.body.parentId : null;
      const parent = parentId ? await visibleFolder(req, parentId) : null;
      const requestedRoleType = isString(req.body?.roleType) && req.body.roleType ? req.body.roleType : null;
      const allowedRoleTypes = requestedRoleType ? await permittedInboxRoleTypes(req) : [];
      if (parentId && !parent) {
        res.status(404).json({request: {messageType}, error: "Parent folder not found"});
      } else if (requestedRoleType && !parent?.roleType && !allowedRoleTypes.includes(requestedRoleType)) {
        res.status(403).json({request: {messageType}, error: "You do not have that role's mail"});
      } else {
        const highest = await inboxFolderModel.findOne({tenantSlug}).sort({sortIndex: -1}).select("sortIndex").lean() as {sortIndex?: number} | null;
        const slug = await uniqueFolderSlugForTenant(tenantSlug, name);
        const created = await inboxFolderModel.create({
          tenantSlug,
          name,
          slug,
          sortIndex: (highest?.sortIndex ?? -1) + 1,
          createdByMemberId: requestingMemberId(req),
          parentId: parent ? folderId(parent) : null,
          ...(parent?.roleType ? inboxFolderAccessFor(inboxFolderRoleTypes(parent), parent.roleType) : await startingFolderAccess(requestedRoleType))
        });
        res.json({request: {messageType}, response: folderView(created, 0)});
      }
    }
  } catch (error) {
    errorDebugLog("Error creating inbox folder:", (error as Error).message);
    res.status(500).json({request: {messageType}, error: errorResponse(error)});
  }
}

export async function renameInboxFolder(req: Request, res: Response): Promise<void> {
  try {
    const name = trimmedFolderName(req.body?.name);
    if (!name) {
      res.status(400).json({request: {messageType}, error: "A folder name is required"});
    } else if (inboxFolderMovedToTrash(name)) {
      res.status(400).json({request: {messageType}, error: "A folder cannot be moved into Deleted by renaming"});
    } else if (!await visibleFolder(req, req.params.id)) {
      res.status(404).json({request: {messageType}, error: "Folder not found"});
    } else {
      const tenantSlug = defaultTenantSlug();
      const slug = await uniqueFolderSlugForTenant(tenantSlug, name, req.params.id);
      const updated = await inboxFolderModel.findOneAndUpdate(
        {_id: req.params.id, tenantSlug},
        {$set: {name, slug}},
        {new: true}
      ).lean() as InboxUserFolder | null;
      if (!updated) {
        res.status(404).json({request: {messageType}, error: "Folder not found"});
      } else {
        res.json({request: {messageType}, response: folderView(updated, 0)});
      }
    }
  } catch (error) {
    errorDebugLog("Error renaming inbox folder:", (error as Error).message);
    res.status(500).json({request: {messageType}, error: errorResponse(error)});
  }
}

export async function moveInboxFolder(req: Request, res: Response): Promise<void> {
  try {
    const tenantSlug = defaultTenantSlug();
    const requester = await inboxFolderRequester(req);
    const {folderRoleTypes} = requester;
    const parentId = isString(req.body?.parentId) && req.body.parentId ? req.body.parentId : null;
    const stored = (await inboxFolderModel.find({tenantSlug}).lean() as InboxUserFolder[]).map(folder => ({...folder, id: folderId(folder)}));
    const folder = stored.find(item => item.id === req.params.id);
    const parent = parentId ? stored.find(item => item.id === parentId) : null;
    const descendantIds = folder ? inboxFolderDescendantIds(folder.id, stored) : [];
    if (!folder || !inboxFolderVisibleToRoles(folder, folderRoleTypes)) {
      res.status(404).json({request: {messageType}, error: "Folder not found"});
    } else if (parentId && (!parent || !inboxFolderVisibleToRoles(parent, folderRoleTypes))) {
      res.status(404).json({request: {messageType}, error: "The folder to move it into was not found"});
    } else if (parentId === folder.id || descendantIds.includes(parentId)) {
      res.status(400).json({request: {messageType}, error: "A folder cannot be moved inside itself"});
    } else {
      requireVisibleFolderTree(folder.id, folderTreeNodes(stored), folderRoleTypes, "moved");
      if (parent?.roleType) {
        await requireReadableMail(tenantSlug, requester, [folder.id, ...descendantIds], "moved");
      }
      await inboxFolderModel.updateOne({_id: folder.id, tenantSlug}, {$set: {parentId}});
      if (parent?.roleType) {
        await inboxFolderModel.updateMany({_id: {$in: [folder.id, ...descendantIds]}, tenantSlug}, {$set: inboxFolderAccessFor(inboxFolderRoleTypes(parent), parent.roleType)});
      }
      debugLog(`moved folder ${folder.name} into ${parent?.name ?? "the top level"}`);
      const updated = await inboxFolderModel.findOne({_id: folder.id, tenantSlug}).lean() as InboxUserFolder;
      res.json({request: {messageType}, response: folderView(updated, 0)});
    }
  } catch (error) {
    folderChangeFailed(error, "moving", res);
  }
}

export async function setInboxFolderRole(req: Request, res: Response): Promise<void> {
  try {
    if (requireInboxConfigurationAdministrator(req, res)) {
      const tenantSlug = defaultTenantSlug();
      const roleTypes: string[] = isArray(req.body?.roleTypes) ? req.body.roleTypes.filter((roleType: unknown) => isString(roleType) && roleType) : [];
      const stored = (await inboxFolderModel.find({tenantSlug}).lean() as InboxUserFolder[]).map(folder => ({...folder, id: folderId(folder)}));
      const folder = stored.find(item => item.id === req.params.id);
      const parent = folder?.parentId ? stored.find(item => item.id === folder.parentId) : null;
      const descendants = folder ? stored.filter(item => inboxFolderDescendantIds(folder.id, stored).includes(item.id)) : [];
      const currentRoleTypes = inboxFolderRoleTypes(folder);
      const followsFolder = (item: InboxUserFolder): boolean => isEqual(sortBy(inboxFolderRoleTypes(item)), sortBy(currentRoleTypes));
      const otherRoleFolders = descendants.filter(item => !followsFolder(item) && difference(inboxFolderRoleTypes(item), roleTypes).length > 0);
      if (!isArray(req.body?.roleTypes) || roleTypes.length !== req.body.roleTypes.length) {
        res.status(400).json({request: {messageType}, error: "Choose which roles see this folder"});
      } else if (!folder) {
        res.status(404).json({request: {messageType}, error: "Folder not found"});
      } else if (parent?.roleType) {
        res.status(400).json({request: {messageType}, error: "This folder follows the folder it is in"});
      } else if (roleTypes.length > 0 && difference(roleTypes, [...await committeeRoleTypes(), ...currentRoleTypes]).length > 0) {
        res.status(400).json({request: {messageType}, error: "That role is not on the committee"});
      } else if (otherRoleFolders.length > 0) {
        res.status(409).json({request: {messageType}, error: `Folders inside it belong to another role: ${otherRoleFolders.map(item => item.name).join(", ")}`});
      } else {
        const ids = [folder.id, ...descendants.map(item => item.id)];
        await inboxFolderModel.updateMany({_id: {$in: ids}, tenantSlug}, {$set: inboxFolderAccessFor(roleTypes, folder.roleType)});
        debugLog(`folder ${folder.name} and ${ids.length - 1} folders inside it now visible to ${roleTypes.join(", ") || "everyone with mail access"}`);
        const updated = await inboxFolderModel.findOne({_id: folder.id, tenantSlug}).lean() as InboxUserFolder;
        res.json({request: {messageType}, response: folderView(updated, 0)});
      }
    }
  } catch (error) {
    errorDebugLog("Error changing who sees an inbox folder:", (error as Error).message);
    res.status(500).json({request: {messageType}, error: errorResponse(error)});
  }
}

export async function deleteInboxFolder(req: Request, res: Response): Promise<void> {
  try {
    const contents = isString(req.query.contents) ? req.query.contents : "";
    if (!values(InboxFolderDeleteContents).includes(contents as InboxFolderDeleteContents)) {
      res.status(400).json({request: {messageType}, error: "Choose whether mail stays in Inbox or moves to Deleted"});
    } else {
      const tenantSlug = defaultTenantSlug();
      const existing = await inboxFolderModel.findOne({_id: req.params.id, tenantSlug}).lean() as InboxUserFolder | null;
      if (!existing) {
        res.status(404).json({request: {messageType}, error: "Folder not found"});
      } else {
        await deleteFolderTree(tenantSlug, req.params.id, contents as InboxFolderDeleteContents, await inboxFolderRequester(req));
        res.json({request: {messageType}, response: {deleted: true, contents}});
      }
    }
  } catch (error) {
    folderChangeFailed(error, "deleting", res);
  }
}

export async function moveThreadsToUserFolder(req: Request, res: Response): Promise<void> {
  try {
    const {readableRoleTypes, sharedFolderIds} = await inboxFolderRequester(req);
    const body = req.body as InboxThreadMoveRequest;
    const threadIds = (body?.threadIds ?? []).filter(id => isString(id) && id);
    const userFolderId = body?.userFolderId ?? null;
    if (threadIds.length === 0) {
      res.status(400).json({request: {messageType}, error: "Select at least one conversation"});
    } else if (userFolderId && !await visibleFolder(req, userFolderId)) {
      res.status(404).json({request: {messageType}, error: "Folder not found"});
    } else {
      const filter = {
        _id: {$in: threadIds},
        tenantSlug: defaultTenantSlug(),
        $and: [{$or: [...readableThreadConditions(readableRoleTypes, sharedFolderIds), ...undoMoveConditions(req, userFolderId)]}],
        folder: {$nin: foldersExcludedFromInboxList()}
      };
      const matching = await inboxThreadModel.find(filter).select("userFolderId").lean() as InboxThread[];
      const results = await Promise.all(toPairs(groupBy(matching, thread => thread.userFolderId ?? "")).map(([fromFolderId, threads]) => {
        const movedFrom = movedFromFolder(req, fromFolderId || null);
        return inboxThreadModel.updateMany(
          {...filter, _id: {$in: threads.map(inboxThreadId)}},
          userFolderId ? {$set: {userFolderId, movedFrom}} : {$set: {movedFrom}, $unset: {userFolderId: 1}});
      }));
      res.json({
        request: {messageType},
        response: {matched: sumBy(results, result => result.matchedCount), modified: sumBy(results, result => result.modifiedCount)}
      });
    }
  } catch (error) {
    errorDebugLog("Error moving conversations to a folder:", (error as Error).message);
    res.status(500).json({request: {messageType}, error: errorResponse(error)});
  }
}
