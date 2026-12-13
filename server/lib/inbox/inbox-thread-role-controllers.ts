import { Request, Response } from "express";
import debug from "debug";
import { isString } from "es-toolkit/compat";
import { InboxFolderRoleCountsResponse, InboxThreadRoleChangeRequest } from "../../../projects/ngx-ramblers/src/app/models/inbox.model";
import { envConfig } from "../env-config/env-config";
import { createErrorDebugLog } from "../shared/error-debug-log";
import { errorResponse } from "../shared/error-response";
import { permittedInboxRoleTypes, requireInboxConfigurationAdministrator } from "./inbox-access";
import { changeThreadRole } from "./inbox-orphaned-threads";
import { folderRoleCounts, threadRoleFilter, threadRoleMatches, threadRolePreview } from "./inbox-thread-role";

const messageType = "inbox";
const debugLog = debug(envConfig.logNamespace(messageType));
debugLog.enabled = true;
const errorDebugLog = createErrorDebugLog(messageType);
const CHANGED_SINCE_PREVIEW = "These conversations have changed since you opened this. Close it and try again to see what will change now";
const NOTHING_SELECTED = "Choose the conversations, or a top-level folder, first";

async function respond(req: Request, res: Response, action: string, work: () => Promise<void>): Promise<void> {
  try {
    if (requireInboxConfigurationAdministrator(req, res)) {
      await work();
    }
  } catch (error) {
    errorDebugLog(`Error ${action}:`, (error as Error).message);
    res.status(500).json({request: {messageType}, error: errorResponse(error)});
  }
}

export async function listFolderRoleCounts(req: Request, res: Response): Promise<void> {
  await respond(req, res, "counting folder conversations by role", async () => {
    const response: InboxFolderRoleCountsResponse = {counts: await folderRoleCounts()};
    res.json({request: {messageType}, response});
  });
}

export async function previewThreadRoleChange(req: Request, res: Response): Promise<void> {
  await respond(req, res, "previewing a role change", async () => {
    const filter = await threadRoleFilter(req.body);
    if (filter) {
      res.json({request: {messageType}, response: await threadRolePreview(filter, await permittedInboxRoleTypes(req))});
    } else {
      res.status(400).json({request: {messageType}, error: NOTHING_SELECTED});
    }
  });
}

export async function runThreadRoleChange(req: Request, res: Response): Promise<void> {
  await respond(req, res, "changing the role conversations belong to", async () => {
    const request = req.body as InboxThreadRoleChangeRequest;
    const filter = await threadRoleFilter(request);
    const selected = filter ? await threadRoleMatches(filter) : null;
    if (selected && request?.targetRoleType && selected.version !== request.version) {
      res.status(409).json({request: {messageType}, error: CHANGED_SINCE_PREVIEW});
    } else if (selected && isString(request?.targetRoleType) && request.targetRoleType) {
      const response = await changeThreadRole({_id: {$in: selected.matches.map(match => match.id)}}, request.targetRoleType);
      debugLog(`${response.modified} conversations now belong to ${request.targetRoleType}`);
      res.json({request: {messageType}, response});
    } else {
      res.status(400).json({request: {messageType}, error: filter ? "Choose the role they should belong to" : NOTHING_SELECTED});
    }
  });
}
