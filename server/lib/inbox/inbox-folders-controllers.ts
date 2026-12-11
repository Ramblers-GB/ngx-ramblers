import { Request, Response } from "express";
import debug from "debug";
import { isString, values } from "es-toolkit/compat";
import { createErrorDebugLog } from "../shared/error-debug-log";
import { envConfig } from "../env-config/env-config";
import { errorResponse } from "../shared/error-response";
import { inboxFolder as inboxFolderModel } from "../mongo/models/inbox-folder";
import { inboxThread as inboxThreadModel } from "../mongo/models/inbox-thread";
import {
  foldersExcludedFromInboxList,
  InboxFolderDeleteContents,
  InboxThreadMoveRequest,
  InboxUserFolder,
  InboxUserFoldersResponse,
  InboxUserFolderView
} from "../../../projects/ngx-ramblers/src/app/models/inbox.model";
import { inboxFolderSlug, inboxFolderMovedToTrash, uniqueInboxFolderSlug } from "../../../projects/ngx-ramblers/src/app/functions/inbox-thread";
import { inboxFolderDescendantIds, inboxFolderVisibleToRoles } from "../../../projects/ngx-ramblers/src/app/functions/inbox-folder-tree";
import { committeeRoleTypes, permittedInboxRoleTypes, requestingMemberId, requireInboxConfigurationAdministrator } from "./inbox-access";
import { defaultTenantSlug } from "./inbox-aliases";
import { conversationCount, unreadConditionForMember } from "./inbox-unread-counts";
import { deleteFolderTree, InboxFolderTreeNotPermittedError } from "./inbox-folder-store";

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
    roleType: folder.roleType ?? null
  };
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
    const allowedRoleTypes = await permittedInboxRoleTypes(req);
    const folders = (await inboxFolderModel.find({tenantSlug: defaultTenantSlug()}).sort({sortIndex: 1, name: 1}).lean() as InboxUserFolder[])
      .filter(folder => !inboxFolderMovedToTrash(folder.name) && inboxFolderVisibleToRoles(folder, allowedRoleTypes));
    const memberId = requestingMemberId(req);
    const views = await Promise.all(folders.map(async folder => {
      const unreadCount = allowedRoleTypes.length === 0
        ? 0
        : await conversationCount({
          tenantSlug: defaultTenantSlug(),
          roleType: {$in: allowedRoleTypes},
          folder: {$nin: foldersExcludedFromInboxList()},
          userFolderId: folderId(folder),
          ...unreadConditionForMember(memberId)
        });
      return folderView(folder, unreadCount);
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
      const parent = parentId ? await inboxFolderModel.findOne({_id: parentId, tenantSlug}).lean() as InboxUserFolder | null : null;
      const requestedRoleType = isString(req.body?.roleType) && req.body.roleType ? req.body.roleType : null;
      const allowedRoleTypes = parent?.roleType || requestedRoleType ? await permittedInboxRoleTypes(req) : [];
      if (parentId && (!parent || !inboxFolderVisibleToRoles(parent, allowedRoleTypes))) {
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
          roleType: parent?.roleType ?? requestedRoleType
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
    const allowedRoleTypes = await permittedInboxRoleTypes(req);
    const parentId = isString(req.body?.parentId) && req.body.parentId ? req.body.parentId : null;
    const stored = (await inboxFolderModel.find({tenantSlug}).lean() as InboxUserFolder[]).map(folder => ({...folder, id: folderId(folder)}));
    const folder = stored.find(item => item.id === req.params.id);
    const parent = parentId ? stored.find(item => item.id === parentId) : null;
    const descendantIds = folder ? inboxFolderDescendantIds(folder.id, stored) : [];
    if (!folder || !inboxFolderVisibleToRoles(folder, allowedRoleTypes)) {
      res.status(404).json({request: {messageType}, error: "Folder not found"});
    } else if (parentId && (!parent || !inboxFolderVisibleToRoles(parent, allowedRoleTypes))) {
      res.status(404).json({request: {messageType}, error: "The folder to move it into was not found"});
    } else if (parentId === folder.id || descendantIds.includes(parentId)) {
      res.status(400).json({request: {messageType}, error: "A folder cannot be moved inside itself"});
    } else {
      await inboxFolderModel.updateOne({_id: folder.id, tenantSlug}, {$set: {parentId}});
      if (parent?.roleType) {
        await inboxFolderModel.updateMany({_id: {$in: [folder.id, ...descendantIds]}, tenantSlug}, {$set: {roleType: parent.roleType}});
      }
      debugLog(`moved folder ${folder.name} into ${parent?.name ?? "the top level"}`);
      const updated = await inboxFolderModel.findOne({_id: folder.id, tenantSlug}).lean() as InboxUserFolder;
      res.json({request: {messageType}, response: folderView(updated, 0)});
    }
  } catch (error) {
    errorDebugLog("Error moving inbox folder:", (error as Error).message);
    res.status(500).json({request: {messageType}, error: errorResponse(error)});
  }
}

export async function setInboxFolderRole(req: Request, res: Response): Promise<void> {
  try {
    if (requireInboxConfigurationAdministrator(req, res)) {
      const tenantSlug = defaultTenantSlug();
      const roleType = isString(req.body?.roleType) && req.body.roleType ? req.body.roleType : null;
      const stored = (await inboxFolderModel.find({tenantSlug}).lean() as InboxUserFolder[]).map(folder => ({...folder, id: folderId(folder)}));
      const folder = stored.find(item => item.id === req.params.id);
      const parent = folder?.parentId ? stored.find(item => item.id === folder.parentId) : null;
      const descendants = folder ? stored.filter(item => inboxFolderDescendantIds(folder.id, stored).includes(item.id)) : [];
      const otherRoleFolders = descendants.filter(item => item.roleType && item.roleType !== folder?.roleType && item.roleType !== roleType);
      if (!folder) {
        res.status(404).json({request: {messageType}, error: "Folder not found"});
      } else if (parent?.roleType) {
        res.status(400).json({request: {messageType}, error: "This folder follows the folder it is in"});
      } else if (roleType && !(await committeeRoleTypes()).includes(roleType)) {
        res.status(400).json({request: {messageType}, error: "That role is not on the committee"});
      } else if (otherRoleFolders.length > 0) {
        res.status(409).json({request: {messageType}, error: `Folders inside it belong to another role: ${otherRoleFolders.map(item => item.name).join(", ")}`});
      } else {
        const ids = [folder.id, ...descendants.map(item => item.id)];
        await inboxFolderModel.updateMany({_id: {$in: ids}, tenantSlug}, {$set: {roleType}});
        debugLog(`folder ${folder.name} and ${ids.length - 1} folders inside it now visible to ${roleType ?? "everyone with mail access"}`);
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
        await deleteFolderTree(tenantSlug, req.params.id, contents as InboxFolderDeleteContents, await permittedInboxRoleTypes(req));
        res.json({request: {messageType}, response: {deleted: true, contents}});
      }
    }
  } catch (error) {
    if (error instanceof InboxFolderTreeNotPermittedError) {
      res.status(403).json({request: {messageType}, error: error.message});
    } else {
      errorDebugLog("Error deleting inbox folder:", (error as Error).message);
      res.status(500).json({request: {messageType}, error: errorResponse(error)});
    }
  }
}

export async function moveThreadsToUserFolder(req: Request, res: Response): Promise<void> {
  try {
    const allowedRoleTypes = await permittedInboxRoleTypes(req);
    const body = req.body as InboxThreadMoveRequest;
    const threadIds = (body?.threadIds ?? []).filter(id => isString(id) && id);
    const userFolderId = body?.userFolderId ?? null;
    if (threadIds.length === 0) {
      res.status(400).json({request: {messageType}, error: "Select at least one conversation"});
    } else if (userFolderId && !(await inboxFolderModel.exists({_id: userFolderId, tenantSlug: defaultTenantSlug()}))) {
      res.status(404).json({request: {messageType}, error: "Folder not found"});
    } else {
      const filter = {
        _id: {$in: threadIds},
        tenantSlug: defaultTenantSlug(),
        roleType: {$in: allowedRoleTypes},
        folder: {$nin: foldersExcludedFromInboxList()}
      };
      const update = userFolderId
        ? {$set: {userFolderId}}
        : {$unset: {userFolderId: 1}};
      const result = await inboxThreadModel.updateMany(filter, update);
      res.json({
        request: {messageType},
        response: {matched: result.matchedCount, modified: result.modifiedCount}
      });
    }
  } catch (error) {
    errorDebugLog("Error moving conversations to a folder:", (error as Error).message);
    res.status(500).json({request: {messageType}, error: errorResponse(error)});
  }
}
