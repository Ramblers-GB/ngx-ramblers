import { Member, WALK_LEADER_VOLUNTEER_ROLE, WalkLeaderSource } from "../models/member.model";

export function walkLeaderSource(salesforceEnabled: boolean | null | undefined): WalkLeaderSource {
  return salesforceEnabled === true ? WalkLeaderSource.HEAD_OFFICE : WalkLeaderSource.WALKS_PROGRAMME;
}

export function memberLeadsWalks(member: Pick<Member, "walkLeader" | "ramblersVolunteerRoles">): boolean {
  return member?.walkLeader === true
    || (member?.ramblersVolunteerRoles ?? []).some(role => (role?.roleName ?? "").toLowerCase() === WALK_LEADER_VOLUNTEER_ROLE.toLowerCase());
}

export function memberInWalksProgramme(member: Pick<Member, "id" | "displayName">, walkLeaderIds: Set<string> | null): boolean {
  return !!walkLeaderIds && (walkLeaderIds.has(member?.id) || walkLeaderIds.has(member?.displayName));
}
