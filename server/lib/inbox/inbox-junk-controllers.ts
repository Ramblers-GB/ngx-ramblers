import { Request, Response } from "express";
import debug from "debug";
import { isString, uniq, values } from "es-toolkit/compat";
import { createErrorDebugLog } from "../shared/error-debug-log";
import { envConfig } from "../env-config/env-config";
import { errorResponse } from "../shared/error-response";
import { inboxThread as inboxThreadModel } from "../mongo/models/inbox-thread";
import {
  InboxJunkSweepRequest,
  InboxMarkJunkRequest,
  InboxMarkJunkResult,
  InboxSenderDecision,
  InboxSenderRuleScope,
  InboxThread,
  InboxThreadFolder
} from "../../../projects/ngx-ramblers/src/app/models/inbox.model";
import { permittedInboxRoleTypes, privateInboxRoleTypes, requestingMemberId, requireJunkReader } from "./inbox-access";
import { defaultTenantSlug, siteInternalDomains, siteInternalEmails } from "./inbox-aliases";
import { rememberSenderDecision, senderRuleRefusal, senderRuleValue } from "./inbox-junk-filter";
import { junkSweepTargets, previewJunkSweep, runJunkSweep, undoJunkSweep } from "./inbox-junk-sweep";

const messageType = "inbox:junk";
const debugLog = debug(envConfig.logNamespace(messageType));
debugLog.enabled = true;
const errorDebugLog = createErrorDebugLog(messageType);

export async function rememberSenders(threads: InboxThread[], scope: InboxSenderRuleScope, decision: InboxSenderDecision, memberId: string | null): Promise<{remembered: string[]; refused: string[]}> {
  const [internalEmails, internalDomains] = await Promise.all([siteInternalEmails(), siteInternalDomains()]);
  const candidates = uniq(threads.map(thread => senderRuleValue(scope, thread.externalAddress?.email ?? "")))
    .map(value => ({value, refusal: senderRuleRefusal(scope, value, internalEmails, internalDomains)}));
  const remembered = candidates.filter(candidate => !candidate.refusal).map(candidate => candidate.value);
  await Promise.all(remembered.map(value => rememberSenderDecision(defaultTenantSlug(), scope, value, decision, memberId)));
  return {remembered, refused: candidates.filter(candidate => candidate.refusal).map(candidate => candidate.refusal)};
}

export async function markThreadsJunk(req: Request, res: Response): Promise<void> {
  try {
    const body = req.body as InboxMarkJunkRequest;
    const threadIds = (body?.threadIds ?? []).filter(id => isString(id) && id);
    const scope = values(InboxSenderRuleScope).includes(body?.scope) ? body.scope : null;
    if (threadIds.length === 0) {
      res.status(400).json({request: {messageType}, error: "Select at least one conversation"});
    } else if (!scope) {
      res.status(400).json({request: {messageType}, error: "Choose whether to remember the sender's address or their whole domain"});
    } else if (await requireJunkReader(req, res)) {
      const [allowedRoleTypes, privateRoleTypes] = await Promise.all([permittedInboxRoleTypes(req), privateInboxRoleTypes()]);
      const selectable = {
        _id: {$in: threadIds},
        tenantSlug: defaultTenantSlug(),
        roleType: {$in: allowedRoleTypes},
        folder: {$nin: [InboxThreadFolder.JUNK, InboxThreadFolder.DELETED, InboxThreadFolder.SENT, InboxThreadFolder.DRAFTS]}
      };
      const filter = {...selectable, roleType: {$in: allowedRoleTypes.filter(roleType => !privateRoleTypes.includes(roleType))}};
      const [threads, selectableCount] = await Promise.all([
        inboxThreadModel.find(filter).lean() as Promise<InboxThread[]>,
        inboxThreadModel.countDocuments(selectable)
      ]);
      const {remembered, refused} = await rememberSenders(threads, scope, InboxSenderDecision.JUNK, requestingMemberId(req));
      const update = await inboxThreadModel.updateMany(filter, {$set: {folder: InboxThreadFolder.JUNK, unread: false}, $unset: {userFolderId: 1}});
      const keptPrivate = selectableCount - threads.length;
      debugLog("moved %d conversations to junk, kept %d private, remembering %o, refused %o", update.modifiedCount, keptPrivate, remembered, refused);
      const response: InboxMarkJunkResult = {moved: update.modifiedCount, keptPrivate, remembered, refused};
      res.json({request: {messageType}, response});
    }
  } catch (error) {
    errorDebugLog("Error marking conversations as junk:", (error as Error).message);
    res.status(500).json({request: {messageType}, error: errorResponse(error)});
  }
}

async function withJunkSweep(req: Request, res: Response, description: string, action: () => Promise<unknown>): Promise<void> {
  try {
    if (await requireJunkReader(req, res)) {
      res.json({request: {messageType}, response: await action()});
    }
  } catch (error) {
    errorDebugLog(`Error ${description}:`, (error as Error).message);
    res.status(500).json({request: {messageType}, error: errorResponse(error)});
  }
}

export async function previewJunkSweepRequest(req: Request, res: Response): Promise<void> {
  await withJunkSweep(req, res, "previewing a junk sweep", () => previewJunkSweep(req, junkSweepTargets(req.body as InboxJunkSweepRequest)));
}

export async function runJunkSweepRequest(req: Request, res: Response): Promise<void> {
  await withJunkSweep(req, res, "running a junk sweep", async () => {
    const result = await runJunkSweep(req, junkSweepTargets(req.body as InboxJunkSweepRequest));
    debugLog("junk sweep %s moved %d conversations, kept %d private: %o", result.sweepId, result.total, result.keptPrivate, result.senders);
    return result;
  });
}

export async function undoJunkSweepRequest(req: Request, res: Response): Promise<void> {
  await withJunkSweep(req, res, "undoing a junk sweep", async () => {
    const result = await undoJunkSweep(req, req.params.id);
    debugLog("undid junk sweep %s, restoring %d conversations", req.params.id, result.restored);
    return result;
  });
}
