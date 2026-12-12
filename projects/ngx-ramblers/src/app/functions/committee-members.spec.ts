import { describe, expect, it } from "vitest";
import {
  additionalEmailsFromMailboxList,
  applyCommitteeRoleDefaultSender,
  BuiltInRole,
  CommitteeMailboxKind,
  CommitteeMember,
  committeeMailboxKind,
  committeeRoleMatchingEmail,
  RoleType,
  roleEmailAddresses
} from "../models/committee.model";
import { ComposerSenderKind } from "../models/email-composer.model";
import { composerSenderIdentities } from "./email-composer";
import {
  committeeAssignedEmailsForMemberId,
  committeeAssignedMailboxGroupsForMemberId,
  committeeMembersSettingsQueryParams,
  committeeMemberTrackKey,
  committeeOutboundEmailQueryParams,
  committeeMemberNameAndRole,
  committeeRoleEmailDiffersFromPersonal,
  committeeRoleForMemberId,
  committeeRoleList,
  memberHoldsCommitteeRole,
  memberRecordId,
  outboundEmailForMember,
  outboundEmailForRecipient,
  remapAddressEmailsToCommitteeRoles,
  uniqueCommitteeMembersByType,
  assignedMemberId,
  committeeMembersCriteria,
  roleHolderNotMarkedCommittee,
  rolesWithOneContactUs
} from "./committee-members";

function member(type: string, fullName: string, memberId?: string) {
  return {type, fullName, email: `${type}@example.com`, description: type, roleType: RoleType.COMMITTEE_MEMBER, memberId};
}

describe("assignedMemberId", () => {
  it("treats the none placeholder and empty values as unassigned", () => {
    expect(assignedMemberId("(none)")).toBeNull();
    expect(assignedMemberId("")).toBeNull();
    expect(assignedMemberId(null)).toBeNull();
  });

  it("keeps a real member id", () => {
    expect(assignedMemberId("66eb40104a710c2e0e399d97")).toBe("66eb40104a710c2e0e399d97");
  });
});

describe("uniqueCommitteeMembersByType", () => {

  it("keeps the first role when two members share a type", () => {
    const unique = uniqueCommitteeMembersByType([
      member("support", "Tom"),
      member("chair", "Liz"),
      member("support", "Nick", "nick-id")
    ]);
    expect(unique.map(role => role.fullName)).toEqual(["Tom", "Liz"]);
  });
});

describe("committeeMembersSettingsQueryParams", () => {

  it("opens the role outbound email tab when a single role type is given", () => {
    expect(committeeMembersSettingsQueryParams("ngx-project-lead")).toEqual(committeeOutboundEmailQueryParams("ngx-project-lead"));
  });

  it("opens the committee members tab when no single role applies", () => {
    expect(committeeMembersSettingsQueryParams(null)).toEqual({tab: "committee-members"});
  });
});

describe("committeeRoleList", () => {

  it("joins role descriptions with commas", () => {
    expect(committeeRoleList([
      {roleType: "ngx-project-lead", roleDescription: "NGX Project Lead", fullName: "Nick", addresses: []},
      {roleType: "treasurer", roleDescription: "Treasurer", fullName: "Sam", addresses: []}
    ])).toEqual("NGX Project Lead, Treasurer");
  });
});

describe("additionalEmailsFromMailboxList", () => {

  it("stores every address except the default sender so the list survives a reload", () => {
    expect(additionalEmailsFromMailboxList([
      "member.one@ngx-ramblers.org.uk",
      "system-administrator@ngx-ramblers.org.uk",
      "ngx-project-lead@ngx-ramblers.org.uk"
    ], "member.one@ngx-ramblers.org.uk")).toEqual([
      "system-administrator@ngx-ramblers.org.uk",
      "ngx-project-lead@ngx-ramblers.org.uk"
    ]);
    expect(additionalEmailsFromMailboxList([
      "member.one@ngx-ramblers.org.uk",
      "system-administrator@ngx-ramblers.org.uk",
      "ngx-project-lead@ngx-ramblers.org.uk"
    ], "member.one@ngx-ramblers.org.uk", ["system-administrator@ngx-ramblers.org.uk"])).toEqual([
      "ngx-project-lead@ngx-ramblers.org.uk"
    ]);
  });

});

