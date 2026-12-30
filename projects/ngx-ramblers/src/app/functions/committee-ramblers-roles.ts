import { sortBy, uniq } from "es-toolkit/compat";
import {
  CommitteeMember,
  CommitteeRoleChange,
  CommitteeRoleChangeKind,
  committeeRoleTypeFromDescription,
  derivedRoleTypeAddress,
  EmailDerivation,
  PersonChanges,
  reassignCommitteeRoleMember,
  RejectedRamblersRole,
  RoleType,
  uniqueCommitteeRoleType,
  WEBPAGE_EDITOR_DESCRIPTION
} from "../models/committee.model";
import { Member } from "../models/member.model";
import { DEFAULT_COMMITTEE_VOLUNTEER_ROLE_NAMES, VolunteerSettingsConfig } from "../models/system.model";
import { memberFullName } from "./member-names";
import { joinedWithAmpersand, toDotCase } from "./strings";
import { volunteerRoleCounts, volunteerRoleList } from "./volunteer-roles";

const AREA_ROLE = /^area\s/i;
const GROUP_PREFIX = /^group\s+/i;
const WEBMASTER = "webmaster";
const WEBPAGE_EDITOR = WEBPAGE_EDITOR_DESCRIPTION.toLowerCase();
export const TECHNICAL_SUPPORT_RAMBLERS_ROLE = "Group Technical Support";

