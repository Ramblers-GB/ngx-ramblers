import { createHash } from "crypto";
import { isArray, isString } from "es-toolkit/compat";
import { CommitteeConfig, CommitteeMember } from "../../../projects/ngx-ramblers/src/app/models/committee.model";
import { ConfigKey } from "../../../projects/ngx-ramblers/src/app/models/config.model";
import { foldersExcludedFromInboxList, InboxFolderRoleCount, InboxRoleCount, InboxThreadRoleMatches, InboxThreadRolePreview, InboxThreadRoleSelection, isInboxGeneralRoleType } from "../../../projects/ngx-ramblers/src/app/models/inbox.model";
import { inboxReaderNames } from "../../../projects/ngx-ramblers/src/app/functions/inbox-readership";
import { aliasMailboxHeading } from "../../../projects/ngx-ramblers/src/app/functions/inbox-thread";
import * as config from "../mongo/controllers/config";
import { inboxThread as inboxThreadModel } from "../mongo/models/inbox-thread";
import { inboxPrivacyMode } from "./inbox-access";
import { defaultTenantSlug, derivedAliases } from "./inbox-aliases";
import { folderTreeIds, tenantFolderNodes } from "./inbox-folder-store";
import { remapCandidatesFrom } from "./inbox-orphaned-threads";

export async function threadRoleFilter(selection: InboxThreadRoleSelection | undefined): Promise<Record<string, unknown> | null> {
  const threadIds = isArray(selection?.threadIds) ? selection.threadIds.filter(id => isString(id) && id) : [];
  if (isString(selection?.folderId) && selection.folderId) {
    const folders = await tenantFolderNodes(defaultTenantSlug());
    return folders.some(folder => folder.id === selection.folderId && !folder.parentId)
      ? {userFolderId: {$in: folderTreeIds(selection.folderId, folders)}, folder: {$nin: foldersExcludedFromInboxList()}}
      : null;
  } else {
    return threadIds.length > 0 ? {_id: {$in: threadIds}} : null;
  }
}

export async function threadRoleMatches(filter: Record<string, unknown>): Promise<InboxThreadRoleMatches> {
  const threads = await inboxThreadModel.find({...filter, tenantSlug: defaultTenantSlug()}).select("roleType").lean() as unknown as {_id: {toString(): string}; roleType: string}[];
  const matches = threads.map(thread => ({id: String(thread._id), roleType: thread.roleType}));
  const version = createHash("sha256").update(matches.map(match => `${match.id}:${match.roleType}`).sort().join(",")).digest("hex");
  return {matches, version};
}

function roleLabel(roleType: string, roles: CommitteeMember[]): string {
  const role = roles.find(item => item.type === roleType);
  return role ? [role.description || role.type, role.fullName].filter((text, index, texts) => text && texts.indexOf(text) === index).join(" - ") : roleType;
}

export async function threadRolePreview(filter: Record<string, unknown>, permittedRoleTypes: string[]): Promise<InboxThreadRolePreview> {
  const [{matches: counts, version}, aliases, privacyMode, committeeConfigDocument] = await Promise.all([
    threadRoleMatches(filter),
    derivedAliases(),
    inboxPrivacyMode(),
    config.queryKey(ConfigKey.COMMITTEE)
  ]);
  const committeeConfig: CommitteeConfig = committeeConfigDocument?.value;
  const roles = committeeConfig?.roles ?? [];
  const byRole = counts.reduce<InboxRoleCount[]>((totals, thread) => totals.some(item => item.roleType === thread.roleType)
    ? totals.map(item => item.roleType === thread.roleType ? {...item, count: item.count + 1} : item)
    : totals.concat({roleType: thread.roleType, count: 1}), []);
  return {
    version,
    total: counts.length,
    current: byRole.map(item => ({...item, label: roleLabel(item.roleType, roles)})),
    options: remapCandidatesFrom(aliases)
      .filter(candidate => !isInboxGeneralRoleType(candidate.roleType))
      .map(candidate => ({
        roleType: candidate.roleType,
        label: `${roleLabel(candidate.roleType, roles)} (${aliasMailboxHeading(candidate)})`,
        readers: inboxReaderNames(candidate.roleType, roles, privacyMode),
        readableByYou: permittedRoleTypes.includes(candidate.roleType)
      }))
  };
}

export async function folderRoleCounts(): Promise<InboxFolderRoleCount[]> {
  const counts = await inboxThreadModel.aggregate([
    {$match: {tenantSlug: defaultTenantSlug(), userFolderId: {$nin: [null, ""]}, folder: {$nin: foldersExcludedFromInboxList()}}},
    {$group: {_id: {folderId: "$userFolderId", roleType: "$roleType"}, count: {$sum: 1}}}
  ]) as {_id: {folderId: string; roleType: string}; count: number}[];
  return counts.map(item => ({folderId: item._id.folderId, roleType: item._id.roleType, count: item.count}));
}
