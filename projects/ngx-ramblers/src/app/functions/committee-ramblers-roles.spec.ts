import { describe, expect, it } from "vitest";
import { CommitteeMember, CommitteeRoleChangeKind, EmailDerivation, RoleType } from "../models/committee.model";
import { Member } from "../models/member.model";
import {
  committeeRoleChanges,
  committeeRoleDescriptionFor,
  committeeRoleDescriptionFromRamblersRoles,
  committeeRolesWithChange,
  committeeRolesWithChanges,
  committeeRoleWithGeneratedDescription,
  committeeRoleWithRamblersRoleNames,
  normalisedCommitteeRoleName,
  orderedRamblersRoles,
  ramblersCommitteeRoles,
  rejectedRamblersRoles,
  vacantRoleTypesNotListed,
  vacantTechnicalSupportRole
} from "./committee-ramblers-roles";

function member(id: string, firstName: string, lastName: string, volunteerRoles: string): Member {
  return {id, firstName, lastName, volunteerRoles} as Member;
}

function role(type: string, description: string, overrides: Partial<CommitteeMember> = {}): CommitteeMember {
  return {type, description, email: `${type}@group.example.org.uk`, fullName: null, memberId: null, vacant: true, roleType: RoleType.COMMITTEE_MEMBER, emailDerivation: EmailDerivation.ROLE, ...overrides};
}

const chair = member("aaaaaaaaaaaaaaaaaaaaaaaa", "Alex", "Walker", "Group Chair, Walk Leader");
const treasurer = member("bbbbbbbbbbbbbbbbbbbbbbbb", "Sam", "Hill", "Group Treasurer");
const areaChair = member("cccccccccccccccccccccccc", "Jo", "Downs", "Area Chair");
const officer = member("dddddddddddddddddddddddd", "Robin", "Fell", "Technical Support, Group Chair, Membership Secretary Support, Walk Leader");
const kinds = (changes: { kind: CommitteeRoleChangeKind, ramblersRole: string }[]) => changes.map(change => [change.kind, change.ramblersRole]);

describe("normalisedCommitteeRoleName", () => {
  it("treats Chair, Chairman and Group Chair as the same role", () => {
    expect(normalisedCommitteeRoleName("Group Chair")).toEqual("chair");
    expect(normalisedCommitteeRoleName("Chairman")).toEqual("chair");
    expect(normalisedCommitteeRoleName("Chairperson")).toEqual("chair");
  });

  it("treats co-ordinator and coordinator as the same", () => {
    expect(normalisedCommitteeRoleName("Group Walks Co-ordinator")).toEqual(normalisedCommitteeRoleName("Walks Coordinator"));
  });

  it("treats Walks Programme Coordinator as Walks Coordinator", () => {
    expect(normalisedCommitteeRoleName("Group Walks Programme Coordinator")).toEqual("walks coordinator");
    expect(normalisedCommitteeRoleName("Walks Programme Co-ordinator")).toEqual("walks coordinator");
  });
});

describe("committeeRoleDescriptionFor", () => {
  it("drops the Group prefix", () => {
    expect(committeeRoleDescriptionFor("Group Membership Secretary")).toEqual("Membership Secretary");
  });
});

describe("descriptions from Ramblers roles", () => {
  it("puts officer roles first, in the usual order, then the rest alphabetically", () => {
    expect(orderedRamblersRoles(["Technical Support", "Group Treasurer", "Group Chair", "Membership Secretary Support"]))
      .toEqual(["Group Chair", "Group Treasurer", "Membership Secretary Support", "Technical Support"]);
  });

  it("joins the roles into one description", () => {
    expect(committeeRoleDescriptionFromRamblersRoles(["Group Chair"])).toEqual("Chair");
    expect(committeeRoleDescriptionFromRamblersRoles(["Group Chair", "Technical Support"])).toEqual("Chair & Technical Support");
    expect(committeeRoleDescriptionFromRamblersRoles(["Group Chair", "Group Treasurer", "Technical Support"])).toEqual("Chair, Treasurer & Technical Support");
  });
});

