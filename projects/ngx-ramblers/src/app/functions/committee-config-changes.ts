import { isEqual, keys, toPairs, uniq } from "es-toolkit/compat";
import { builtInRoleLabel, CommitteeConfig, CommitteeMember, HiddenCommitteeMailbox, HiddenMailboxReason, roleEmailAddresses } from "../models/committee.model";
import { InboxRoleTypeRenameRequest } from "../models/inbox.model";

export function roleHasInboxMailbox(role: CommitteeMember | null | undefined): boolean {
  return !!role && !role.vacant && Boolean(role.email?.trim());
}

function hiddenReason(next: CommitteeMember | undefined): HiddenMailboxReason | null {
  if (!next) {
    return HiddenMailboxReason.DELETED;
  } else if (next.vacant) {
    return HiddenMailboxReason.VACANT;
  } else if (!roleHasInboxMailbox(next)) {
    return HiddenMailboxReason.NO_ADDRESS;
  } else {
    return null;
  }
}

export function mailboxesHiddenBy(savedRoles: CommitteeMember[], nextRoles: CommitteeMember[], conversationsByRoleType: Record<string, number>, renames: Record<string, string> = {}): HiddenCommitteeMailbox[] {
  return (savedRoles ?? [])
    .filter(role => roleHasInboxMailbox(role) && (conversationsByRoleType[role.type] ?? 0) > 0)
    .map(role => ({role, reason: hiddenReason((nextRoles ?? []).find(next => next.type === (renames[role.type] ?? role.type)))}))
    .filter(item => !!item.reason)
    .map(item => ({
      roleType: item.role.type,
      description: item.role.description || item.role.type,
      conversations: conversationsByRoleType[item.role.type],
      reason: item.reason
    }));
}

export function roleDeletionConsequences(role: CommitteeMember | null, roles: CommitteeMember[], domain?: string | null): string[] {
  const addresses = role && !role.vacant ? roleEmailAddresses(role, domain) : [];
  const builtInRoles = (role?.builtInRoleMappings ?? []).map(mapping => builtInRoleLabel(mapping));
  const sharingRecipients = role ? (roles ?? []).filter(other => other.type !== role.type && other.inboxRecipientsFromRoleType === role.type) : [];
  return [
    addresses.length > 0 ? `No role will have these addresses any more: ${addresses.join(", ")}.` : null,
    builtInRoles.length > 0 ? `It is mapped to ${builtInRoles.join(", ")}, so choose another role for that.` : null,
    sharingRecipients.length > 0 ? `It supplies the notification recipients for ${sharingRecipients.map(other => other.description || other.type).join(", ")}, so choose new ones there.` : null
  ].filter(Boolean);
}

function rolesWithIncoming(pageRoles: CommitteeMember[], previousRoles: CommitteeMember[], incomingRoles: CommitteeMember[]): CommitteeMember[] {
  const previousTypes = previousRoles.map(role => role.type);
  const incomingTypes = incomingRoles.map(role => role.type);
  const removedTypes = previousTypes.filter(type => !incomingTypes.includes(type));
  const changed = incomingRoles.filter(role => !previousRoles.some(previous => isEqual(previous, role)));
  const renamed = changed.filter(role => !previousTypes.includes(role.type)).length === 1 && removedTypes.length === 1;
  const targetType = (role: CommitteeMember): string | null => previousTypes.includes(role.type) ? role.type : renamed ? removedTypes[0] : null;
  const withChanges = changed.reduce((roles, role) => {
    const index = roles.findIndex(existing => existing.type === targetType(role));
    return index >= 0 ? roles.map((existing, position) => position === index ? role : existing) : roles.concat(role);
  }, pageRoles);
  const removedElsewhere = renamed ? [] : removedTypes;
  return withChanges.filter(role => !removedElsewhere.includes(role.type) || !isEqual(role, previousRoles.find(previous => previous.type === role.type)));
}

export function committeeConfigWithIncoming(page: CommitteeConfig | null, previous: CommitteeConfig | null, incoming: CommitteeConfig): CommitteeConfig {
  if (!page || !previous) {
    return incoming;
  } else {
    const fields = uniq([...keys(incoming), ...keys(page)]).filter(key => key !== "roles");
    const merged = fields.reduce((result, key) => ({
      ...result,
      [key]: isEqual(page[key], previous[key]) ? incoming[key] : page[key]
    }), {} as CommitteeConfig);
    return {...merged, roles: rolesWithIncoming(page.roles ?? [], previous.roles ?? [], incoming.roles ?? [])};
  }
}

export function rolesFollowingRename(roles: CommitteeMember[], fromRoleType: string, toRoleType: string): CommitteeMember[] {
  return (roles ?? []).map(role => fromRoleType !== toRoleType && role.inboxRecipientsFromRoleType === fromRoleType ? {...role, inboxRecipientsFromRoleType: toRoleType} : role);
}

export function rolesWithReplacedRole(roles: CommitteeMember[], previousType: string, updatedRole: CommitteeMember): CommitteeMember[] {
  return rolesFollowingRename((roles ?? []).map(role => role.type === previousType ? updatedRole : role), previousType, updatedRole.type);
}

function withoutUnchangedTypes(renames: Record<string, string>): Record<string, string> {
  const entries = toPairs(renames);
  return Object.fromEntries(entries.filter(([from, to]) => from !== to || entries.some(([otherFrom, otherTo]) => otherFrom !== from && otherTo === to)));
}

export function roleTypeRenamesWith(renames: Record<string, string>, fromRoleType: string, toRoleType: string): Record<string, string> {
  if (!fromRoleType || fromRoleType === toRoleType) {
    return renames;
  } else {
    const originals = keys(renames).filter(key => renames[key] === fromRoleType);
    const untracked = keys(renames).includes(fromRoleType) ? [] : [fromRoleType];
    const moved = (originals.length > 0 ? originals : untracked).map(original => [original, toRoleType]);
    return withoutUnchangedTypes({...renames, ...Object.fromEntries(moved)});
  }
}

export function roleTypeRenamesCombining(renames: Record<string, string>, fromRoleTypes: string[], toRoleType: string): Record<string, string> {
  const keptTracked = keys(renames).some(key => renames[key] === toRoleType) ? renames : {...renames, [toRoleType]: toRoleType};
  return fromRoleTypes.reduce((result, fromRoleType) => roleTypeRenamesWith(result, fromRoleType, toRoleType), keptTracked);
}

export function roleTypeMoves(renames: Record<string, string>, roles: CommitteeMember[]): InboxRoleTypeRenameRequest[] {
  return toPairs(renames)
    .filter(([fromRoleType, toRoleType]) => fromRoleType !== toRoleType && (roles ?? []).some(role => role.type === toRoleType))
    .map(([fromRoleType, toRoleType]) => ({fromRoleType, toRoleType}));
}
