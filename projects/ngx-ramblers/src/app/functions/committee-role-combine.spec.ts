import { describe, expect, it } from "vitest";
import { BuiltInRole, CommitteeMember, EmailDerivation, roleEmailAddresses, roleMailboxExtras, RoleType } from "../models/committee.model";
import { CommitteeReferenceData } from "../services/committee/committee-reference-data";
import { combinedCommitteeRole, combiningSharesMail, roleMemberLooksWrong, rolesCombinableWith, roleSharesMemberByName, rolesWithCombined } from "./committee-role-combine";

const HOLDER = "64ee7a505d69af00140a8d01";
const OTHER = "64ee7a505d69af00140a8d02";
const DOMAIN = "group.example.org.uk";

function role(type: string, overrides: Partial<CommitteeMember> = {}): CommitteeMember {
  return {type, description: type, email: `${type}@${DOMAIN}`, fullName: "Alex Reed", memberId: HOLDER, vacant: false, roleType: RoleType.COMMITTEE_MEMBER, ...overrides};
}

const secretary = role("secretary", {description: "Secretary", email: `alex.reed@${DOMAIN}`, emailDerivation: EmailDerivation.FULL_NAME});
const walks = role("walks-co-ordinator", {description: "Walks Co-ordinator", email: `walks@${DOMAIN}`, additionalEmails: [`rambles@${DOMAIN}`], builtInRoleMappings: [BuiltInRole.WALKS_CO_ORDINATOR]});
const webmaster = role("webmaster", {description: "Webmaster"});
const treasurer = role("treasurer", {fullName: "Blair Lane", memberId: OTHER, inboxRecipientsFromRoleType: "webmaster", inboxVisibleToRoleTypes: ["walks-co-ordinator", "secretary"]});

describe("combining one person's committee roles", () => {
  it("offers only roles with the same member and the same name", () => {
    const wronglyLinked = role("chairman", {fullName: "Casey Dunn"});
    const support = role("ngx-support", {roleType: RoleType.SYSTEM_ROLE});
    const roles = [secretary, walks, wronglyLinked, support, treasurer, role("social", {vacant: true})];
    expect(rolesCombinableWith(secretary, roles)).toEqual([walks]);
    expect(rolesCombinableWith(wronglyLinked, roles)).toEqual([]);
    expect(rolesCombinableWith(support, roles)).toEqual([]);
    expect(rolesCombinableWith(role("social", {memberId: null}), [role("social", {memberId: null}), role("walks", {memberId: null})])).toEqual([]);
  });

  it("queries the member only on roles whose name does not match a shared member record", () => {
    const chairman = role("chairman", {fullName: "Casey Dunn"});
    const membership = role("membership", {fullName: "Drew Page"});
    expect([chairman, membership].map(item => roleMemberLooksWrong(item, [chairman, membership], "System Administrator"))).toEqual([true, true]);
    const roles = [secretary, walks, chairman];
    expect(roles.map(item => roleMemberLooksWrong(item, roles, "Alex Reed"))).toEqual([false, false, true]);
    expect(roles.map(item => roleMemberLooksWrong(item, roles, null))).toEqual([false, false, true]);
    expect(roleSharesMemberByName(chairman, roles)).toBe(false);
    expect(roleMemberLooksWrong(treasurer, [treasurer, secretary], "Blairina Lane")).toBe(false);
  });

  it("keeps every address, the main address and the special uses, and survives saving", () => {
    const combined = combinedCommitteeRole(secretary, [walks, webmaster], [secretary, walks, webmaster], DOMAIN);
    const saved = {...combined, additionalEmails: roleMailboxExtras(combined, DOMAIN)};
    expect(saved).toEqual(expect.objectContaining({type: "secretary", email: `alex.reed@${DOMAIN}`, description: "Secretary, Walks Co-ordinator & Webmaster", builtInRoleMappings: [BuiltInRole.WALKS_CO_ORDINATOR]}));
    expect([...roleEmailAddresses(saved, DOMAIN)].sort()).toEqual(["alex.reed", "rambles", "secretary", "walks", "walks-co-ordinator", "webmaster"].map(local => `${local}@${DOMAIN}`).sort());
  });

  it("points other roles' settings at the combined role", () => {
    const updated = rolesWithCombined([secretary, treasurer, walks, webmaster], secretary, [walks, webmaster], DOMAIN);
    expect(updated.map(item => item.type)).toEqual(["secretary", "treasurer"]);
    expect(updated[1]).toEqual(expect.objectContaining({inboxRecipientsFromRoleType: "secretary", inboxVisibleToRoleTypes: ["secretary"]}));
  });

  it("keeps links to the old role names working until another role takes the name", () => {
    const updated = rolesWithCombined([treasurer, secretary, walks, webmaster], secretary, [walks, webmaster], DOMAIN);
    const data = new CommitteeReferenceData(updated, [], null, null);
    expect(data.committeeMemberForRole("webmaster")?.type).toEqual("secretary");
    expect(data.committeeMemberForRole("walks")?.type).toEqual("secretary");
    expect(data.committeeMembersForRole("webmaster").map(item => item.type)).toEqual(["secretary"]);
    const split = new CommitteeReferenceData([...updated, webmaster], [], null, null);
    expect(split.committeeMemberForRole("webmaster")).toEqual(webmaster);
    expect(split.committeeMembersForRole("webmaster")).toEqual([webmaster]);
  });

  it("does not show a private mailbox to anyone who could not already see it", () => {
    const hidden = {...secretary, inboxVisibleToAllRoles: false, inboxVisibleToRoleTypes: ["chairman", "treasurer"]};
    const shared = {...walks, inboxVisibleToAllRoles: false, inboxVisibleToRoleTypes: ["treasurer", "social"]};
    expect(combinedCommitteeRole(webmaster, [hidden, shared], [], DOMAIN)).toEqual(expect.objectContaining({inboxVisibleToAllRoles: false, inboxVisibleToRoleTypes: ["treasurer"]}));
    expect(combinedCommitteeRole(secretary, [walks], [], DOMAIN).inboxVisibleToAllRoles).toBeUndefined();
  });

  it("keeps everyone who was notified, and says when mail will be shared", () => {
    const helped = {...webmaster, inboxRecipients: [{memberId: HOLDER, email: null, notify: true}, {memberId: OTHER, email: null, notify: true}]};
    expect(combinedCommitteeRole(secretary, [helped], [secretary, helped], DOMAIN).inboxRecipients).toEqual([{memberId: HOLDER, email: null, notify: true}, {memberId: OTHER, email: null, notify: true}]);
    expect(combiningSharesMail([secretary, helped])).toBe(true);
    expect(combiningSharesMail([secretary, walks])).toBe(false);
  });

  it("keeps notifying through another role when all the combined roles did", () => {
    const contact = role("contact-us", {roleType: RoleType.SYSTEM_ROLE, memberId: null, inboxRecipients: [{memberId: OTHER, email: null, notify: true}]});
    const viaContact = [secretary, walks].map(item => ({...item, inboxRecipientsFromRoleType: "contact-us"}));
    expect(combinedCommitteeRole(viaContact[0], [viaContact[1]], [contact, ...viaContact], DOMAIN).inboxRecipientsFromRoleType).toEqual("contact-us");
    const mixed = combinedCommitteeRole(viaContact[0], [webmaster], [contact, viaContact[0], webmaster], DOMAIN);
    expect(mixed.inboxRecipientsFromRoleType).toBeUndefined();
    expect(mixed.inboxRecipients).toEqual([{memberId: HOLDER, email: null, notify: false}, {memberId: OTHER, email: null, notify: true}]);
  });
});