describe("ramblersCommitteeRoles", () => {
  it("starts with Chair, Secretary, Treasurer and Walks Co-ordinator, leaving area roles out on a group site", () => {
    const secretary = member("ffffffffffffffffffffffff", "Kim", "Lane", "Group Secretary, Group Walks Co-ordinator, Walk Leader");
    expect(ramblersCommitteeRoles([chair, treasurer, areaChair, secretary], null, true)).toEqual(["Group Chair", "Group Secretary", "Group Treasurer", "Group Walks Co-ordinator"]);
  });

  it("also starts with the membership, social and technical support roles and the webpage editor, but not walks editors, webmasters, committee members or walk leaders", () => {
    const officers = member("abababababababababababab", "Pat", "Moss", "Group Membership Secretary, Membership Secretary Support, Group Social Secretary, Technical Support");
    const others = member("cdcdcdcdcdcdcdcdcdcdcdcd", "Lee", "Dale", "Group Committee Member, Group Online Walks Editor, Group Webmaster, Group Webpage Editor, Walk Leader");
    expect(ramblersCommitteeRoles([officers, others], null, true)).toEqual(["Group Membership Secretary", "Group Social Secretary", "Group Webpage Editor", "Membership Secretary Support", "Technical Support"]);
  });

  it("keeps area roles on an area site", () => {
    expect(ramblersCommitteeRoles([chair, areaChair], null, false)).toEqual(["Area Chair", "Group Chair"]);
  });

  it("uses the roles ticked as committee roles once any are set", () => {
    expect(ramblersCommitteeRoles([chair, treasurer], {committeeRoles: ["Group Treasurer", "Walk Leader"]}, true)).toEqual(["Group Treasurer", "Walk Leader"]);
  });

  it("counts nothing when every tick has been cleared", () => {
    expect(ramblersCommitteeRoles([chair, treasurer], {committeeRoles: []}, true)).toEqual([]);
  });
});

