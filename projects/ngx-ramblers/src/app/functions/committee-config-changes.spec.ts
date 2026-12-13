import { describe, expect, it } from "vitest";
import { BuiltInRole, CommitteeConfig, CommitteeMember, EmailDerivation, HiddenMailboxReason, RoleType, roleWithoutMailboxAddress } from "../models/committee.model";
import { committeeConfigWithIncoming, mailboxesHiddenBy, roleDeletionConsequences, roleTypeMoves, roleTypeRenamesCombining, roleTypeRenamesWith, rolesWithReplacedRole } from "./committee-config-changes";

function role(type: string, overrides: Partial<CommitteeMember> = {}): CommitteeMember {
  return {type, description: type, email: `${type}@example.org.uk`, fullName: null, memberId: null, nameAndDescription: null, roleType: RoleType.COMMITTEE_MEMBER, ...overrides};
}

function config(roles: CommitteeMember[], overrides: Partial<CommitteeConfig> = {}): CommitteeConfig {
  return {roles, fileTypes: [], expenses: {costPerMile: 0.45}, ...overrides};
}

describe("committee config arriving while the page has unsaved changes", () => {
  it("keeps a role deleted on the page when another role's address is saved", () => {
    const saved = config([role("chairman"), role("treasurer")]);
    const page = config([role("chairman")]);
    const incoming = config([role("chairman", {additionalEmails: ["walks@example.org.uk"]}), role("treasurer")]);
    expect(committeeConfigWithIncoming(page, saved, incoming).roles).toEqual([role("chairman", {additionalEmails: ["walks@example.org.uk"]})]);
  });

  it("keeps unsaved edits to other roles and fields, and takes saved changes to untouched ones", () => {
    const saved = config([role("chairman"), role("social")], {documentsPagePath: "committee"});
    const page = config([role("chairman", {ramblersRoleNames: ["Group Chair"]}), role("social")], {documentsPagePath: "minutes"});
    const incoming = config([role("chairman"), role("social", {email: "social@example.org.uk"})], {documentsPagePath: "committee", meetingFrequencyAmount: 2});
    const merged = committeeConfigWithIncoming(page, saved, incoming);
    expect(merged.roles).toEqual([role("chairman", {ramblersRoleNames: ["Group Chair"]}), role("social", {email: "social@example.org.uk"})]);
    expect(merged.documentsPagePath).toEqual("minutes");
    expect(merged.meetingFrequencyAmount).toEqual(2);
  });

  it("follows a role whose type changed when its address was renamed", () => {
    const saved = config([role("chairman"), role("footpaths")]);
    const page = config([role("chairman", {ramblersRoleNames: ["Group Chair"]}), role("footpaths")]);
    const incoming = config([role("chairman"), role("paths", {email: "paths@example.org.uk"})]);
    expect(committeeConfigWithIncoming(page, saved, incoming).roles.map(item => item.type)).toEqual(["chairman", "paths"]);
  });

  it("takes the incoming config when there is nothing on the page yet", () => {
    const incoming = config([role("chairman")]);
    expect(committeeConfigWithIncoming(null, null, incoming)).toBe(incoming);
  });
});

describe("what deleting a role would mean", () => {
  it("names the addresses, the built-in job and the roles that copy its recipients", () => {
    const treasurer = role("treasurer", {description: "Treasurer", builtInRoleMappings: [BuiltInRole.TREASURER]});
    const social = role("social", {description: "Social Secretary", inboxRecipientsFromRoleType: "treasurer"});
    expect(roleDeletionConsequences(treasurer, [treasurer, social, role("chairman")], "example.org.uk")).toEqual([
      "No role will have these addresses any more: treasurer@example.org.uk.",
      "It is mapped to Treasurer, so choose another role for that.",
      "It supplies the notification recipients for Social Secretary, so choose new ones there."
    ]);
  });

  it("has nothing to warn about for a vacant role nothing depends on", () => {
    const vacant = role("footpaths", {vacant: true, email: null});
    expect(roleDeletionConsequences(vacant, [vacant, role("chairman")], "example.org.uk")).toEqual([]);
  });
});

