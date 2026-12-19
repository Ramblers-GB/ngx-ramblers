import { Request, Response } from "express";
import { MemberCookie } from "../../../projects/ngx-ramblers/src/app/models/member.model";
import { CommitteeConfig, CommitteeMember, roleRecipientMemberIds } from "../../../projects/ngx-ramblers/src/app/models/committee.model";
import { assignedRoleTypesFor, inboxFolderStartingAccess, readableRoleTypesFor } from "../../../projects/ngx-ramblers/src/app/functions/inbox-readership";
import { junkHasReaders, specialVisibilityGrants } from "./inbox-visibility-rules";
import { ConfigKey } from "../../../projects/ngx-ramblers/src/app/models/config.model";
import * as config from "../mongo/controllers/config";
import { collaborativeRoleTypes, defaultTenantSlug } from "./inbox-aliases";
import { inboxMailboxConnection as inboxMailboxConnectionModel } from "../mongo/models/inbox-mailbox-connection";
import { foldersExcludedFromInboxList, InboxFolderAccess, InboxFolderRequester, inboxGeneralRoleTypeFor, InboxMailboxConnection, InboxMemberAccess, InboxPrivacyMode, InboxReaderProvider, InboxThread, InboxUserFolder } from "../../../projects/ngx-ramblers/src/app/models/inbox.model";
import { systemConfig } from "../config/system-config";
import { inboxFolder as inboxFolderModel } from "../mongo/models/inbox-folder";

type AuthedRequest = Request & { user?: Partial<MemberCookie> };

export function requestMember(req: Request): Partial<MemberCookie> {
  return ((req as AuthedRequest).user ?? {}) as Partial<MemberCookie>;
}

export function inboxConfigurationAdministrator(req: Request): boolean {
  return requestMember(req).memberAdmin === true;
}

export function requireInboxConfigurationAdministrator(req: Request, res: Response): boolean {
  if (inboxConfigurationAdministrator(req)) {
    return true;
  }
  res.status(403).json({error: "Member administrator access is required to configure inbox aliases"});
  return false;
}

export function canUpdateInboxRoleNotifications(req: Request, role: CommitteeMember): boolean {
  if (inboxConfigurationAdministrator(req)) {
    return true;
  }
  const memberId = requestMember(req).memberId;
  return Boolean(memberId && roleRecipientMemberIds(role).includes(memberId));
}

export function requireCanUpdateInboxRoleNotifications(req: Request, res: Response, role: CommitteeMember | undefined, roleType: string): boolean {
  if (!role) {
    res.status(404).json({error: `No committee role found for ${roleType}`});
    return false;
  }
  if (canUpdateInboxRoleNotifications(req, role)) {
    return true;
  }
  res.status(403).json({error: "You can only change notification settings for roles assigned to you"});
  return false;
}

export async function permittedInboxRoleTypes(req: Request): Promise<string[]> {
  return permittedInboxRoleTypesForMember(requestMember(req));
}

export async function inboxFolderRequester(req: Request): Promise<InboxFolderRequester> {
  const access = await inboxAccessForMember(requestMember(req));
  return {folderRoleTypes: access.assignedRoleTypes, readableRoleTypes: access.roleTypes, sharedFolderIds: access.sharedFolderIds};
}

async function foldersSharedWith(roleTypes: string[]): Promise<string[]> {
  const folders = await inboxFolderModel.find({
    tenantSlug: defaultTenantSlug(),
    $or: [{roleType: {$in: roleTypes}}, {sharedRoleTypes: {$in: roleTypes}}]
  }).select("_id").lean() as unknown as InboxUserFolder[];
  return folders.map(folder => String(folder["_id"]));
}

export function threadInSharedFolder(access: InboxMemberAccess, thread: InboxThread): boolean {
  return Boolean(thread.userFolderId)
    && access.sharedFolderIds.includes(String(thread.userFolderId))
    && !foldersExcludedFromInboxList().includes(thread.folder);
}

export function folderOnlyReader(access: InboxMemberAccess, thread: InboxThread): boolean {
  return !access.roleTypes.includes(thread.roleType) && threadInSharedFolder(access, thread);
}

export function readableThreadConditions(roleTypes: string[], sharedFolderIds: string[]): Record<string, unknown>[] {
  return [
    {roleType: {$in: roleTypes}},
    ...(sharedFolderIds.length > 0 ? [{userFolderId: {$in: sharedFolderIds}, folder: {$nin: foldersExcludedFromInboxList()}}] : [])
  ];
}

export function readableThreadsFilter(roleTypes: string[], sharedFolderIds: string[]): Record<string, unknown> {
  const conditions = readableThreadConditions(roleTypes, sharedFolderIds);
  return conditions.length === 1 ? conditions[0] : {$and: [{$or: conditions}]};
}

export async function startingFolderAccess(roleType: string | null): Promise<InboxFolderAccess> {
  const [committeeConfigDocument, privacyMode] = await Promise.all([config.queryKey(ConfigKey.COMMITTEE), inboxPrivacyMode()]);
  return inboxFolderStartingAccess(roleType, (committeeConfigDocument?.value as CommitteeConfig)?.roles ?? [], privacyMode);
}

export async function committeeRoleTypes(): Promise<string[]> {
  const committeeConfigDocument = await config.queryKey(ConfigKey.COMMITTEE);
  const committeeConfig: CommitteeConfig = committeeConfigDocument?.value;
  return (committeeConfig?.roles ?? []).map(role => role.type);
}