describe("committeeRoleChanges", () => {
  const officerRoles = ["Group Chair", "Membership Secretary Support", "Technical Support"];

  it("links each Ramblers role a person holds to their one existing entry, whatever it is called", () => {
    const combined = role("chairman", "Chairman, Walks Coordinator & Website Design", {vacant: false, memberId: officer.id, fullName: "Robin Fell"});
    expect(kinds(committeeRoleChanges([combined], [officer], officerRoles))).toEqual([
      [CommitteeRoleChangeKind.LINK, "Group Chair"],
      [CommitteeRoleChangeKind.LINK, "Membership Secretary Support"],
      [CommitteeRoleChangeKind.LINK, "Technical Support"]
    ]);
  });

  it("treats Group Chair as already matching a role called Chair", () => {
    const chairRole = role("chair", "Chair", {vacant: false, memberId: officer.id, fullName: "Robin Fell"});
    expect(kinds(committeeRoleChanges([chairRole], [officer], officerRoles))).toEqual([
      [CommitteeRoleChangeKind.LINK, "Membership Secretary Support"],
      [CommitteeRoleChangeKind.LINK, "Technical Support"]
    ]);
  });

  it("keeps the existing wording when roles are linked to an entry described by hand", () => {
    const combined = role("chairman", "Chairman, Walks Coordinator & Website Design", {vacant: false, memberId: officer.id, fullName: "Robin Fell"});
    const [linked] = committeeRolesWithChanges([combined], committeeRoleChanges([combined], [officer], officerRoles), "group.example.org.uk");
    expect(linked).toEqual(expect.objectContaining({
      description: "Chairman, Walks Coordinator & Website Design",
      customDescription: true,
      type: "chairman",
      email: "chairman@group.example.org.uk",
      ramblersRoleNames: officerRoles
    }));
  });

  it("proposes one entry, holding all their roles, for someone with no entry", () => {
    const changes = committeeRoleChanges([], [officer], officerRoles);
    expect(changes.map(change => [change.kind, change.ramblersRoleNames, change.description])).toEqual([
      [CommitteeRoleChangeKind.CREATE, officerRoles, "Chair, Membership Secretary Support & Technical Support"]
    ]);
    const [created] = committeeRolesWithChange([], changes[0], "group.example.org.uk");
    expect(created).toEqual(expect.objectContaining({type: "chair", email: "chair@group.example.org.uk", memberId: officer.id, customDescription: false, ramblersRoleNames: officerRoles}));
  });

  it("proposes nothing once an entry is linked to everything its holder does", () => {
    const linked = role("chairman", "Chair", {vacant: false, memberId: chair.id, fullName: "Alex Walker", ramblersRoleNames: ["Group Chair"]});
    expect(committeeRoleChanges([linked], [chair], ["Group Chair"])).toEqual([]);
  });

  it("assigns a new holder to a vacant entry linked to their role, keeping its addresses", () => {
    const vacant = role("treasurer", "Treasurer", {ramblersRoleNames: ["Group Treasurer"]});
    const changes = committeeRoleChanges([vacant], [treasurer], ["Group Treasurer"]);
    expect(kinds(changes)).toEqual([[CommitteeRoleChangeKind.ASSIGN, "Group Treasurer"]]);
    expect(committeeRolesWithChange([vacant], changes[0], "group.example.org.uk")[0]).toEqual(expect.objectContaining({
      vacant: false, memberId: treasurer.id, fullName: "Sam Hill", email: "treasurer@group.example.org.uk"
    }));
  });

  it("hands an entry described as the role to the new holder when the old one has gone", () => {
    const old = member("eeeeeeeeeeeeeeeeeeeeeeee", "Old", "Holder", "Walk Leader");
    const described = role("treasurer", "Treasurer", {vacant: false, memberId: old.id, fullName: "Old Holder"});
    const changes = committeeRoleChanges([described], [old, treasurer], ["Group Treasurer"]);
    expect(changes.map(change => [change.kind, change.previousHolder])).toEqual([[CommitteeRoleChangeKind.ASSIGN, "Old Holder"]]);
  });

  it("fills a vacant Walks Coordinator entry with the Walks Programme Coordinator, keeping its wording", () => {
    const walks = member("121212121212121212121212", "Max", "Ridge", "Group Walks Programme Coordinator");
    const vacant = role("walks", "Walks Coordinator");
    const changes = committeeRoleChanges([vacant], [walks], ["Group Walks Programme Coordinator"]);
    expect(changes.map(change => [change.kind, change.roleType])).toEqual([[CommitteeRoleChangeKind.ASSIGN, "walks"]]);
    expect(committeeRolesWithChanges([vacant], changes, null)).toEqual([expect.objectContaining({type: "walks", description: "Walks Coordinator", vacant: false, memberId: walks.id})]);
  });

  it("fills a vacant Webmaster entry with the Webpage Editor, but never replaces its holder", () => {
    const editor = member("131313131313131313131313", "Val", "Glen", "Group Webpage Editor");
    const holder = member("141414141414141414141414", "Jan", "Marsh", "Group Webmaster");
    const vacant = role("webmaster", "Webmaster");
    const held = {...vacant, vacant: false, memberId: holder.id, fullName: "Jan Marsh"};
    expect(committeeRoleChanges([vacant], [editor, holder], ["Group Webpage Editor"]).map(change => [change.kind, change.roleType])).toEqual([[CommitteeRoleChangeKind.ASSIGN, "webmaster"]]);
    expect(committeeRoleChanges([held], [editor, holder], ["Group Webpage Editor"]).map(change => change.kind)).toEqual([CommitteeRoleChangeKind.CREATE]);
  });

  it("hands a linked entry, and its mailbox, to the new holder when the old one has given the role up", () => {
    const linked = role("chair", "Chair", {vacant: false, memberId: treasurer.id, fullName: "Sam Hill", ramblersRoleNames: ["Group Chair"]});
    const changes = committeeRoleChanges([linked], [member(treasurer.id, "Sam", "Hill", "Walk Leader"), chair], ["Group Chair"]);
    expect(changes.map(change => [change.kind, change.roleType, change.previousHolder])).toEqual([[CommitteeRoleChangeKind.ASSIGN, "chair", "Sam Hill"]]);
    expect(committeeRolesWithChange([linked], changes[0], "group.example.org.uk")).toEqual([expect.objectContaining({
      type: "chair", vacant: false, memberId: chair.id, fullName: "Alex Walker", email: "chair@group.example.org.uk"
    })]);
  });

  it("keeps a linked entry with its holder while they still hold one of its roles", () => {
    const linked = role("chair", "Chair & Technical Support", {vacant: false, memberId: treasurer.id, fullName: "Sam Hill", ramblersRoleNames: ["Group Chair", "Technical Support"]});
    const changes = committeeRoleChanges([linked], [member(treasurer.id, "Sam", "Hill", "Technical Support"), chair], ["Group Chair", "Technical Support"]);
    expect(changes.map(change => [change.kind, change.roleType])).toEqual([
      [CommitteeRoleChangeKind.CREATE, null],
      [CommitteeRoleChangeKind.UNLINK, "chair"]
    ]);
  });

  it("moves a name-based address to the new holder", () => {
    const vacant = role("chairman", "Chair", {emailDerivation: EmailDerivation.FULL_NAME, email: "old.chair@group.example.org.uk", ramblersRoleNames: ["Group Chair"]});
    const [change] = committeeRoleChanges([vacant], [chair], ["Group Chair"]);
    expect(committeeRolesWithChange([vacant], change, "group.example.org.uk")[0].email).toEqual("alex.walker@group.example.org.uk");
  });

  it("removes a role its holder no longer has, and keeps the others", () => {
    const linked = role("chairman", "Chair & Technical Support", {vacant: false, memberId: chair.id, fullName: "Alex Walker", ramblersRoleNames: ["Group Chair", "Technical Support"]});
    const changes = committeeRoleChanges([linked], [chair], ["Group Chair", "Technical Support"]);
    expect(kinds(changes)).toEqual([[CommitteeRoleChangeKind.UNLINK, "Technical Support"]]);
    expect(committeeRolesWithChange([linked], changes[0], null)[0]).toEqual(expect.objectContaining({ramblersRoleNames: ["Group Chair"], description: "Chair"}));
  });

  it("marks an entry vacant when its holder has none of its roles any more, keeping the address and links", () => {
    const linked = role("chairman", "Chair", {vacant: false, memberId: chair.id, fullName: "Alex Walker", ramblersRoleNames: ["Group Chair"]});
    const changes = committeeRoleChanges([linked], [member(chair.id, "Alex", "Walker", "Walk Leader"), treasurer], ["Group Treasurer"]);
    expect(changes.map(change => [change.kind, change.previousHolder])).toEqual([
      [CommitteeRoleChangeKind.CREATE, null],
      [CommitteeRoleChangeKind.VACATE, "Alex Walker"]
    ]);
    expect(committeeRolesWithChange([linked], changes[1], null)[0]).toEqual(expect.objectContaining({vacant: true, memberId: null, email: "chairman@group.example.org.uk", ramblersRoleNames: ["Group Chair"]}));
  });

  it("never touches an entry set up by hand", () => {
    const byHand = role("social", "Social Co-ordinator", {vacant: false, memberId: chair.id, fullName: "Alex Walker"});
    expect(committeeRoleChanges([byHand], [chair, treasurer], [])).toEqual([]);
  });

  it("proposes nothing when no roles have been loaded", () => {
    const linked = role("chairman", "Chair", {vacant: false, ramblersRoleNames: ["Group Chair"]});
    expect(committeeRoleChanges([linked], [member("fefefefefefefefefefefefe", "No", "Roles", null)], [])).toEqual([]);
  });

  it("ignores system roles", () => {
    const system = role("chair", "Chair", {roleType: RoleType.SYSTEM_ROLE, vacant: false, memberId: chair.id});
    expect(kinds(committeeRoleChanges([system], [chair], ["Group Chair"]))).toEqual([[CommitteeRoleChangeKind.CREATE, "Group Chair"]]);
  });

  it("leaves out a rejected suggestion, but shows it again if Ramblers names someone else", () => {
    const vacant = role("chairman", "Chair", {ramblersRoleNames: ["Group Chair"]});
    const [change] = committeeRoleChanges([vacant], [chair], ["Group Chair"]);
    const rejections = rejectedRamblersRoles(change, 1);
    expect(committeeRoleChanges([vacant], [chair], ["Group Chair"], rejections)).toEqual([]);
    const newChair = member("dededededededededededede", "Ash", "Brook", "Group Chair");
    expect(committeeRoleChanges([vacant], [newChair], ["Group Chair"], rejections).map(next => next.memberName)).toEqual(["Ash Brook"]);
  });

  it("only proposes the roles of a new entry that were not rejected", () => {
    const rejections = [{ramblersRole: "Technical Support", memberId: officer.id, rejectedAt: 1}];
    expect(committeeRoleChanges([], [officer], officerRoles, rejections)[0].ramblersRoleNames).toEqual(["Group Chair", "Membership Secretary Support"]);
  });

  it("can reject removing a role", () => {
    const linked = role("chairman", "Chair & Technical Support", {vacant: false, memberId: chair.id, fullName: "Alex Walker", ramblersRoleNames: ["Group Chair", "Technical Support"]});
    const [unlink] = committeeRoleChanges([linked], [chair], ["Group Chair", "Technical Support"]);
    expect(committeeRoleChanges([linked], [chair], ["Group Chair", "Technical Support"], rejectedRamblersRoles(unlink, 1))).toEqual([]);
  });
});