export function normalisedCommitteeRoleName(name: string): string {
  return (name || "")
    .toLowerCase()
    .replace(/^(group|area)\s+/, "")
    .replace(/co-ordinator/g, "coordinator")
    .replace(/\bwalks? programme coordinator\b/g, "walks coordinator")
    .replace(/\bchair(?:man|person|woman)\b/g, "chair")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function currentCommitteeRoleName(name: string): string {
  return normalisedCommitteeRoleName(name) === WEBMASTER ? WEBPAGE_EDITOR_DESCRIPTION : name;
}

export function committeeRoleDescriptionFor(ramblersRole: string): string {
  return ramblersRole.replace(GROUP_PREFIX, "").trim();
}

export function committeeVolunteerRoles(volunteers: VolunteerSettingsConfig | null | undefined, loadedRoles: string[], groupSite: boolean): string[] {
  if (volunteers?.committeeRoles) {
    return volunteers.committeeRoles;
  } else {
    return loadedRoles
      .filter(role => DEFAULT_COMMITTEE_VOLUNTEER_ROLE_NAMES.includes(normalisedCommitteeRoleName(role)))
      .filter(role => !groupSite || !AREA_ROLE.test(role));
  }
}

export function ramblersCommitteeRoles(members: Member[], volunteers: VolunteerSettingsConfig | null | undefined, groupSite: boolean): string[] {
  const loadedRoles = volunteerRoleCounts(members).map(count => count.role);
  const committeeRoles = committeeVolunteerRoles(volunteers, loadedRoles, groupSite);
  return loadedRoles.filter(role => committeeRoles.includes(role));
}

function rolePriority(ramblersRole: string): number {
  const index = DEFAULT_COMMITTEE_VOLUNTEER_ROLE_NAMES.indexOf(normalisedCommitteeRoleName(ramblersRole));
  return index === -1 ? DEFAULT_COMMITTEE_VOLUNTEER_ROLE_NAMES.length : index;
}

export function orderedRamblersRoles(ramblersRoles: string[]): string[] {
  return sortBy(uniq(ramblersRoles), [ramblersRole => rolePriority(ramblersRole), ramblersRole => ramblersRole.toLowerCase()]);
}

export function committeeRoleDescriptionFromRamblersRoles(ramblersRoles: string[]): string {
  const parts = (ramblersRoles ?? []).map(ramblersRole => committeeRoleDescriptionFor(ramblersRole)).filter(part => !!part);
  return joinedWithAmpersand(parts);
}

function editableRoles(roles: CommitteeMember[]): CommitteeMember[] {
  return (roles ?? []).filter(role => role.roleType !== RoleType.SYSTEM_ROLE);
}

function heldRamblersRoles(member: Member | null | undefined, ramblersRoles: string[]): string[] {
  const held = member ? volunteerRoleList(member) : [];
  return ramblersRoles.filter(ramblersRole => held.includes(ramblersRole));
}

function rejectedPair(rejections: RejectedRamblersRole[], ramblersRole: string, memberId: string | null): boolean {
  return rejections.some(rejection => rejection.ramblersRole === ramblersRole && (rejection.memberId ?? null) === (memberId ?? null));
}

export function committeeRoleChangeRejected(change: CommitteeRoleChange, rejections: RejectedRamblersRole[] | null | undefined): boolean {
  return change.ramblersRoleNames.length > 0 && change.ramblersRoleNames.every(ramblersRole => rejectedPair(rejections ?? [], ramblersRole, change.memberId));
}

export function rejectedRamblersRoles(change: CommitteeRoleChange, rejectedAt: number): RejectedRamblersRole[] {
  return change.ramblersRoleNames.map(ramblersRole => ({ramblersRole, memberId: change.memberId ?? null, rejectedAt}));
}

function roleChange(kind: CommitteeRoleChangeKind, ramblersRoleNames: string[], role: CommitteeMember | null, memberId: string | null, memberName: string | null, previousHolder: string | null = null): CommitteeRoleChange {
  return {
    kind,
    ramblersRole: ramblersRoleNames.join(", "),
    ramblersRoleNames,
    roleType: role?.type ?? null,
    description: role?.description ?? committeeRoleDescriptionFromRamblersRoles(ramblersRoleNames),
    memberId,
    memberName,
    previousHolder
  };
}

function describedAsRamblersRole(role: CommitteeMember, ramblersRole: string): boolean {
  const description = normalisedCommitteeRoleName(role.description);
  const ramblersName = normalisedCommitteeRoleName(ramblersRole);
  return description === ramblersName || (role.vacant && description === WEBMASTER && ramblersName === WEBPAGE_EDITOR);
}

export function vacantRoleTypesNotListed(roles: CommitteeMember[], members: Member[], groupSite: boolean): string[] {
  const loadedRoles = volunteerRoleCounts(members).map(count => count.role);
  const relevantRoles = loadedRoles.filter(ramblersRole => !groupSite || !AREA_ROLE.test(ramblersRole));
  const listed = (role: CommitteeMember) => relevantRoles.some(ramblersRole => (role.ramblersRoleNames ?? []).includes(ramblersRole) || describedAsRamblersRole(role, ramblersRole));
  return loadedRoles.length === 0 ? [] : editableRoles(roles)
    .filter(role => role.vacant && !!role.type && !!role.description && !listed(role))
    .map(role => role.type);
}

function takeoverRole(roles: CommitteeMember[], members: Member[], ramblersRoles: string[], held: string[], claimedRoleTypes: string[]): CommitteeMember | null {
  const unclaimed = editableRoles(roles).filter(role => !claimedRoleTypes.includes(role.type));
  const linkedToHeld = (role: CommitteeMember) => (role.ramblersRoleNames ?? []).some(ramblersRole => held.includes(ramblersRole));
  const holderGaveUpLinkedRoles = (role: CommitteeMember) => heldRamblersRoles(members.find(member => member.id === role.memberId), role.ramblersRoleNames ?? []).length === 0;
  const vacantLinked = unclaimed.find(role => role.vacant && linkedToHeld(role));
  const handedOverLinked = unclaimed.find(role => !role.vacant && linkedToHeld(role) && holderGaveUpLinkedRoles(role));
  const formerHolderLeft = (role: CommitteeMember) => role.vacant || heldRamblersRoles(members.find(member => member.id === role.memberId), ramblersRoles).length === 0;
  const describedAs = unclaimed.find(role => !role.ramblersRoleNames?.length && formerHolderLeft(role)
    && held.some(ramblersRole => describedAsRamblersRole(role, ramblersRole)));
  return vacantLinked ?? handedOverLinked ?? describedAs ?? null;
}

function personChanges(roles: CommitteeMember[], members: Member[], ramblersRoles: string[], rejections: RejectedRamblersRole[], person: Member, result: PersonChanges): PersonChanges {
  const held = orderedRamblersRoles(heldRamblersRoles(person, ramblersRoles).filter(ramblersRole => !rejectedPair(rejections, ramblersRole, person.id)));
  const name = memberFullName(person);
  const ownRole = editableRoles(roles).find(role => !role.vacant && role.memberId === person.id) ?? null;
  if (held.length === 0) {
    return result;
  } else if (ownRole) {
    const toLink = held.filter(ramblersRole => !(ownRole.ramblersRoleNames ?? []).includes(ramblersRole) && !describedAsRamblersRole(ownRole, ramblersRole));
    return {...result, changes: [...result.changes, ...toLink.map(ramblersRole => roleChange(CommitteeRoleChangeKind.LINK, [ramblersRole], ownRole, person.id, name))]};
  } else {
    const takeover = takeoverRole(roles, members, ramblersRoles, held, result.claimedRoleTypes);
    if (takeover) {
      const assign = roleChange(CommitteeRoleChangeKind.ASSIGN, held, takeover, person.id, name, takeover.vacant ? null : takeover.fullName || null);
      return {changes: [...result.changes, assign], claimedRoleTypes: [...result.claimedRoleTypes, takeover.type]};
    } else {
      return {...result, changes: [...result.changes, roleChange(CommitteeRoleChangeKind.CREATE, held, null, person.id, name)]};
    }
  }
}

function departedChanges(roles: CommitteeMember[], members: Member[], ramblersRoles: string[]): CommitteeRoleChange[] {
  return editableRoles(roles)
    .filter(role => !role.vacant && role.ramblersRoleNames?.length)
    .flatMap(role => {
      const holder = members.find(member => member.id === role.memberId) ?? null;
      const stillHeld = holder ? volunteerRoleList(holder) : [];
      const stale = role.ramblersRoleNames.filter(ramblersRole => !stillHeld.includes(ramblersRole));
      if (stale.length === 0) {
        return [];
      } else if (heldRamblersRoles(holder, ramblersRoles).length === 0) {
        return [roleChange(CommitteeRoleChangeKind.VACATE, role.ramblersRoleNames, role, role.memberId ?? null, role.fullName || null, role.fullName || null)];
      } else {
        return stale.map(ramblersRole => roleChange(CommitteeRoleChangeKind.UNLINK, [ramblersRole], role, role.memberId ?? null, role.fullName || null));
      }
    });
}

export function committeeRoleChanges(roles: CommitteeMember[], members: Member[], ramblersRoles: string[], rejections: RejectedRamblersRole[] = []): CommitteeRoleChange[] {
  if (volunteerRoleCounts(members).length === 0) {
    return [];
  } else {
    const people = sortBy(members.filter(member => heldRamblersRoles(member, ramblersRoles).length > 0), member => memberFullName(member));
    const arrivals = people.reduce((result, person) => personChanges(roles, members, ramblersRoles, rejections ?? [], person, result), {changes: [], claimedRoleTypes: []} as PersonChanges);
    const departures = departedChanges(roles, members, ramblersRoles)
      .filter(change => !arrivals.claimedRoleTypes.includes(change.roleType))
      .filter(change => !committeeRoleChangeRejected(change, rejections));
    return [...arrivals.changes, ...departures];
  }
}

function withRamblersRoleNames(role: CommitteeMember, ramblersRoleNames: string[]): CommitteeMember {
  const customDescription = role.customDescription ?? (!!role.description && role.description !== committeeRoleDescriptionFromRamblersRoles(role.ramblersRoleNames ?? []));
  const description = customDescription || ramblersRoleNames.length === 0 ? role.description : committeeRoleDescriptionFromRamblersRoles(ramblersRoleNames);
  return {...role, ramblersRoleNames, customDescription, description};
}

function assignedRole(role: CommitteeMember, change: CommitteeRoleChange, baseDomain: string | null): CommitteeMember {
  const reassigned = reassignCommitteeRoleMember(role, role.memberId ?? null, change.memberId, change.memberName);
  const fullNameEmail = role.emailDerivation === EmailDerivation.FULL_NAME && baseDomain ? `${toDotCase(change.memberName)}@${baseDomain}` : null;
  const linked = withRamblersRoleNames(reassigned, uniq([...(role.ramblersRoleNames ?? []), ...change.ramblersRoleNames]));
  return {...linked, vacant: false, email: fullNameEmail ?? reassigned.email};
}

function newCommitteeRole(roles: CommitteeMember[], ramblersRoleNames: string[], memberId: string | null, memberName: string | null, baseDomain: string | null): CommitteeMember {
  const description = committeeRoleDescriptionFromRamblersRoles(ramblersRoleNames);
  const role: CommitteeMember = {
    type: uniqueCommitteeRoleType(committeeRoleTypeFromDescription(description), roles.map(existing => existing.type)),
    description,
    roleType: RoleType.COMMITTEE_MEMBER,
    emailDerivation: EmailDerivation.ROLE,
    memberId,
    fullName: memberName,
    vacant: !memberId,
    email: null,
    ramblersRoleNames,
    customDescription: false
  };
  return {...role, email: baseDomain ? derivedRoleTypeAddress(role, baseDomain) : null};
}

function createdRole(roles: CommitteeMember[], change: CommitteeRoleChange, baseDomain: string | null): CommitteeMember {
  return {...newCommitteeRole(roles, change.ramblersRoleNames, change.memberId, change.memberName, baseDomain), vacant: false};
}

export function vacantTechnicalSupportRole(roles: CommitteeMember[], baseDomain: string | null): CommitteeMember {
  return newCommitteeRole(roles, [TECHNICAL_SUPPORT_RAMBLERS_ROLE], null, null, baseDomain);
}

export function committeeRolesWithChange(roles: CommitteeMember[], change: CommitteeRoleChange, baseDomain: string | null): CommitteeMember[] {
  if (change.kind === CommitteeRoleChangeKind.CREATE) {
    return [...roles, createdRole(roles, change, baseDomain)];
  } else {
    return roles.map(role => {
      if (role.type !== change.roleType) {
        return role;
      } else if (change.kind === CommitteeRoleChangeKind.VACATE) {
        return {...role, vacant: true, memberId: null, fullName: null};
      } else if (change.kind === CommitteeRoleChangeKind.LINK) {
        return withRamblersRoleNames(role, uniq([...(role.ramblersRoleNames ?? []), ...change.ramblersRoleNames]));
      } else if (change.kind === CommitteeRoleChangeKind.UNLINK) {
        return withRamblersRoleNames(role, (role.ramblersRoleNames ?? []).filter(ramblersRole => !change.ramblersRoleNames.includes(ramblersRole)));
      } else {
        return assignedRole(role, change, baseDomain);
      }
    });
  }
}

export function committeeRolesWithChanges(roles: CommitteeMember[], changes: CommitteeRoleChange[], baseDomain: string | null): CommitteeMember[] {
  return changes.reduce((updated, change) => committeeRolesWithChange(updated, change, baseDomain), roles ?? []);
}

export function committeeRoleWithRamblersRoleNames(role: CommitteeMember, ramblersRoleNames: string[]): CommitteeMember {
  return withRamblersRoleNames(role, ramblersRoleNames);
}

export function committeeRoleWithGeneratedDescription(role: CommitteeMember): CommitteeMember {
  return {...role, customDescription: false, description: committeeRoleDescriptionFromRamblersRoles(role.ramblersRoleNames ?? []) || role.description};
}

export function committeeRoleChangeActionLabel(change: CommitteeRoleChange): string {
  if (change.kind === CommitteeRoleChangeKind.CREATE) {
    return "Add role";
  } else if (change.kind === CommitteeRoleChangeKind.VACATE) {
    return "Mark vacant";
  } else if (change.kind === CommitteeRoleChangeKind.LINK) {
    return "Link to this role";
  } else if (change.kind === CommitteeRoleChangeKind.UNLINK) {
    return "Remove from this role";
  } else {
    return "Assign";
  }
}

export function committeeRoleChangeChipText(change: CommitteeRoleChange): string {
  if (change.kind === CommitteeRoleChangeKind.ASSIGN) {
    return `${change.memberName} as ${change.ramblersRole}`;
  } else if (change.kind === CommitteeRoleChangeKind.VACATE || change.kind === CommitteeRoleChangeKind.UNLINK) {
    return `No longer ${change.ramblersRole}`;
  } else {
    return change.ramblersRole;
  }
}

export function committeeRoleChangeSummary(change: CommitteeRoleChange): string {
  if (change.kind === CommitteeRoleChangeKind.CREATE) {
    return `Ramblers lists ${change.memberName} as ${change.ramblersRole}, and they have no committee role yet.`;
  } else if (change.kind === CommitteeRoleChangeKind.VACATE) {
    return `Ramblers no longer lists ${change.memberName} as ${change.ramblersRole}. Marking the role vacant keeps its addresses for whoever takes over.`;
  } else if (change.kind === CommitteeRoleChangeKind.UNLINK) {
    return `Ramblers no longer lists ${change.memberName} as ${change.ramblersRole}.`;
  } else if (change.kind === CommitteeRoleChangeKind.LINK) {
    return `Ramblers lists ${change.memberName} as ${change.ramblersRole}.`;
  } else {
    return `Ramblers lists ${change.memberName} as ${change.ramblersRole}${change.previousHolder ? `, replacing ${change.previousHolder}` : ""}.`;
  }
}
