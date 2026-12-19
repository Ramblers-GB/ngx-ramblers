import { groupBy, sumBy, uniq, values } from "es-toolkit/compat";
import { CommitteeMember, roleNotificationRecipients, roleRecipientMemberIds, RoleType } from "../models/committee.model";
import { InboxFolderAccess, InboxPerson, InboxPrivacyMode, InboxRoleCount, InboxUnreadableMail } from "../models/inbox.model";
import { inboxFolderAccessFor, inboxFolderSharedWithRoles, inboxFolderVisibleToRoles } from "./inbox-folder-tree";

const NAMES_SHOWN = 3;

export function assignedRoleTypesFor(memberId: string | null, roles: CommitteeMember[]): string[] {
  return (roles ?? []).filter(role => Boolean(memberId) && roleRecipientMemberIds(role).includes(memberId)).map(role => role.type);
}

export function readableRoleTypesFor(memberId: string | null, roles: CommitteeMember[], privacyMode: InboxPrivacyMode): string[] {
  const assigned = assignedRoleTypesFor(memberId, roles);
  if (assigned.length === 0 || privacyMode === InboxPrivacyMode.PRIVATE) {
    return assigned;
  } else {
    const shared = roles.filter(role => role.inboxVisibleToAllRoles !== false || (role.inboxVisibleToRoleTypes ?? []).some(roleType => assigned.includes(roleType)));
    return uniq([...assigned, ...shared.map(role => role.type)]);
  }
}

export function inboxFolderStartingAccess(roleType: string | null, roles: CommitteeMember[], privacyMode: InboxPrivacyMode): InboxFolderAccess {
  const role = (roles ?? []).find(item => item.type === roleType);
  if (!role || privacyMode === InboxPrivacyMode.PRIVATE) {
    return inboxFolderAccessFor([roleType]);
  } else {
    return inboxFolderAccessFor(role.inboxVisibleToAllRoles === false ? [roleType, ...(role.inboxVisibleToRoleTypes ?? [])] : []);
  }
}

export function inboxPeople(roles: CommitteeMember[]): InboxPerson[] {
  const held = (roles ?? []).filter(role => role.memberId);
  const personal = held.filter(role => role.roleType !== RoleType.SYSTEM_ROLE);
  const holders = [...personal, ...held].map(role => ({memberId: role.memberId, name: role.fullName || role.description || role.type}));
  const recipients = (roles ?? []).flatMap(role => roleNotificationRecipients(role)
    .filter(recipient => recipient.memberId)
    .map(recipient => ({memberId: recipient.memberId, name: recipient.email || `Someone who receives ${role.description || role.type} emails`})));
  return [...holders, ...recipients].reduce<InboxPerson[]>((people, person) => people.some(item => item.memberId === person.memberId) ? people : people.concat(person), []);
}

export function inboxReaderNames(ownerRoleType: string, roles: CommitteeMember[], privacyMode: InboxPrivacyMode): string[] {
  return inboxPeople(roles)
    .filter(person => readableRoleTypesFor(person.memberId, roles, privacyMode).includes(ownerRoleType))
    .map(person => person.name);
}

export function inboxNamesSummary(names: string[]): string {
  const others = names.length - NAMES_SHOWN;
  return others > 1 ? `${names.slice(0, NAMES_SHOWN).join(", ")} and ${others} others` : names.join(", ");
}

export function inboxUnreadableMail(access: InboxFolderAccess, owners: InboxRoleCount[], roles: CommitteeMember[], privacyMode: InboxPrivacyMode): InboxUnreadableMail[] {
  const known = owners.filter(owner => owner.count > 0 && (roles ?? []).some(role => role.type === owner.roleType));
  const people = inboxPeople(roles)
    .map(person => ({...person, assigned: assignedRoleTypesFor(person.memberId, roles)}))
    .filter(person => inboxFolderVisibleToRoles(access, person.assigned))
    .filter(person => privacyMode === InboxPrivacyMode.PRIVATE || !inboxFolderSharedWithRoles(access, person.assigned))
    .map(person => ({name: person.name, readable: readableRoleTypesFor(person.memberId, roles, privacyMode)}))
    .map(person => ({name: person.name, hidden: known.filter(owner => !person.readable.includes(owner.roleType))}))
    .filter(person => person.hidden.length > 0);
  return values(groupBy(people, person => person.hidden.map(owner => owner.roleType).join(","))).map(group => ({
    names: group.map(person => person.name),
    count: sumBy(group[0].hidden, owner => owner.count),
    ownerRoleTypes: group[0].hidden.map(owner => owner.roleType)
  }));
}