describe("vacantRoleTypesNotListed", () => {
  it("names only the vacant roles that nobody loaded from Ramblers holds", () => {
    const roles = [role("chair", "Chairman"), role("treasurer", "Treasurer"), role("publicity", "Publicity Officer", {vacant: false}), role("enquiries", "Enquiries", {roleType: RoleType.SYSTEM_ROLE}), role("blank", null)];
    expect(vacantRoleTypesNotListed(roles, [treasurer], true)).toEqual(["chair"]);
  });

  it("counts an area officer only on an area site", () => {
    expect(vacantRoleTypesNotListed([role("chair", "Chair")], [areaChair], true)).toEqual(["chair"]);
    expect(vacantRoleTypesNotListed([role("chair", "Chair")], [areaChair], false)).toEqual([]);
  });

  it("recognises a vacant role by the Ramblers role linked to it", () => {
    expect(vacantRoleTypesNotListed([role("money", "Looks after the money", {ramblersRoleNames: ["Group Treasurer"]})], [treasurer], true)).toEqual([]);
  });

  it("says nothing until roles have been loaded", () => {
    expect(vacantRoleTypesNotListed([role("chair", "Chair")], [member("fefefefefefefefefefefefe", "No", "Roles", null)], true)).toEqual([]);
  });
});

