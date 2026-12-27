import { dateTimeNowAsValue } from "../../shared/dates";
import { validateViewAsPermissionChanges } from "../../auth/view-as-permission";
import debug from "debug";
import { isString, omit, pick } from "es-toolkit/compat";
import { Request, Response } from "express";
import { booleanOf } from "../../shared/string-utils";
import { envConfig } from "../../env-config/env-config";
import { member } from "../models/member";
import * as crudController from "./crud-controller";
import * as transforms from "./transforms";
import * as authConfig from "../../auth/auth-config";
import { DeleteDocumentsRequest, Member, MemberCookie } from "../../../../projects/ngx-ramblers/src/app/models/member.model";
import { ApiAction } from "../../../../projects/ngx-ramblers/src/app/models/api-response.model";
import { pluraliseWithCount } from "../../shared/string-utils";
import { auditSubscriptionChanges } from "./member-subscription-audit";
import { auditMemberFieldChanges } from "./member-field-audit";
import { writeBackFullOptOuts } from "../../salesforce/member-consent-writeback";
import { configuredSalesforce } from "../../salesforce/salesforce-config";
import { applyHeadOfficeSendingPermissionBounds } from "../../salesforce/salesforce-permissions";
import { bulkDeleteMembersCascade } from "./member-bulk-delete";
import { MailSubscription, MemberSubscriptionChange } from "../../../../projects/ngx-ramblers/src/app/models/mail.model";
import { withholdListsFromIgnoredMember } from "../../../../projects/ngx-ramblers/src/app/functions/mail-subscription-defaults";

const debugLog = debug(envConfig.logNamespace("member"));
debugLog.enabled = false;

function actingUser(req: Request): string {
  return (req as any).user?.memberId ?? "system";
}

const CONSENT_FIELDS: (keyof Member)[] = ["emailMarketingConsent"];

function normaliseConsentFields(member: Member): Member {
  CONSENT_FIELDS.forEach(field => {
    const value = member[field];
    if (isString(value)) {
      (member as any)[field] = booleanOf(value);
    }
  });
  return withholdListsFromIgnoredMember(member, dateTimeNowAsValue());
}

export function withStoredIgnoredReason(request: Member, prior: Member | undefined): Member {
  return request.teamEmailsIgnoredReason === undefined && prior?.teamEmailsIgnoredReason
    ? withholdListsFromIgnoredMember({...request, teamEmailsIgnoredReason: prior.teamEmailsIgnoredReason}, dateTimeNowAsValue())
    : request;
}

async function priorMembersById(members: Member[]): Promise<Map<string, Member>> {
  const ids = members.map(item => item.id).filter(Boolean);
  const existing = ids.length > 0 ? await member.find({_id: {$in: ids}}).exec() : [];
  return new Map(existing.map(doc => transforms.toObjectWithId(doc) as Member).map(prior => [prior.id, prior]));
}

function subscriptionsById(priorMembers: Map<string, Member>): Map<string, MailSubscription[]> {
  return new Map(Array.from(priorMembers).map(([id, priorMember]) => [id, priorMember?.mail?.subscriptions ?? []]));
}

async function teamEmailsLocksSendingPermissions(snapshotWrite: boolean): Promise<boolean> {
  if (snapshotWrite) {
    return false;
  } else {
    const salesforceConfig = await configuredSalesforce();
    return booleanOf(salesforceConfig?.enabled);
  }
}

const controller = crudController.create<Member>(member);

export async function findById(req: Request, res: Response): Promise<void> {
  const id = req.params.id;
  if ((req.user as MemberCookie)?.memberId === id) {
    try {
      const ownRecord = await member.findById(id).select("+emailSignatures").lean().exec();
      if (ownRecord) {
        res.status(200).json({action: ApiAction.QUERY, response: transforms.toObjectWithId(ownRecord)});
      } else {
        res.status(404).json({message: "Member not found", request: id});
      }
    } catch (error) {
      debugLog("findById: own member record query failed:", error);
      res.status(500).json({message: "Member query failed", request: id, error: transforms.parseError(error)});
    }
  } else {
    await controller.findById(req, res);
  }
}