describe("composerSenderIdentities", () => {

  it("lists only committee addresses assigned to the member", () => {
    const chairman = member("chairman", "Liz Chair", "liz-id");
    const identities = composerSenderIdentities({
      contactEmail: "liz@gmail.com",
      contactName: "Liz Chair",
      roles: [chairman],
      memberId: "liz-id"
    });
    expect(identities.map(identity => identity.email)).toEqual(["chairman@example.com", "liz.chair@example.com"]);
    expect(identities[0].kind).toEqual(ComposerSenderKind.COMMITTEE_ROLE);
  });

  it("does not duplicate the contact email when it is already a committee address", () => {
    const chairman = member("chairman", "Liz Chair", "liz-id");
    const identities = composerSenderIdentities({
      contactEmail: "chairman@example.com",
      contactName: "Liz Chair",
      roles: [chairman],
      memberId: "liz-id"
    });
    expect(identities.filter(identity => identity.email.toLowerCase() === "chairman@example.com")).toHaveLength(1);
  });

  it("offers every mapped committee member when selection is deferred until composing", () => {
    const chairman = member("chairman", "Liz Chair", "liz-id");
    const walks = member("walks", "Sam Walks", "sam-id");
    const identities = composerSenderIdentities({
      contactEmail: "liz@gmail.com",
      contactName: "Liz Chair",
      roles: [chairman, walks],
      memberId: "liz-id",
      allCommitteeMembers: true
    });
    expect(identities.map(identity => identity.email)).toEqual(["chairman@example.com", "walks@example.com"]);
    expect(identities.map(identity => identity.name)).toEqual(["chairman (Liz Chair)", "walks (Sam Walks)"]);
  });

  it("labels each option exactly as the email will arrive", () => {
    const chairman = member("chairman", "Liz Chair", "liz-id");
    const identities = composerSenderIdentities({
      contactEmail: "liz@gmail.com",
      contactName: "Liz Chair",
      roles: [chairman],
      memberId: "liz-id"
    });
    identities.forEach(identity => expect(identity.label).toEqual(`${identity.name} <${identity.email}>`));
    expect(identities[0].name).toEqual("chairman (Liz Chair)");
  });

  it("names the person actually sending when they share a role mailbox they do not hold", () => {
    const chairman = {...member("chairman", "Liz Chair", "liz-id"), inboxRecipients: [{memberId: "sam-id", email: null, notify: false}]};
    const identities = composerSenderIdentities({
      contactEmail: "sam@gmail.com",
      contactName: "Sam Walks",
      roles: [chairman],
      memberId: "sam-id"
    });
    expect(identities.map(identity => identity.label)).toContain("chairman (Sam Walks) <chairman@example.com>");
  });
});

describe("committeeMemberTrackKey", () => {

  it("distinguishes two members who share a role type", () => {
    const tom = member("support", "Tom", "tom-id");
    const nick = member("support", "Nick", "nick-id");
    expect(committeeMemberTrackKey(tom)).not.toEqual(committeeMemberTrackKey(nick));
  });
});

describe("committeeMemberNameAndRole", () => {

  it("joins a person and their role", () => {
    expect(committeeMemberNameAndRole(member("chair", "Alex Reed"))).toEqual("Alex Reed - chair");
  });

  it("uses only the role title when the name is missing", () => {
    expect(committeeMemberNameAndRole({
      ...member("walks", ""),
      fullName: null as unknown as string,
      description: "Walks Coordinator"
    })).toEqual("Walks Coordinator");
  });
});

