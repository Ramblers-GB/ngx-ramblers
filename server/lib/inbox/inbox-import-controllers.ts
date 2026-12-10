import { Request, Response } from "express";
import { isArray, isNumber, isString } from "es-toolkit/compat";
import { createErrorDebugLog } from "../shared/error-debug-log";
import { errorResponse } from "../shared/error-response";
import { inboxImport as inboxImportModel } from "../mongo/models/inbox-import";
import {
  InboxImport,
  InboxImportRequest,
  InboxImportsResponse,
  InboxImportStartRequest,
  INBOX_IMPORT_DEFAULT_PORT
} from "../../../projects/ngx-ramblers/src/app/models/inbox-import.model";
import { permittedInboxRoleTypes, requestingMemberId } from "./inbox-access";
import { defaultTenantSlug } from "./inbox-aliases";
import { detectInboxImportHost } from "./inbox-import-host-detection";
import { createInboxImport, inboxImportView, rehearseInboxImport, removeInboxImport, startInboxImport, stopInboxImport } from "./inbox-import-runner";

const messageType = "inbox-import";
const errorDebugLog = createErrorDebugLog(messageType);

function validRequest(body: Partial<InboxImportRequest>): string | null {
  if (!isString(body?.roleType) || !body.roleType) {
    return "Choose the committee role to import into";
  } else if (!isString(body.host) || !body.host.trim()) {
    return "Enter the old mail server name";
  } else if (!isString(body.username) || !body.username.trim()) {
    return "Enter the old mailbox username";
  } else if (!isString(body.password) || !body.password) {
    return "Enter the old mailbox password";
  } else {
    return null;
  }
}

async function permittedImport(req: Request): Promise<InboxImport | null> {
  const allowedRoleTypes = await permittedInboxRoleTypes(req);
  const found = await inboxImportModel.findOne({_id: req.params.id, tenantSlug: defaultTenantSlug()}).lean() as unknown as InboxImport | null;
  return found && allowedRoleTypes.includes(found.roleType) ? found : null;
}

async function respondWith(req: Request, res: Response, action: (found: InboxImport) => Promise<InboxImport | null>): Promise<void> {
  try {
    const found = await permittedImport(req);
    if (!found) {
      res.status(404).json({request: {messageType}, error: "Import not found"});
    } else {
      const result = await action(found);
      const latest = result ?? await inboxImportModel.findById(req.params.id).lean() as unknown as InboxImport;
      res.json({request: {messageType}, response: inboxImportView(latest)});
    }
  } catch (error) {
    errorDebugLog(`inbox import ${req.params.id} failed:`, (error as Error).message);
    res.status(400).json({request: {messageType}, error: errorResponse(error)});
  }
}

export async function listInboxImports(req: Request, res: Response): Promise<void> {
  try {
    const allowedRoleTypes = await permittedInboxRoleTypes(req);
    const imports = await inboxImportModel.find({tenantSlug: defaultTenantSlug(), roleType: {$in: allowedRoleTypes}}).sort({createdAt: -1}).lean() as unknown as InboxImport[];
    const response: InboxImportsResponse = {imports: imports.map(inboxImportView)};
    res.json({request: {messageType}, response});
  } catch (error) {
    errorDebugLog("Error listing inbox imports:", (error as Error).message);
    res.status(500).json({request: {messageType}, error: errorResponse(error)});
  }
}

export async function readInboxImport(req: Request, res: Response): Promise<void> {
  await respondWith(req, res, async found => found);
}

export async function createInboxImportRequest(req: Request, res: Response): Promise<void> {
  try {
    const body = req.body as Partial<InboxImportRequest>;
    const problem = validRequest(body);
    const allowedRoleTypes = await permittedInboxRoleTypes(req);
    if (problem) {
      res.status(400).json({request: {messageType}, error: problem});
    } else if (!allowedRoleTypes.includes(body.roleType)) {
      res.status(403).json({request: {messageType}, error: "You do not have access to that role's mail"});
    } else {
      const created = await createInboxImport({
        roleType: body.roleType,
        host: body.host,
        port: isNumber(body.port) && body.port > 0 ? body.port : INBOX_IMPORT_DEFAULT_PORT,
        secure: body.secure !== false,
        username: body.username,
        password: body.password
      }, requestingMemberId(req));
      res.json({request: {messageType}, response: created});
    }
  } catch (error) {
    errorDebugLog("Error creating inbox import:", (error as Error).message);
    res.status(500).json({request: {messageType}, error: errorResponse(error)});
  }
}

export async function rehearseInboxImportRequest(req: Request, res: Response): Promise<void> {
  await respondWith(req, res, async () => {
    void rehearseInboxImport(req.params.id, isString(req.body?.password) ? req.body.password : null, isArray(req.body?.folders) ? req.body.folders : []);
    return null;
  });
}

export async function startInboxImportRequest(req: Request, res: Response): Promise<void> {
  const body = req.body as Partial<InboxImportStartRequest>;
  await respondWith(req, res, async () => startInboxImport(req.params.id, body?.folders ?? [], isString(body?.password) ? body.password : null, isString(body?.destinationFolderId) && body.destinationFolderId ? body.destinationFolderId : null));
}

export async function stopInboxImportRequest(req: Request, res: Response): Promise<void> {
  await respondWith(req, res, async () => stopInboxImport(req.params.id));
}

export async function removeInboxImportRequest(req: Request, res: Response): Promise<void> {
  await respondWith(req, res, async () => removeInboxImport(req.params.id));
}

export async function detectInboxImportHostRequest(req: Request, res: Response): Promise<void> {
  try {
    const allowedRoleTypes = await permittedInboxRoleTypes(req);
    const domain = req.query.domain;
    if (allowedRoleTypes.length === 0) {
      res.status(403).json({request: {messageType}, error: "You do not have access to any committee role's mail"});
    } else if (!isString(domain) || !domain.trim()) {
      res.status(400).json({request: {messageType}, error: "Enter the old email address"});
    } else {
      res.json({request: {messageType}, response: await detectInboxImportHost(domain)});
    }
  } catch (error) {
    errorDebugLog("Error detecting inbox import host:", (error as Error).message);
    res.status(500).json({request: {messageType}, error: errorResponse(error)});
  }
}
