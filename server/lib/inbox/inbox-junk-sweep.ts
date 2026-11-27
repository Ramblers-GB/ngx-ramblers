import mongoose from "mongoose";
import { Request } from "express";
import { isArray, isString, sortBy, values } from "es-toolkit/compat";
import { emailDomain, normaliseEmail } from "../../../projects/ngx-ramblers/src/app/functions/strings";
import {
  InboxJunkSweepCandidate,
  InboxJunkSweepMatch,
  InboxJunkSweepPreview,
  InboxJunkSweepRequest,
  InboxJunkSweepResult,
  InboxJunkSweepSenderCount,
  InboxJunkSweepUndoResult,
  InboxMessage,
  InboxMessageDirection,
  InboxSenderDecision,
  InboxSenderRule,
  InboxSenderRuleScope,
  InboxSenderRuleTarget,
  InboxThread,
  InboxThreadFolder,
  InboxUserFolder
} from "../../../projects/ngx-ramblers/src/app/models/inbox.model";
import { inboxThread as inboxThreadModel } from "../mongo/models/inbox-thread";
import { inboxMessage as inboxMessageModel } from "../mongo/models/inbox-message";
import { inboxSenderRule } from "../mongo/models/inbox-sender-rule";
import { inboxFolder } from "../mongo/models/inbox-folder";
import { member } from "../mongo/models/member";
import { dateTimeNow } from "../shared/dates";
import { defaultTenantSlug } from "./inbox-aliases";
import { permittedInboxRoleTypes, privateInboxRoleTypes, requestingMemberId } from "./inbox-access";
import { domainWithParents } from "./inbox-junk-filter";
import { exactEmailRegex } from "./inbox-address-search";

export const JUNK_SWEEP_EXCLUDED_FOLDERS = [InboxThreadFolder.JUNK, InboxThreadFolder.DELETED, InboxThreadFolder.SENT, InboxThreadFolder.DRAFTS];

interface JunkSweepPlan {
  movable: InboxJunkSweepMatch[];
  keptPrivate: number;
}

export function junkSweepTargets(request: InboxJunkSweepRequest | null | undefined): InboxSenderRuleTarget[] | null {
  if (!isArray(request?.targets)) {
    return null;
  } else {
    return request.targets
      .filter(target => values(InboxSenderRuleScope).includes(target?.scope) && isString(target?.value) && target.value.trim().length > 0)
      .map(target => ({scope: target.scope, value: target.value.trim().toLowerCase()}));
  }
}

export function junkSweepRuleFor(email: string, addressRules: Set<string>, domainRules: Set<string>, notJunkAddresses: Set<string>): InboxSenderRuleTarget | null {
  if (!email || notJunkAddresses.has(email)) {
    return null;
  } else if (addressRules.has(email)) {
    return {scope: InboxSenderRuleScope.ADDRESS, value: email};
  } else {
    const domain = domainWithParents(emailDomain(email)).find(candidate => domainRules.has(candidate));
    return domain ? {scope: InboxSenderRuleScope.DOMAIN, value: domain} : null;
  }
}

export function junkSweepMatches(candidates: InboxJunkSweepCandidate[], rules: InboxSenderRule[], targets: InboxSenderRuleTarget[] | null): InboxJunkSweepMatch[] {
  const junkRules = rules.filter(rule => rule.decision === InboxSenderDecision.JUNK
    && (!targets || targets.some(target => target.scope === rule.scope && target.value === rule.value)));
  const valuesFor = (scope: InboxSenderRuleScope, decisionRules: InboxSenderRule[]) => new Set(decisionRules.filter(rule => rule.scope === scope).map(rule => rule.value));
  const addressRules = valuesFor(InboxSenderRuleScope.ADDRESS, junkRules);
  const domainRules = valuesFor(InboxSenderRuleScope.DOMAIN, junkRules);
  const notJunkAddresses = valuesFor(InboxSenderRuleScope.ADDRESS, rules.filter(rule => rule.decision === InboxSenderDecision.NOT_JUNK));
  return candidates
    .map(candidate => ({...candidate, rule: junkSweepRuleFor(candidate.email, addressRules, domainRules, notJunkAddresses)}))
    .filter(match => match.rule !== null);
}

export function junkSweepEligible(matches: InboxJunkSweepMatch[], correspondents: Set<string>): InboxJunkSweepMatch[] {
  return matches.filter(match => match.rule.scope === InboxSenderRuleScope.ADDRESS || !correspondents.has(match.email));
}

export function junkSweepSenderCounts(matches: InboxJunkSweepMatch[]): InboxJunkSweepSenderCount[] {
  const counts = matches.reduce((grouped, match) => {
    const key = `${match.rule.scope}:${match.rule.value}`;
    const existing = grouped.get(key);
    grouped.set(key, {...match.rule, count: (existing?.count ?? 0) + 1});
    return grouped;
  }, new Map<string, InboxJunkSweepSenderCount>());
  return sortBy(Array.from(counts.values()), [count => -count.count, count => count.value]);
}

export function knownCorrespondents(candidates: string[], storedEmails: string[]): Set<string> {
  return new Set(storedEmails.map(email => normaliseEmail(email ?? "")).filter(email => candidates.includes(email)));
}