describe("outboundEmailForMember", () => {

  const chairman = member("chairman", "Liz Chair", "liz-id");
  const walks = member("walks", "Sam Walks", "sam-id");
  const vacant = {...member("secretary", "Nobody"), memberId: "empty-id", email: ""};

  it("uses the role address when the member holds a role with an email", () => {
    expect(outboundEmailForMember({id: "liz-id", email: "liz@gmail.com"}, [chairman, walks])).toEqual("chairman@example.com");
  });

  it("uses the walks mailbox for a walks coordinator with a personal address", () => {
    expect(outboundEmailForMember({id: "sam-id", email: "sam.walks@gmail.com"}, [chairman, walks])).toEqual("walks@example.com");
  });

  it("reads the mongo id rather than member.memberId on the member record", () => {
    expect(memberRecordId({id: "liz-id", memberId: undefined})).toEqual("liz-id");
    expect(committeeRoleForMemberId([chairman], "liz-id")?.type).toEqual("chairman");
  });

  it("falls back to the personal address when they hold no role", () => {
    expect(outboundEmailForMember({id: "walker-id", email: "walker@gmail.com"}, [chairman])).toEqual("walker@gmail.com");
  });

  it("falls back to the personal address when the role has no email", () => {
    expect(outboundEmailForMember({id: "empty-id", email: "secretary@gmail.com"}, [vacant])).toEqual("secretary@gmail.com");
  });

  it("uses the first role that has an email when the member holds more than one", () => {
    const second = member("treasurer", "Liz Chair", "liz-id");
    expect(outboundEmailForMember({id: "liz-id", email: "liz@gmail.com"}, [chairman, second])).toEqual("chairman@example.com");
  });

  it("is true only when the role address is different from the personal address", () => {
    expect(committeeRoleEmailDiffersFromPersonal({id: "liz-id", email: "liz@gmail.com"}, [chairman])).toEqual(true);
    expect(committeeRoleEmailDiffersFromPersonal({id: "liz-id", email: "chairman@example.com"}, [chairman])).toEqual(false);
    expect(committeeRoleEmailDiffersFromPersonal({id: "walker-id", email: "walker@gmail.com"}, [chairman])).toEqual(false);
  });

  it("lists every committee address assigned to a member, including extras on the role", () => {
    const chair = {...chairman, description: "Chairman", additionalEmails: ["chair-extra@example.com"]};
    const emails = committeeAssignedEmailsForMemberId([chair, walks], "liz-id").map(entry => entry.email);
    expect(emails).toContain("chairman@example.com");
    expect(emails).toContain("chair-extra@example.com");
    expect(committeeAssignedEmailsForMemberId([chair, walks], "walker-id")).toEqual([]);
  });

  it("groups assigned addresses under the role and labels how each one is used", () => {
    const chair = {
      ...chairman,
      description: "Chairman",
      additionalEmails: ["chair-extra@example.com"]
    };
    const groups = committeeAssignedMailboxGroupsForMemberId([chair, walks], "liz-id");
    expect(groups).toHaveLength(1);
    expect(groups[0].roleDescription).toEqual("Chairman");
    expect(groups[0].addresses).toEqual([
      {email: "chairman@example.com", kind: CommitteeMailboxKind.DEFAULT_SENDER, generated: true},
      {email: "liz.chair@example.com", kind: CommitteeMailboxKind.MEMBER_NAME, generated: true},
      {email: "chair-extra@example.com", kind: CommitteeMailboxKind.EXTRA, generated: false}
    ]);
    expect(committeeMailboxKind(chair, "chairman@example.com")).toEqual(CommitteeMailboxKind.DEFAULT_SENDER);
    expect(committeeMailboxKind(chair, "liz.chair@example.com")).toEqual(CommitteeMailboxKind.MEMBER_NAME);
    expect(committeeMailboxKind(chair, "chair-extra@example.com")).toEqual(CommitteeMailboxKind.EXTRA);
  });

  it("switches the default sender to an extra address on the role", () => {
    const chair = {
      ...chairman,
      description: "Chairman",
      additionalEmails: ["chair-extra@example.com"]
    };
    const updated = applyCommitteeRoleDefaultSender(chair, "chair-extra@example.com");
    expect(updated.email).toEqual("chair-extra@example.com");
    expect(committeeMailboxKind(updated, "chair-extra@example.com")).toEqual(CommitteeMailboxKind.DEFAULT_SENDER);
    expect(committeeMailboxKind(updated, "chairman@example.com")).toEqual(CommitteeMailboxKind.ROLE_NAME);
  });

  it("keeps a previous extra default when switching back to a generated address", () => {
    const chair = {
      ...chairman,
      description: "Chairman",
      additionalEmails: ["chair-extra@example.com"]
    };
    const extraDefault = applyCommitteeRoleDefaultSender(chair, "chair-extra@example.com");
    const restored = applyCommitteeRoleDefaultSender(extraDefault, chair.email);
    expect(restored.email).toEqual(chair.email);
    expect(restored.additionalEmails).toContain("chair-extra@example.com");
    const emails = committeeAssignedMailboxGroupsForMemberId([restored], "liz-id")[0].addresses.map(item => item.email);
    expect(emails).toContain("chairman@example.com");
    expect(emails).toContain("liz.chair@example.com");
    expect(emails).toContain("chair-extra@example.com");
  });

  it("does not drop extras when the default sender moves between extra addresses", () => {
    const chair = {
      ...chairman,
      description: "Chairman",
      additionalEmails: ["chair-extra@example.com", "chair-other@example.com"]
    };
    const first = applyCommitteeRoleDefaultSender(chair, "chair-extra@example.com");
    const second = applyCommitteeRoleDefaultSender(first, "chair-other@example.com");
    const emails = roleEmailAddresses(second);
    expect(second.email).toEqual("chair-other@example.com");
    expect(emails).toContain("chair-extra@example.com");
    expect(emails).toContain("chair-other@example.com");
    expect(emails).toContain("chairman@example.com");
    expect(second.additionalEmails).toContain("chair-extra@example.com");
  });

  it("treats a member as a committee holder only when they are assigned to a role", () => {
    expect(memberHoldsCommitteeRole({id: "liz-id"}, [chairman, walks])).toEqual(true);
    expect(memberHoldsCommitteeRole({id: "walker-id"}, [chairman, walks])).toEqual(false);
  });

  it("rewrites a booking attendee matched by member id or by personal email", () => {
    expect(outboundEmailForRecipient({
      memberId: "liz-id",
      email: "liz@gmail.com",
      roles: [chairman],
      members: [{id: "liz-id", email: "liz@gmail.com"}]
    })).toEqual("chairman@example.com");
    expect(outboundEmailForRecipient({
      memberId: null,
      email: "liz@gmail.com",
      roles: [chairman],
      members: [{id: "liz-id", email: "liz@gmail.com"}]
    })).toEqual("chairman@example.com");
    expect(outboundEmailForRecipient({
      memberId: null,
      email: "guest@gmail.com",
      roles: [chairman],
      members: [{id: "liz-id", email: "liz@gmail.com"}]
    })).toEqual("guest@gmail.com");
  });

  it("rewrites a recipient list of personal addresses to role mailboxes", () => {
    expect(remapAddressEmailsToCommitteeRoles(
      [{email: "liz@gmail.com", name: "Liz"}, {email: "guest@gmail.com", name: "Guest"}],
      [chairman],
      [{id: "liz-id", email: "liz@gmail.com"}]
    )).toEqual([{email: "chairman@example.com", name: "Liz"}, {email: "guest@gmail.com", name: "Guest"}]);
  });
});