export async function all(req: Request, res: Response): Promise<void> {
  const query = req.query as {limit?: string | string[]};
  if (query.limit === "0") {
    delete query.limit;
  }
  await controller.all(req, res);
}

export async function deleteOne(req: Request, res: Response) {
  const id: string = req.params.id;
  try {
    const result = await bulkDeleteMembersCascade([id], actingUser(req));
    res.status(200).json({action: ApiAction.DELETE, response: result.deletionResponses[0] ?? {id, deleted: false}});
  } catch (error) {
    debugLog("deleteOne: member delete failed:", error);
    res.status(500).json({message: "Delete of member failed", error: transforms.parseError(error)});
  }
}

export async function deleteAll(req: Request, res: Response) {
  const deleteDocumentsRequest: DeleteDocumentsRequest = req.body;
  const message = "Deletion of " + pluraliseWithCount(deleteDocumentsRequest?.ids?.length ?? 0, "member");
  try {
    const result = await bulkDeleteMembersCascade(deleteDocumentsRequest?.ids ?? [], actingUser(req));
    res.status(200).json({action: message, response: result.deletionResponses});
  } catch (error) {
    debugLog("deleteAll:", message, "error:", error);
    res.status(500).json({message, request: message, error: transforms.parseError(error)});
  }
}

export function withoutEmailSignatures(member: Member): Member {
  return omit(member, ["emailSignatures"]) as Member;
}

export async function createOrUpdateAll(req: Request, res: Response) {
  const members: Member[] = req.body.map(withoutEmailSignatures);
  const message = `Create or update of ${pluraliseWithCount(members.length, "member")}`;
  try {
    const priorMembers = await priorMembersById(members);
    await validateViewAsPermissionChanges(req, priorMembers, members);
    const priorById = subscriptionsById(priorMembers);
    const lockSendingPermissions = await teamEmailsLocksSendingPermissions(false);
    const createOrUpdatedMembers = await Promise.all(members.map(async member => {
      const hashedMember: Member = applyHeadOfficeSendingPermissionBounds(
        withStoredIgnoredReason(normaliseConsentFields(await updateHashValue(member)), priorMembers.get(member.id)),
        priorMembers.get(member.id),
        lockSendingPermissions);
      return member.id
        ? controller.updateDocument({body: hashedMember})
        : controller.createDocument({body: hashedMember});
    }));
    const subscriptionChanges: MemberSubscriptionChange[] = createOrUpdatedMembers.map((saved, index) => ({
      memberId: saved.id,
      prior: priorById.get(members[index].id),
      next: saved.mail?.subscriptions
    }));
    await auditSubscriptionChanges(subscriptionChanges, actingUser(req));
    await auditMemberFieldChanges(createOrUpdatedMembers.map(saved => ({
      memberId: saved.id,
      prior: priorMembers.get(saved.id),
      next: saved
    })), actingUser(req));
    await writeBackFullOptOuts(createOrUpdatedMembers, priorById, actingUser(req));
    debugLog("createOrUpdateAll:for:", message, "returning:", createOrUpdatedMembers);
    res.status(200).json({
      action: ApiAction.UPSERT,
      message,
      response: createOrUpdatedMembers
    });
  } catch (error) {
    debugLog("createOrUpdateAll:error:", message, error);
    res.status(error.status || 500).json({
      action: ApiAction.UPSERT,
      message,
      request: message,
      error: transforms.parseError(error)
    });
  }
}

async function updateHashValue(member: Member) {
  const password = member.password;
  if (password && password.length < 60) {
    const hash = await authConfig.hashValue(member.password);
    debugLog("non-encrypted password found:", password, "- encrypted to:", hash);
    member.password = hash;
    return member;
  } else {
    return member;
  }
}

function uploadSessionIdFrom(req: Request): string | null {
  const value = req.query?.uploadSessionId;
  return isString(value) && value.length > 0 ? value : null;
}

