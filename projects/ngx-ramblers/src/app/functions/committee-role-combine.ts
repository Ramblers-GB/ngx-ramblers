import { intersection, uniq } from "es-toolkit/compat";
import {
  CommitteeMember,
  InboxRoleRecipient,
  reusableNotificationRecipients,
  roleEmailAddresses,
  roleMailboxExtras,
  roleNotificationRecipients,
  roleRecipientMemberIds,
  RoleType
} from "../models/committee.model";
import { assignedMemberId } from "./committee-members";
import { committeeRoleDescriptionFromRamblersRoles } from "./committee-ramblers-roles";
import { joinedWithAmpersand, normaliseEmail } from "./strings";

function comparableName(name: string | null | undefined): string {
  return (name || "").trim().replace(/\s+/g, " ").toLowerCase();
}

function comparableRoleHolder(role: CommitteeMember): string {
  return comparableName(role.fullName);
}

export function rolesSharingMember(role: CommitteeMember, roles: CommitteeMember[]): CommitteeMember[] {
  const memberId = assignedMemberId(role?.memberId);
  return memberId && !role.vacant
    ? (roles ?? []).filter(candidate => candidate !== role && !candidate.vacant && assignedMemberId(candidate.memberId) === memberId)
    : [];
}

export function roleSharesMemberByName(role: CommitteeMember, roles: CommitteeMember[]): boolean {
  return rolesSharingMember(role, roles).some(other => comparableRoleHolder(other) === comparableRoleHolder(role));
}

export function roleMemberLooksWrong(role: CommitteeMember, roles: CommitteeMember[], linkedMemberName: string | null): boolean {
  const holder = comparableRoleHolder(role);
  const sharedWithAnotherName = !!holder && rolesSharingMember(role, roles)
    .some(other => !!comparableRoleHolder(other) && comparableRoleHolder(other) !== holder);
  return sharedWithAnotherName && (linkedMemberName ? comparableName(linkedMemberName) !== holder : !roleSharesMemberByName(role, roles));
}

export function rolesCombinableWith(role: CommitteeMember, roles: CommitteeMember[]): CommitteeMember[] {
  if (role?.roleType === RoleType.SYSTEM_ROLE || !comparableName(role?.fullName)) {
    return [];
  } else {
    return rolesSharingMember(role, roles)
      .filter(candidate => candidate.roleType === role.roleType && comparableRoleHolder(candidate) === comparableRoleHolder(role));
  }
}

export function combiningSharesMail(roles: CommitteeMember[]): boolean {
  const readers = roles.map(role => uniq(roleRecipientMemberIds(role)));
  return uniq(readers.flat()).some(memberId => readers.some(memberIds => !memberIds.includes(memberId)));
}

function recipientKey(recipient: InboxRoleRecipient): string {
  return recipient.memberId || normaliseEmail(recipient.email ?? "");
}

function combinedRecipients(recipients: InboxRoleRecipient[]): InboxRoleRecipient[] {
  return recipients
    .filter(recipient => !!recipientKey(recipient))
    .reduce<InboxRoleRecipient[]>((combined, recipient) => {
      const index = combined.findIndex(existing => recipientKey(existing) === recipientKey(recipient));
      return index < 0
        ? combined.concat({...recipient})
        : combined.map((existing, position) => position === index
          ? {...existing, email: existing.email || recipient.email, notify: existing.notify || recipient.notify}
          : existing);
    }, []);
}

function combinedNotifications(group: CommitteeMember[], roles: CommitteeMember[]): Partial<CommitteeMember> {
  const groupTypes = group.map(role => role.type);
  const sourceFor = (role: CommitteeMember): CommitteeMember | null => {
    const roleType = role.inboxRecipientsFromRoleType?.trim();
    return roleType && !groupTypes.includes(roleType) ? roles.find(candidate => candidate.type === roleType) ?? null : null;
  };
  const sources = group.map(sourceFor);
  const sharedSource = sources.every(source => !!source && source === sources[0]) ? sources[0] : null;
  const recipients = combinedRecipients(group.flatMap((role, index) => {
    const source = sharedSource ? null : sources[index];
    return source
      ? [...roleNotificationRecipients(role).map(recipient => ({...recipient, notify: false})), ...reusableNotificationRecipients(source)]
      : roleNotificationRecipients(role);
  }));
  const holder = recipients.find(recipient => recipient.memberId === group[0].memberId);
  return {
    inboxRecipients: recipients,
    inboxMessageNotifications: holder?.notify === true,
    inboxNotificationEmail: holder?.email ?? null,
    inboxRecipientsFromRoleType: sharedSource?.type
  };
}