describe("committeeRoleMatchingEmail", () => {

  function role(overrides: Partial<CommitteeMember>): CommitteeMember {
    return {
      description: "NGX Project Lead",
      email: "member.one@ngx-ramblers.org.uk",
      fullName: "Nick Barrett",
      type: "ngx-project-lead",
      roleType: RoleType.COMMITTEE_MEMBER,
      nameAndDescription: "NGX Project Lead (Nick Barrett)",
      ...overrides
    };
  }

  const projectLead = role({
    additionalEmails: [
      "ngx-project-lead@ngx-ramblers.org.uk",
      "nix@ngx-ramblers.org.uk",
      "asd@ngx-ramblers.org.uk",
      "dddd@ngx-ramblers.org.uk"
    ]
  });
  const membership = role({
    description: "Membership Co-ordinator",
    email: "membership@ngx-ramblers.org.uk",
    fullName: "NGX Membership",
    type: "membership-co-ordinator",
    additionalEmails: []
  });
  const roles = [projectLead, membership];

  it("maps the stored default sender", () => {
    expect(committeeRoleMatchingEmail(roles, "member.one@ngx-ramblers.org.uk")?.type).toEqual("ngx-project-lead");
  });

  it("maps the generated role-type address", () => {
    expect(committeeRoleMatchingEmail(roles, "ngx-project-lead@ngx-ramblers.org.uk")?.type).toEqual("ngx-project-lead");
  });

  it("labels the default sender, role-name address and extras on the project lead role", () => {
    expect(committeeMailboxKind(projectLead, "member.one@ngx-ramblers.org.uk")).toEqual(CommitteeMailboxKind.DEFAULT_SENDER);
    expect(committeeMailboxKind(projectLead, "ngx-project-lead@ngx-ramblers.org.uk")).toEqual(CommitteeMailboxKind.ROLE_NAME);
    expect(committeeMailboxKind(projectLead, "nix@ngx-ramblers.org.uk")).toEqual(CommitteeMailboxKind.EXTRA);
  });

  it("maps extra mailbox addresses stored on the role", () => {
    expect(committeeRoleMatchingEmail(roles, "nix@ngx-ramblers.org.uk")?.type).toEqual("ngx-project-lead");
    expect(committeeRoleMatchingEmail(roles, "asd@ngx-ramblers.org.uk")?.type).toEqual("ngx-project-lead");
    expect(committeeRoleMatchingEmail(roles, "dddd@ngx-ramblers.org.uk")?.type).toEqual("ngx-project-lead");
  });

  it("maps the generated full-name address even when it is not the default sender", () => {
    const walks = role({
      description: "Walks Co-ordinator",
      email: "walks@ngx-ramblers.org.uk",
      fullName: "Jane Doe",
      type: "walks-co-ordinator",
      additionalEmails: []
    });
    expect(committeeRoleMatchingEmail([walks], "jane.doe@ngx-ramblers.org.uk")?.type).toEqual("walks-co-ordinator");
  });

  it("does not map an address that belongs to no role", () => {
    expect(committeeRoleMatchingEmail(roles, "nobody@ngx-ramblers.org.uk")).toEqual(null);
  });
});