export async function assignedInboxRoleTypesForMember(authenticatedMember: Partial<MemberCookie>): Promise<string[]> {
  const committeeConfigDocument = await config.queryKey(ConfigKey.COMMITTEE);
  const committeeConfig: CommitteeConfig = committeeConfigDocument?.value;
  return assignedRoleTypesFor(authenticatedMember.memberId, committeeConfig?.roles ?? []);
}

export async function inboxPrivacyMode(): Promise<InboxPrivacyMode> {
  return (await systemConfig())?.inbox?.privacyMode ?? InboxPrivacyMode.CONFIGURABLE;
}

export async function junkReadableOnSite(): Promise<boolean> {
  return junkHasReaders((await systemConfig())?.inbox);
}

export async function permittedToReadJunk(req: Request): Promise<boolean> {
  const access = await inboxAccessForMember(requestMember(req));
  return access.junkAllowed;
}

export function visibleJunkCondition(access: InboxMemberAccess): {roleType: {$nin: string[]}} {
  return {roleType: {$nin: access.junkHiddenRoleTypes}};
}

export function junkThreadVisible(access: InboxMemberAccess, roleType: string): boolean {
  return access.junkAllowed && !access.junkHiddenRoleTypes.includes(roleType);
}

export async function requireJunkReader(req: Request, res: Response): Promise<boolean> {
  const permitted = await permittedToReadJunk(req);
  if (!permitted) {
    res.status(403).json({error: "Only people who can read Junk can move mail there"});
  }
  return permitted;
}

export function privateRoleTypes(roles: CommitteeMember[]): string[] {
  return roles.filter(role => role.inboxVisibleToAllRoles === false).map(role => role.type);
}

export async function requireJunkManagement(req: Request, res: Response): Promise<boolean> {
  const permitted = inboxConfigurationAdministrator(req) || await permittedToReadJunk(req);
  if (!permitted) {
    res.status(403).json({error: "You do not have access to junk mail"});
  }
  return permitted;
}

export async function permittedInboxRoleTypesForMember(authenticatedMember: Partial<MemberCookie>): Promise<string[]> {
  const access = await inboxAccessForMember(authenticatedMember);
  return access.roleTypes;
}

export async function inboxAccessForMember(authenticatedMember: Partial<MemberCookie>): Promise<InboxMemberAccess> {
  const [committeeConfigDocument, configValue, generalRoleTypes, collaborative] = await Promise.all([
    config.queryKey(ConfigKey.COMMITTEE),
    systemConfig(),
    generalInboxRoleTypes(),
    collaborativeRoleTypes(defaultTenantSlug())
  ]);
  const committeeConfig: CommitteeConfig = committeeConfigDocument?.value;
  const roles = committeeConfig?.roles ?? [];
  const assignedRoleTypes = assignedRoleTypesFor(authenticatedMember.memberId, roles);
  const privacyMode = configValue?.inbox?.privacyMode ?? InboxPrivacyMode.CONFIGURABLE;
  const junkHiddenRoleTypes = (roleTypes: string[]): string[] => privateRoleTypes(roles).filter(roleType => !roleTypes.includes(roleType));
  if (privacyMode === InboxPrivacyMode.PRIVATE) {
    return {assignedRoleTypes, roleTypes: assignedRoleTypes, sharedFolderIds: [], junkAllowed: false, junkHiddenRoleTypes: junkHiddenRoleTypes(assignedRoleTypes)};
  } else if (assignedRoleTypes.length === 0) {
    return {assignedRoleTypes, roleTypes: [], sharedFolderIds: [], junkAllowed: false, junkHiddenRoleTypes: junkHiddenRoleTypes([])};
  } else {
    const junkAllowed = specialVisibilityGrants(configValue?.inbox?.specialVisibility?.junk, assignedRoleTypes);
    const otherGranted = specialVisibilityGrants(configValue?.inbox?.specialVisibility?.other, assignedRoleTypes);
    const restrictedRoleTypes = new Set(privateRoleTypes(roles));
    const collaborativeVisible = collaborative.filter(roleType => !restrictedRoleTypes.has(roleType));
    const accessibleRoleTypes = [...new Set([...readableRoleTypesFor(authenticatedMember.memberId, roles, privacyMode), ...collaborativeVisible])];
    const roleTypes = otherGranted ? [...new Set([...accessibleRoleTypes, ...generalRoleTypes])] : accessibleRoleTypes;
    return {assignedRoleTypes, roleTypes, sharedFolderIds: await foldersSharedWith(assignedRoleTypes), junkAllowed, junkHiddenRoleTypes: junkHiddenRoleTypes(roleTypes)};
  }
}

async function generalInboxRoleTypes(): Promise<string[]> {
  const connections = await inboxMailboxConnectionModel.find({
    tenantSlug: defaultTenantSlug(),
    $or: [
      {provider: InboxReaderProvider.GMAIL_API, importAllMessages: true},
      {provider: InboxReaderProvider.CLOUDFLARE_INGRESS}
    ],
    enabled: true
  }).select("_id").lean() as unknown as InboxMailboxConnection[];
  return connections.map(connection => inboxGeneralRoleTypeFor((connection as unknown as {_id: {toString(): string}})._id.toString()));
}

export async function requireInboxRoleAccess(req: Request, res: Response, roleType: string): Promise<boolean> {
  const roleTypes = await permittedInboxRoleTypes(req);
  if (roleTypes.includes(roleType)) {
    return true;
  }
  res.status(403).json({error: "You do not have access to this role mailbox"});
  return false;
}

export function requestingMemberId(req: Request): string | null {
  return requestMember(req).memberId ?? null;
}