describe("editing an entry's Ramblers roles", () => {
  it("regenerates the description from the roles in their new order", () => {
    const generated = role("chair", "Chair & Technical Support", {vacant: false, ramblersRoleNames: ["Group Chair", "Technical Support"], customDescription: false});
    expect(committeeRoleWithRamblersRoleNames(generated, ["Technical Support", "Group Chair"]).description).toEqual("Technical Support & Chair");
  });

  it("keeps wording someone typed, until they ask for the generated one", () => {
    const custom = role("chair", "Chairman and tech", {vacant: false, ramblersRoleNames: ["Group Chair", "Technical Support"], customDescription: true});
    expect(committeeRoleWithRamblersRoleNames(custom, ["Group Chair"]).description).toEqual("Chairman and tech");
    expect(committeeRoleWithGeneratedDescription(custom)).toEqual(expect.objectContaining({description: "Chair & Technical Support", customDescription: false, type: "chair"}));
  });
});

describe("vacantTechnicalSupportRole", () => {
  it("is filled by the person Ramblers lists as Technical Support, not duplicated", () => {
    const roles = [role("chair", "Chair"), vacantTechnicalSupportRole([role("chair", "Chair")], "group.example.org.uk")];
    const holder = member("eeeeeeeeeeeeeeeeeeeeeeee", "Robin", "Fell", "Group Technical Support");
    const changes = committeeRoleChanges(roles, [holder], ["Group Technical Support"]);
    expect(changes.map(change => [change.kind, change.roleType])).toEqual([[CommitteeRoleChangeKind.ASSIGN, "technical-support"]]);
    const updated = committeeRolesWithChanges(roles, changes, "group.example.org.uk");
    expect(updated).toHaveLength(2);
    expect(updated[1]).toEqual(expect.objectContaining({type: "technical-support", vacant: false, memberId: holder.id, email: "technical-support@group.example.org.uk"}));
  });
});