describe("rolesWithOneContactUs", () => {
  const contactUs: CommitteeMember = {type: "contact-us", roleType: RoleType.SYSTEM_ROLE, description: "Contact Us", fullName: "Contact Us", email: "contact-us@example.org.uk", builtInRoleMappings: [BuiltInRole.CONTACT_US]} as CommitteeMember;
  const membership: CommitteeMember = {type: "membership", roleType: RoleType.COMMITTEE_MEMBER, description: "Membership Secretary", fullName: "Pat Smith", email: "membership@example.org.uk", builtInRoleMappings: [BuiltInRole.CONTACT_US, BuiltInRole.TREASURER]} as CommitteeMember;

  it("keeps a role mapped to Contact Us as itself and drops only that mapping when the site has a Contact Us role", () => {
    const roles = rolesWithOneContactUs([contactUs, membership]);
    expect(roles.map(role => role.type)).toEqual(["contact-us", "membership"]);
    expect(roles[1]).toEqual({...membership, builtInRoleMappings: [BuiltInRole.TREASURER]});
  });

  it("makes the first role mapped to Contact Us the Contact Us role when the site has none", () => {
    const roles = rolesWithOneContactUs([{...membership, builtInRoleMappings: [BuiltInRole.CONTACT_US]}, {...membership, type: "chair", builtInRoleMappings: [BuiltInRole.CONTACT_US]}]);
    expect(roles.map(role => [role.type, role.roleType, role.fullName])).toEqual([["contact-us", RoleType.SYSTEM_ROLE, "Contact Us"], ["chair", RoleType.COMMITTEE_MEMBER, "Pat Smith"]]);
    expect(roles.filter(role => role.builtInRoleMappings?.includes(BuiltInRole.CONTACT_US)).length).toEqual(1);
  });
});

describe("committeeMembersCriteria", () => {
  it("includes anyone who holds a role, whether or not they are marked as a Committee Member", () => {
    const holder = "64ee7a505d69af00140a8d01";
    expect(committeeMembersCriteria([member("chair", "Alex Reed", holder), member("walks", "Alex Reed", holder), member("social", "None", "(none)")]))
      .toEqual({$or: [{committee: {$eq: true}}, {_id: {$in: [holder]}}]});
    expect(committeeMembersCriteria([])).toEqual({committee: {$eq: true}});
  });
});

describe("roleHolderNotMarkedCommittee", () => {
  it("points out a committee role holder without the Committee Member flag, but not system roles, vacant roles or unknown holders", () => {
    const chair = member("chair", "Alex Reed", "64ee7a505d69af00140a8d01");
    expect(roleHolderNotMarkedCommittee(chair, {committee: undefined})).toBe(true);
    expect(roleHolderNotMarkedCommittee(chair, {committee: true})).toBe(false);
    expect(roleHolderNotMarkedCommittee(chair, null)).toBe(false);
    expect(roleHolderNotMarkedCommittee({...chair, vacant: true}, {committee: false})).toBe(false);
    expect(roleHolderNotMarkedCommittee({...chair, roleType: RoleType.SYSTEM_ROLE}, {committee: false})).toBe(false);
  });
});
