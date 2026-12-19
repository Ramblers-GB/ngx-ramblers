import { describe, expect, it } from "vitest";
import { CommitteeMember } from "../models/committee.model";
import { InboxPrivacyMode } from "../models/inbox.model";
import { inboxFolderStartingAccess, inboxNamesSummary, inboxReaderNames, inboxUnreadableMail } from "./inbox-readership";

describe("who can read emails", () => {
  const roles = [
    {type: "chair", description: "Chair", fullName: "Alex Reed", memberId: "alex", inboxVisibleToAllRoles: false},
    {type: "secretary", description: "Secretary", fullName: "Sam Field", memberId: "sam", inboxVisibleToAllRoles: false},
    {type: "footpaths", description: "Footpaths", memberId: null, inboxVisibleToAllRoles: false, inboxVisibleToRoleTypes: ["secretary"], inboxRecipients: [{memberId: "jo", email: null, notify: true}]}
  ] as CommitteeMember[];
  const sharedWithBoth = {roleType: "secretary", sharedRoleTypes: ["chair"]};
  const openToAll = {roleType: null, sharedRoleTypes: []};
  const mail = [{roleType: "chair", count: 154}];

  it("lets everyone a folder is shared with read its emails", () => {
    expect(inboxUnreadableMail(sharedWithBoth, mail, roles, InboxPrivacyMode.CONFIGURABLE)).toEqual([]);
  });

  it("still names people who can't read them when every inbox is private", () => {
    expect(inboxUnreadableMail(sharedWithBoth, mail, roles, InboxPrivacyMode.PRIVATE).flatMap(item => item.names)).toEqual(["Sam Field"]);
  });

  it("names people who see a folder open to all role-holders but not its emails", () => {
    expect(inboxUnreadableMail(openToAll, mail, roles, InboxPrivacyMode.CONFIGURABLE)).toEqual([{names: ["Sam Field", "Someone who receives Footpaths emails"], count: 154, ownerRoleTypes: ["chair"]}]);
  });

  it("has nothing to say once the inbox is shared with them", () => {
    const shared = roles.map(role => role.type === "chair" ? {...role, inboxVisibleToRoleTypes: ["secretary"]} : role);
    expect(inboxUnreadableMail({roleType: "footpaths", sharedRoleTypes: []}, mail, shared, InboxPrivacyMode.CONFIGURABLE)).toEqual([]);
  });

  it("includes people who only receive a role's emails", () => {
    expect(inboxReaderNames("footpaths", roles, InboxPrivacyMode.CONFIGURABLE)).toEqual(["Sam Field", "Someone who receives Footpaths emails"]);
  });

  it("ignores sharing when every inbox is private", () => {
    expect(inboxReaderNames("footpaths", roles, InboxPrivacyMode.PRIVATE)).toEqual(["Someone who receives Footpaths emails"]);
  });

  it("leaves out someone who can read an inbox but was not given its folder", () => {
    const readers = [...roles, {type: "treasurer", description: "Treasurer", fullName: "Pat Lane", memberId: "pat", inboxVisibleToAllRoles: false}]
      .map(role => role.type === "secretary" ? {...role, inboxVisibleToRoleTypes: ["treasurer"]} : role) as CommitteeMember[];
    expect(inboxUnreadableMail(sharedWithBoth, mail, readers, InboxPrivacyMode.PRIVATE).flatMap(item => item.names)).toEqual(["Sam Field"]);
  });

  it("starts a folder with the same people as the inbox it is for", () => {
    const open = {type: "walks", memberId: "lee"} as CommitteeMember;
    const access = (roleType: string | null, privacyMode = InboxPrivacyMode.CONFIGURABLE) => inboxFolderStartingAccess(roleType, [...roles, open], privacyMode);
    expect(access("footpaths")).toEqual({roleType: "footpaths", sharedRoleTypes: ["secretary"]});
    expect(access("chair")).toEqual({roleType: "chair", sharedRoleTypes: []});
    expect(access("walks")).toEqual({roleType: null, sharedRoleTypes: []});
    expect(access("walks", InboxPrivacyMode.PRIVATE)).toEqual({roleType: "walks", sharedRoleTypes: []});
    expect(access("former-role")).toEqual({roleType: "former-role", sharedRoleTypes: []});
    expect(access(null)).toEqual({roleType: null, sharedRoleTypes: []});
  });

  it("shortens a long list of names", () => {
    expect(inboxNamesSummary(["A", "B", "C", "D"])).toBe("A, B, C, D");
    expect(inboxNamesSummary(["A", "B", "C", "D", "E"])).toBe("A, B, C and 2 others");
  });
});
