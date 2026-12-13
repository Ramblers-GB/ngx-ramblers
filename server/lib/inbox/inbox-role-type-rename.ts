import { uniq } from "es-toolkit/compat";
import { ConfigKey } from "../../../projects/ngx-ramblers/src/app/models/config.model";
import { CommitteeConfig } from "../../../projects/ngx-ramblers/src/app/models/committee.model";
import { InboxRoleTypeRenameRequest, InboxRoleTypeRenameResponse } from "../../../projects/ngx-ramblers/src/app/models/inbox.model";
import { notificationConfigWithReplacedRoles } from "../../../projects/ngx-ramblers/src/app/functions/notification-config-role-types";
import { SystemConfig } from "../../../projects/ngx-ramblers/src/app/models/system.model";
import * as config from "../mongo/controllers/config";
import { config as configModel } from "../mongo/models/config";
import { systemConfig } from "../config/system-config";
import { inboxThread as inboxThreadModel } from "../mongo/models/inbox-thread";
import { inboxFolder as inboxFolderModel } from "../mongo/models/inbox-folder";
import { inboxImport as inboxImportModel } from "../mongo/models/inbox-import";
import { notificationConfig as notificationConfigModel } from "../mongo/models/notification-config";
import { clearDerivedAliasCache, defaultTenantSlug } from "./inbox-aliases";

interface RoleTypeMoveCounts {
  conversations: number;
  folders: number;
  imports: number;
}

function renameProblem(rename: InboxRoleTypeRenameRequest, configuredRoleTypes: string[], renamedTo: string[]): string | null {
  const fromRoleType = rename?.fromRoleType;
  const toRoleType = rename?.toRoleType;
  if (!fromRoleType?.trim() || !toRoleType?.trim() || fromRoleType === toRoleType) {
    return "Both the old and the new role type are needed, and they must differ";
  } else if (configuredRoleTypes.includes(fromRoleType) && !renamedTo.includes(fromRoleType)) {
    return `${fromRoleType} is still a committee role, so its conversations stay with it`;
  } else if (!configuredRoleTypes.includes(toRoleType)) {
    return `${toRoleType} is not a committee role`;
  } else {
    return null;
  }
}

export function roleTypeRenamesProblem(renames: InboxRoleTypeRenameRequest[], configuredRoleTypes: string[]): string | null {
  const fromTypes = (renames ?? []).map(rename => rename?.fromRoleType);
  const toTypes = (renames ?? []).map(rename => rename?.toRoleType);
  if (fromTypes.length === 0) {
    return "No role type changes were sent";
  } else if (uniq(fromTypes).length !== fromTypes.length) {
    return "Each role type can only be renamed once";
  } else {
    return (renames ?? []).map(rename => renameProblem(rename, configuredRoleTypes, toTypes)).find(problem => !!problem) ?? null;
  }
}

function temporaryRoleType(rename: InboxRoleTypeRenameRequest, index: number): string {
  return `renaming-${index}-${rename.fromRoleType}`;
}

async function moveRoleType(fromRoleType: string, toRoleType: string): Promise<RoleTypeMoveCounts> {
  const filter = {tenantSlug: defaultTenantSlug(), roleType: fromRoleType};
  const change = {$set: {roleType: toRoleType}};
  const threads = await inboxThreadModel.updateMany(filter, change);
  const folders = await inboxFolderModel.updateMany(filter, change);
  await inboxFolderModel.updateMany({tenantSlug: defaultTenantSlug(), sharedRoleTypes: fromRoleType}, {$set: {"sharedRoleTypes.$": toRoleType}});
  const imports = await inboxImportModel.updateMany(filter, change);
  return {conversations: threads.modifiedCount ?? 0, folders: folders.modifiedCount ?? 0, imports: imports.modifiedCount ?? 0};
}

async function sequentially<T, R>(items: T[], action: (item: T, index: number) => Promise<R>): Promise<R[]> {
  return items.reduce(async (done, item, index) => [...await done, await action(item, index)], Promise.resolve([] as R[]));
}

export function specialVisibilityUpdate(inbox: SystemConfig["inbox"] | undefined, replacements: Map<string, string>): Record<string, string[]> | null {
  const changes = (["junk", "other"] as const)
    .map(folder => ({folder, current: inbox?.specialVisibility?.[folder]?.inboxVisibleToRoleTypes ?? []}))
    .filter(item => item.current.some(roleType => replacements.has(roleType)))
    .map(item => [`value.inbox.specialVisibility.${item.folder}.inboxVisibleToRoleTypes`, uniq(item.current.map(roleType => replacements.get(roleType) ?? roleType))] as const);
  return changes.length > 0 ? Object.fromEntries(changes) : null;
}

export async function moveRoleTypeReferences(renames: InboxRoleTypeRenameRequest[]): Promise<InboxRoleTypeRenameResponse[]> {
  const committeeConfigDocument = await config.queryKey(ConfigKey.COMMITTEE);
  const committeeConfig: CommitteeConfig = committeeConfigDocument?.value;
  const problem = roleTypeRenamesProblem(renames, (committeeConfig?.roles ?? []).map(role => role.type));
  if (problem) {
    throw new Error(problem);
  } else {
    await sequentially(renames, (rename, index) => moveRoleType(rename.fromRoleType, temporaryRoleType(rename, index)));
    const moved = await sequentially(renames, (rename, index) => moveRoleType(temporaryRoleType(rename, index), rename.toRoleType));
    const replacements = new Map(renames.map(rename => [rename.fromRoleType, rename.toRoleType]));
    const notificationConfigs = await notificationConfigModel.find({}).lean() as unknown as (Record<string, any> & {_id: unknown})[];
    const updates = notificationConfigs
      .map(notification => ({id: notification._id, update: notificationConfigWithReplacedRoles(notification, replacements)}))
      .filter(item => !!item.update);
    await Promise.all(updates.map(item => notificationConfigModel.updateOne({_id: item.id}, {$set: item.update})));
    const visibility = specialVisibilityUpdate((await systemConfig())?.inbox, replacements);
    if (visibility) {
      await configModel.updateOne({key: ConfigKey.SYSTEM}, {$set: visibility});
    }
    clearDerivedAliasCache();
    return renames.map((rename, index) => ({
      fromRoleType: rename.fromRoleType,
      toRoleType: rename.toRoleType,
      ...moved[index],
      emailSettings: updates.length
    }));
  }
}