async function correspondentEmails(emails: string[]): Promise<Set<string>> {
  const unique = [...new Set(emails)];
  if (unique.length === 0) {
    return new Set();
  } else {
    const patterns = {$in: unique.map(email => exactEmailRegex(email))};
    const [members, written] = await Promise.all([
      member.find({email: patterns}, {email: 1}).lean() as Promise<{email?: string}[]>,
      inboxMessageModel.find({direction: InboxMessageDirection.OUTBOUND, $or: [{"to.email": patterns}, {"cc.email": patterns}]}, {to: 1, cc: 1}).lean() as Promise<InboxMessage[]>
    ]);
    return knownCorrespondents(unique, [
      ...members.map(found => found.email ?? ""),
      ...written.flatMap(message => [...(message.to ?? []), ...(message.cc ?? [])].map(address => address.email))
    ]);
  }
}

async function junkSweepPlan(req: Request, targets: InboxSenderRuleTarget[] | null): Promise<JunkSweepPlan> {
  const tenantSlug = defaultTenantSlug();
  const [allowedRoleTypes, privateRoleTypes, rules] = await Promise.all([
    permittedInboxRoleTypes(req),
    privateInboxRoleTypes(),
    inboxSenderRule.find({tenantSlug}).lean() as Promise<InboxSenderRule[]>
  ]);
  if (!rules.some(rule => rule.decision === InboxSenderDecision.JUNK)) {
    return {movable: [], keptPrivate: 0};
  } else {
    const threads = await inboxThreadModel.find(
      {tenantSlug, roleType: {$in: allowedRoleTypes}, folder: {$nin: JUNK_SWEEP_EXCLUDED_FOLDERS}},
      {roleType: 1, externalAddress: 1, folder: 1, userFolderId: 1, unread: 1}
    ).lean() as InboxThread[];
    const candidates: InboxJunkSweepCandidate[] = threads.map(thread => ({
      threadId: String(thread["_id"]),
      roleType: thread.roleType,
      email: normaliseEmail(thread.externalAddress?.email ?? ""),
      folder: thread.folder ?? InboxThreadFolder.INBOX,
      userFolderId: thread.userFolderId ?? null,
      unread: Boolean(thread.unread)
    }));
    const matches = junkSweepMatches(candidates, rules, targets);
    const correspondents = await correspondentEmails(matches.filter(match => match.rule.scope === InboxSenderRuleScope.DOMAIN).map(match => match.email));
    const eligible = junkSweepEligible(matches, correspondents);
    const movable = eligible.filter(match => !privateRoleTypes.includes(match.roleType));
    return {movable, keptPrivate: eligible.length - movable.length};
  }
}

export async function previewJunkSweep(req: Request, targets: InboxSenderRuleTarget[] | null): Promise<InboxJunkSweepPreview> {
  const plan = await junkSweepPlan(req, targets);
  return {total: plan.movable.length, senders: junkSweepSenderCounts(plan.movable), keptPrivate: plan.keptPrivate};
}

export async function runJunkSweep(req: Request, targets: InboxSenderRuleTarget[] | null): Promise<InboxJunkSweepResult> {
  const plan = await junkSweepPlan(req, targets);
  const sweptAt = dateTimeNow().toMillis();
  const sweepId = plan.movable.length > 0 ? new mongoose.Types.ObjectId().toHexString() : null;
  const sweptByMemberId = requestingMemberId(req);
  const operations = plan.movable.map(match => ({
    updateOne: {
      filter: {_id: match.threadId, tenantSlug: defaultTenantSlug(), folder: {$nin: JUNK_SWEEP_EXCLUDED_FOLDERS}},
      update: {
        $set: {
          folder: InboxThreadFolder.JUNK,
          unread: false,
          junkSweep: {id: sweepId, sweptAt, sweptByMemberId, previousFolder: match.folder, previousUserFolderId: match.userFolderId, previousUnread: match.unread}
        },
        $unset: {userFolderId: 1 as const}
      }
    }
  }));
  const result = operations.length > 0 ? await inboxThreadModel.bulkWrite(operations) : null;
  return {sweepId, sweptAt, total: result?.modifiedCount ?? 0, senders: junkSweepSenderCounts(plan.movable), keptPrivate: plan.keptPrivate};
}

export async function undoJunkSweep(req: Request, sweepId: string): Promise<InboxJunkSweepUndoResult> {
  const tenantSlug = defaultTenantSlug();
  const allowedRoleTypes = await permittedInboxRoleTypes(req);
  const threads = await inboxThreadModel.find({tenantSlug, folder: InboxThreadFolder.JUNK, "junkSweep.id": sweepId, roleType: {$in: allowedRoleTypes}}).lean() as InboxThread[];
  const previousFolderIds = [...new Set(threads.map(thread => thread.junkSweep?.previousUserFolderId).filter(folderId => Boolean(folderId)))];
  const existingFolders = previousFolderIds.length > 0
    ? await inboxFolder.find({tenantSlug, _id: {$in: previousFolderIds}}, {_id: 1}).lean() as InboxUserFolder[]
    : [];
  const existingFolderIds = new Set(existingFolders.map(folder => String(folder["_id"])));
  const operations = threads.map(thread => {
    const previousUserFolderId = thread.junkSweep?.previousUserFolderId ?? null;
    return {
      updateOne: {
        filter: {_id: thread["_id"], tenantSlug, folder: InboxThreadFolder.JUNK, "junkSweep.id": sweepId},
        update: {
          $set: {
            folder: thread.junkSweep?.previousFolder ?? InboxThreadFolder.INBOX,
            unread: Boolean(thread.junkSweep?.previousUnread),
            userFolderId: previousUserFolderId && existingFolderIds.has(previousUserFolderId) ? previousUserFolderId : null
          },
          $unset: {junkSweep: 1 as const}
        }
      }
    };
  });
  const result = operations.length > 0 ? await inboxThreadModel.bulkWrite(operations) : null;
  return {restored: result?.modifiedCount ?? 0};
}