export async function update(req: Request, res: Response) {
  const requested: Member = normaliseConsentFields(await updateHashValue({...withoutEmailSignatures(req.body), id: req.params.id}));
  try {
    const priorMembers = await priorMembersById([requested]);
    const updatedRequest: Member = withStoredIgnoredReason(requested, priorMembers.get(requested.id));
    await validateViewAsPermissionChanges(req, priorMembers, [updatedRequest]);
    const priorById = subscriptionsById(priorMembers);
    const boundedRequest = applyHeadOfficeSendingPermissionBounds(
      updatedRequest,
      priorMembers.get(updatedRequest.id),
      await teamEmailsLocksSendingPermissions(!!uploadSessionIdFrom(req)));
    const response = await controller.updateDocument({body: boundedRequest});
    await auditSubscriptionChanges([{
      memberId: response.id,
      prior: priorById.get(updatedRequest.id),
      next: response.mail?.subscriptions
    }], actingUser(req));
    if (!uploadSessionIdFrom(req)) {
      await auditMemberFieldChanges([{
        memberId: response.id,
        prior: priorMembers.get(updatedRequest.id),
        next: response
      }], actingUser(req));
    }
    await writeBackFullOptOuts([response], priorById, actingUser(req));
    res.status(200).json({action: ApiAction.UPDATE, response});
  } catch (error) {
    res.status(error.status || 500).json({message: "Update of member failed", error: transforms.parseError(error)});
  }
}

export async function create(req: Request, res: Response) {
  const updatedRequest: Member = normaliseConsentFields(await updateHashValue(req.body));
  try {
    await validateViewAsPermissionChanges(req, new Map(), [updatedRequest]);
    const boundedRequest = applyHeadOfficeSendingPermissionBounds(
      updatedRequest,
      undefined,
      await teamEmailsLocksSendingPermissions(!!uploadSessionIdFrom(req)));
    const response = await controller.createDocument({body: boundedRequest});
    await auditSubscriptionChanges([{
      memberId: response.id,
      prior: undefined,
      next: response.mail?.subscriptions
    }], actingUser(req));
    if (!uploadSessionIdFrom(req)) {
      await auditMemberFieldChanges([{memberId: response.id, prior: undefined, next: response}], actingUser(req));
    }
    res.status(201).json({action: ApiAction.CREATE, response});
  } catch (error) {
    res.status(error.status || 500).json({message: "Creation of member failed", error: transforms.parseError(error)});
  }
}

export function updateEmailSubscription(req: Request, res: Response) {
  const {criteria, document} = transforms.criteriaAndDocument({...req, body: {...pick(req.body, ["mailchimpLists"]), id: req.params.id}});
  debugLog("updateEmailSubscription:", req.body, "conditions:", criteria, "request document:", document);
  member.findOneAndUpdate(criteria, document, {new: true})
    .then(result => {
      debugLog("update result:", result, "request document:", document);
      res.status(200).json({
        body: req.body,
        document,
        action: ApiAction.UPDATE,
        response: result
      });
    })
    .catch(error => {
      res.status(500).json({
        message: "Update of member failed",
        request: document,
        error: transforms.parseError(error)
      });
    });
}


function findByConditions(conditions: any, fields: any, res: Response, req: Request) {
  debugLog("findByConditions - conditions:", conditions, "fields:", fields);
  member.findOne(conditions, fields)
    .then(member => {
      if (member) {
        res.status(200).json({
          action: ApiAction.QUERY,
          response: fields ? member : transforms.toObjectWithId(member)
        });
      } else {
        res.status(404).json({
          error: "member not found",
          request: conditions
        });
      }
    })
    .catch(error => {
      res.status(500).json({
        message: "member query failed",
        request: req.params.id,
        error: transforms.parseError(error)
      });
    });
}

export function findByPasswordResetId(req: Request, res: Response) {
  debugLog("find - password-reset-id:", req.params.id);
  const conditions = {passwordResetId: req.params.id};
  findByConditions(conditions, "userName", res, req);
}

export function findOne(req: Request, res: Response) {
  const raw = req.query?.criteria;
  const criteria = isString(raw) ? JSON.parse(raw) : req.query;
  debugLog("find - by conditions", req.query, "criteria:", criteria);
  findByConditions(criteria, undefined, res, req);
}