describe("mailboxes a save would hide", () => {
  const counts = {chairman: 597, treasurer: 24, social: 0};

  it("lists deleted, vacant and address-less roles that have conversations", () => {
    const saved = [role("chairman"), role("treasurer"), role("social"), role("secretary")];
    const next = [role("chairman", {email: null}), role("social", {email: null}), role("secretary", {vacant: true})];
    expect(mailboxesHiddenBy(saved, next, {...counts, secretary: 3}).map(item => [item.roleType, item.conversations, item.reason])).toEqual([
      ["chairman", 597, HiddenMailboxReason.NO_ADDRESS],
      ["treasurer", 24, HiddenMailboxReason.DELETED],
      ["secretary", 3, HiddenMailboxReason.VACANT]
    ]);
  });

  it("says nothing when every mailbox with conversations keeps an address", () => {
    expect(mailboxesHiddenBy([role("chairman")], [role("chairman", {email: "chair@example.org.uk"})], counts)).toEqual([]);
  });
});

describe("removing a role's main address", () => {
  it("promotes another address so the role keeps a mailbox", () => {
    const chairman = role("chairman", {email: "nick.barrett@ekwg.co.uk", additionalEmails: ["walks@ekwg.co.uk"], emailDerivation: EmailDerivation.FULL_NAME, fullName: "Nick Barrett"});
    const updated = roleWithoutMailboxAddress(chairman, "nick.barrett@ekwg.co.uk", "ekwg.co.uk");
    expect(updated.email).toEqual("walks@ekwg.co.uk");
    expect(updated.additionalEmails).not.toContain("walks@ekwg.co.uk");
  });

  it("removes an extra address and leaves the main one alone", () => {
    const chairman = role("chairman", {email: "chairman@ekwg.co.uk", additionalEmails: ["walks@ekwg.co.uk"]});
    const updated = roleWithoutMailboxAddress(chairman, "walks@ekwg.co.uk", "ekwg.co.uk");
    expect(updated.email).toEqual("chairman@ekwg.co.uk");
    expect(updated.additionalEmails ?? []).not.toContain("walks@ekwg.co.uk");
  });
});

describe("renaming a role's type", () => {
  it("moves other roles' notify-the-same-people link to the new type", () => {
    const roles = [role("footpaths"), role("secretary", {inboxRecipientsFromRoleType: "footpaths"})];
    expect(rolesWithReplacedRole(roles, "footpaths", role("paths")).map(item => [item.type, item.inboxRecipientsFromRoleType ?? null])).toEqual([
      ["paths", null],
      ["secretary", "paths"]
    ]);
  });

  it("keeps one rename from the first type to the last, and drops one renamed back", () => {
    expect(roleTypeRenamesWith(roleTypeRenamesWith({}, "footpaths", "paths"), "paths", "rights-of-way")).toEqual({footpaths: "rights-of-way"});
    expect(roleTypeRenamesWith({footpaths: "paths"}, "paths", "footpaths")).toEqual({});
    expect(roleTypeRenamesWith({}, "chairman", "chairman")).toEqual({});
  });

  it("moves combined roles and the kept role together when the kept role is then renamed", () => {
    const combined = roleTypeRenamesCombining({}, ["walks", "webmaster"], "secretary");
    expect(roleTypeMoves(combined, [role("secretary")])).toEqual([
      {fromRoleType: "walks", toRoleType: "secretary"},
      {fromRoleType: "webmaster", toRoleType: "secretary"}
    ]);
    expect(roleTypeRenamesWith(combined, "secretary", "admin")).toEqual({secretary: "admin", walks: "admin", webmaster: "admin"});
    expect(roleTypeMoves(combined, [role("treasurer")])).toEqual([]);
  });

  it("does not warn about a mailbox whose role was renamed and keeps an address", () => {
    expect(mailboxesHiddenBy([role("footpaths")], [role("paths")], {footpaths: 12}, {footpaths: "paths"})).toEqual([]);
  });
});