function combinedVisibility(group: CommitteeMember[]): Partial<CommitteeMember> {
  const restricted = group.filter(role => role.inboxVisibleToAllRoles === false);
  if (restricted.length === 0) {
    return {};
  } else {
    const groupTypes = group.map(role => role.type);
    return {
      inboxVisibleToAllRoles: false,
      inboxVisibleToRoleTypes: intersection(...restricted.map(role => role.inboxVisibleToRoleTypes ?? [])).filter(roleType => !groupTypes.includes(roleType))
    };
  }
}

function combinedDescription(group: CommitteeMember[], ramblersRoleNames: string[]): Partial<CommitteeMember> {
  if (group.every(role => role.customDescription === false && role.ramblersRoleNames?.length > 0)) {
    return {customDescription: false, description: committeeRoleDescriptionFromRamblersRoles(ramblersRoleNames)};
  } else {
    const descriptions = group.map(role => role.description?.trim()).filter(Boolean);
    const unique = descriptions.filter((description, index) => descriptions.findIndex(other => other.toLowerCase() === description.toLowerCase()) === index);
    return {customDescription: true, description: joinedWithAmpersand(unique)};
  }
}

export function combinedCommitteeRole(kept: CommitteeMember, others: CommitteeMember[], roles: CommitteeMember[], domain?: string | null): CommitteeMember {
  const group = [kept, ...others];
  const otherTypesInUse = roles.filter(role => !group.includes(role)).map(role => role.type);
  const ramblersRoleNames = uniq(group.flatMap(role => role.ramblersRoleNames ?? []));
  const combined: CommitteeMember = {
    ...kept,
    ...combinedDescription(group, ramblersRoleNames),
    ...combinedNotifications(group, roles),
    ...combinedVisibility(group),
    email: group.map(role => role.email?.trim()).find(Boolean) ?? null,
    additionalEmails: uniq(group.flatMap(role => roleEmailAddresses(role, domain))),
    builtInRoleMappings: uniq(group.flatMap(role => role.builtInRoleMappings ?? [])),
    ramblersRoleNames,
    combinedRoleTypes: uniq(group.flatMap(role => [role.type, ...(role.combinedRoleTypes ?? [])]))
      .filter(roleType => !!roleType && roleType !== kept.type && !otherTypesInUse.includes(roleType))
  };
  return {...combined, additionalEmails: roleMailboxExtras(combined, domain)};
}

export function roleTypesFollowingCombine(roleTypes: string[], fromRoleTypes: string[], toRoleType: string): string[] {
  return uniq(roleTypes.map(roleType => fromRoleTypes.includes(roleType) ? toRoleType : roleType));
}

export function rolesWithCombined(roles: CommitteeMember[], kept: CommitteeMember, others: CommitteeMember[], domain?: string | null): CommitteeMember[] {
  const otherTypes = others.map(role => role.type);
  const combined = combinedCommitteeRole(kept, others, roles, domain);
  return roles
    .filter(role => !others.includes(role))
    .map(role => {
      if (role === kept) {
        return combined;
      } else {
        return {
          ...role,
          ...(otherTypes.includes(role.inboxRecipientsFromRoleType) ? {inboxRecipientsFromRoleType: kept.type} : {}),
          ...(role.inboxVisibleToRoleTypes ? {inboxVisibleToRoleTypes: roleTypesFollowingCombine(role.inboxVisibleToRoleTypes, otherTypes, kept.type)} : {})
        };
      }
    });
}
