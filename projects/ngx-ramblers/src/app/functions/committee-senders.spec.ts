import { describe, expect, it } from "vitest";
import { CommitteeConfig, CommitteeMember, newCommitteeRoleType, newRoleFollowingDescription, RoleType, roleEmailAddresses, roleMailboxExtras, rolesWithMailboxMoved, roleWithoutMailboxAddress } from "../models/committee.model";
import { committeeSenderDisplayName, committeeSenderPlans, committeeSendingRoles, missingCommitteeSenders, registeredSenderFor, sendingDomainAuthenticated, unregisteredCommitteeSenders } from "./committee-senders";

function chair(): CommitteeMember {
  return {
    description: "Chair",
    email: "chair@group.example.org.uk",
    fullName: "Alex Reed",
    type: "chairman",
    roleType: RoleType.COMMITTEE_MEMBER,
    additionalEmails: ["alex.reed@group.example.org.uk", "alex.reed@example.com"]
  };
}

describe("committeeSendingRoles", () => {
  const own: CommitteeMember = {...chair(), type: "paths-officer", memberId: "alex-id"};
  const shared: CommitteeMember = {...chair(), type: "footpaths", memberId: null, email: "paths@group.example.org.uk"};
  const roles = [shared, own, {...chair(), type: "treasurer", memberId: "sam-id"}];

  it("offers only the member's own roles for a new email", () => {
    expect(committeeSendingRoles(roles, "alex-id").map(role => role.type)).toEqual(["paths-officer"]);
  });

  it("adds the role being replied from, and keeps the member's own roles to change to", () => {
    expect(committeeSendingRoles(roles, "alex-id", "footpaths").map(role => role.type)).toEqual(["paths-officer", "footpaths"]);
  });

  it("offers a deputy the role whose inbox they receive, after their own", () => {
    const withRecipient = {...shared, inboxRecipients: [{memberId: "alex-id", email: null, notify: false}]};
    expect(committeeSendingRoles([withRecipient, own], "alex-id").map(role => role.type)).toEqual(["paths-officer", "footpaths"]);
  });

  it("offers Contact Us only when replying from it", () => {
    const contactUs = {...shared, type: "contact-us", inboxRecipients: [{memberId: "alex-id", email: null, notify: true}]};
    expect(committeeSendingRoles([contactUs, own], "alex-id").map(role => role.type)).toEqual(["paths-officer"]);
    expect(committeeSendingRoles([contactUs, own], "alex-id", "contact-us").map(role => role.type)).toEqual(["paths-officer", "contact-us"]);
  });

  it("leaves out a role marked vacant", () => {
    expect(committeeSendingRoles([{...own, vacant: true}], "alex-id")).toEqual([]);
  });

  it("offers nothing to someone not logged in, or from a role without an address", () => {
    expect(committeeSendingRoles(roles, null, "footpaths")).toEqual([]);
    expect(committeeSendingRoles([{...shared, email: null}], "alex-id", "footpaths")).toEqual([]);
  });
});

describe("registeredSenderFor", () => {
  const previousName = {id: 1, active: true, name: "Footpath Officer (Alex Reed)", email: "paths@group.example.org.uk"};
  const currentName = {id: 2, active: true, name: "Footpaths", email: "paths@group.example.org.uk"};

  it("prefers the sender already holding the expected name when an address is registered twice", () => {
    expect(registeredSenderFor([previousName, currentName], "Paths@group.example.org.uk", "Footpaths")).toEqual(currentName);
  });

  it("finds a sender still holding the previous role's name, so it can be renamed", () => {
    expect(registeredSenderFor([previousName], "paths@group.example.org.uk", "Footpaths")).toEqual(previousName);
  });

  it("finds nothing for an address that is not registered", () => {
    expect(registeredSenderFor([previousName], "chair@group.example.org.uk", "Chair")).toBeNull();
    expect(registeredSenderFor(null, "chair@group.example.org.uk", "Chair")).toBeNull();
  });
});

describe("rolesWithMailboxMoved", () => {
  const domain = "group.example.org.uk";
  const officer: CommitteeMember = {...chair(), type: "paths-officer", description: "Paths Officer", email: "alex.reed@group.example.org.uk", additionalEmails: ["paths@group.example.org.uk"]};
  const shared: CommitteeMember = {...chair(), type: "footpaths", description: "Footpaths", fullName: null, email: "footpaths@group.example.org.uk", additionalEmails: []};
  const other: CommitteeMember = {...chair(), type: "treasurer", description: "Treasurer", email: "treasurer@group.example.org.uk"};

  it("takes the address off one role and gives it to the other, leaving the rest alone", () => {
    const [from, to, untouched] = rolesWithMailboxMoved([officer, shared, other], "paths-officer", "footpaths", "paths@group.example.org.uk", domain);
    expect(roleEmailAddresses(from, domain)).not.toContain("paths@group.example.org.uk");
    expect(from.email).toEqual("alex.reed@group.example.org.uk");
    expect(to.additionalEmails).toEqual(["paths@group.example.org.uk"]);
    expect(to.email).toEqual("footpaths@group.example.org.uk");
    expect(untouched).toBe(other);
  });

  it("gives the first role another default sender when its default is moved", () => {
    const defaulted = {...officer, email: "paths@group.example.org.uk", additionalEmails: []};
    const [from, to] = rolesWithMailboxMoved([defaulted, shared], "paths-officer", "footpaths", "paths@group.example.org.uk", domain);
    expect(from.email).toEqual("paths-officer@group.example.org.uk");
    expect(to.additionalEmails).toEqual(["paths@group.example.org.uk"]);
  });
});

describe("roleWithoutMailboxAddress", () => {

  const domain = "group.example.org.uk";
  const officer: CommitteeMember = {type: "paths-officer", description: "Paths Officer", fullName: "Alex Reed", email: "paths-officer@group.example.org.uk", additionalEmails: ["paths@group.example.org.uk"], roleType: RoleType.COMMITTEE_MEMBER};

  it("deletes an automatic address for good and picks another default sender", () => {
    const updated = roleWithoutMailboxAddress(officer, "paths-officer@group.example.org.uk", domain);
    expect(updated.email).toEqual("paths@group.example.org.uk");
    expect(roleEmailAddresses(updated, domain)).toEqual(["paths@group.example.org.uk", "alex.reed@group.example.org.uk"]);
    expect(roleEmailAddresses(updated)).not.toContain("paths-officer@group.example.org.uk");
  });

  it("can delete every automatic address, leaving only the one that was added", () => {
    const updated = ["paths-officer@group.example.org.uk", "alex.reed@group.example.org.uk"].reduce((role, address) => roleWithoutMailboxAddress(role, address, domain), officer);
    expect(roleEmailAddresses(updated, domain)).toEqual(["paths@group.example.org.uk"]);
  });

  it("keeps a deleted automatic address when it is added back by hand", () => {
    const deleted = roleWithoutMailboxAddress(officer, "alex.reed@group.example.org.uk", domain);
    const restored = {...deleted, additionalEmails: [...deleted.additionalEmails, "alex.reed@group.example.org.uk"]};
    const saved = {...restored, additionalEmails: roleMailboxExtras(restored, domain)};
    expect(roleEmailAddresses(saved, domain)).toContain("alex.reed@group.example.org.uk");
  });

  it("moves an automatic address to another role", () => {
    const shared: CommitteeMember = {type: "footpaths", description: "Footpaths", fullName: null, email: "footpaths@group.example.org.uk", roleType: RoleType.SYSTEM_ROLE};
    const [from, to] = rolesWithMailboxMoved([officer, shared], "paths-officer", "footpaths", "paths-officer@group.example.org.uk", domain);
    expect(roleEmailAddresses(from, domain)).not.toContain("paths-officer@group.example.org.uk");
    expect(roleEmailAddresses(to, domain)).toContain("paths-officer@group.example.org.uk");
  });
});

describe("newRoleFollowingDescription", () => {

  const domain = "group.example.org.uk";
  const described = (descriptions: string[]) => descriptions.reduce<CommitteeMember>((role, description) => {
    const renamed = newRoleFollowingDescription({...role, description}, ["footpaths"], domain);
    return {...renamed, email: renamed.email || `${renamed.type}@${domain}`};
  }, {type: null, description: null, fullName: null, email: null, roleType: RoleType.SYSTEM_ROLE});

  it("forgets the address made from an earlier description", () => {
    const role = described(["Footpaths Admin Officer", "Footpaths"]);
    expect(role.type).toEqual("footpaths-2");
    expect(roleEmailAddresses(role, domain)).toEqual(["footpaths-2@group.example.org.uk"]);
  });

  it("leaves only one address when a description is typed letter by letter", () => {
    const role = described("Treasurer".split("").map((letter, index) => "Treasurer".slice(0, index + 1)));
    expect(roleEmailAddresses(role, domain)).toEqual(["treasurer@group.example.org.uk"]);
  });

  it("keeps an address that did not come from the description", () => {
    const role = newRoleFollowingDescription({type: "paths", description: "Walks", fullName: null, email: "hello@group.example.org.uk", roleType: RoleType.SYSTEM_ROLE}, [], domain);
    expect(role.email).toEqual("hello@group.example.org.uk");
  });
});

describe("newCommitteeRoleType", () => {
  const newRole = (changes: Partial<CommitteeMember>): CommitteeMember => ({...chair(), fullName: null, ...changes});

  it("does not build the address it generated a moment ago into the next one", () => {
    const role = newRole({type: "footpaths-officer", email: "footpaths-officer@group.example.org.uk", description: "Footpaths"});
    expect(newCommitteeRoleType(role, ["footpaths"])).toEqual("footpaths-2");
  });

  it("still tells apart roles with the same description by an address that was chosen", () => {
    const role = newRole({type: "footpaths", email: "alex.reed@group.example.org.uk", description: "Footpaths"});
    expect(newCommitteeRoleType(role, ["footpaths"])).toEqual("footpaths-alex-reed");
  });

  it("uses the description alone when no other role has it", () => {
    const role = newRole({type: "foot", email: "foot@group.example.org.uk", description: "Footpaths"});
    expect(newCommitteeRoleType(role, ["treasurer"])).toEqual("footpaths");
  });
});

describe("committeeSenderPlans", () => {

  it("plans one sender per on-domain committee mailbox and skips personal addresses", () => {
    const committee: CommitteeConfig = {
      contactUs: {},
      roles: [chair()],
      fileTypes: [],
      expenses: { costPerMile: 0.28 }
    };
    expect(committeeSenderPlans(committee, "group.example.org.uk")).toEqual([
      { email: "chair@group.example.org.uk", name: "Chair (Alex Reed)" },
      { email: "chairman@group.example.org.uk", name: "Chair (Alex Reed)" },
      { email: "alex.reed@group.example.org.uk", name: "Chair (Alex Reed)" }
    ]);
  });
});

describe("missingCommitteeSenders", () => {

  it("omits addresses already registered", () => {
    const plans = [
      { email: "chair@group.example.org.uk", name: "Chair (Alex Reed)" },
      { email: "secretary@group.example.org.uk", name: "Secretary (Jordan Blake)" }
    ];
    expect(missingCommitteeSenders(plans, ["Chair@group.example.org.uk"])).toEqual([
      { email: "secretary@group.example.org.uk", name: "Secretary (Jordan Blake)" }
    ]);
  });
});

describe("unregisteredCommitteeSenders", () => {

  it("skips vacant roles and roles that already have any on-domain sender", () => {
    const secretary: CommitteeMember = {
      description: "Secretary",
      email: "secretary@group.example.org.uk",
      fullName: "Jordan Blake",
      type: "secretary",
      roleType: RoleType.COMMITTEE_MEMBER,
      additionalEmails: ["jordan.blake@group.example.org.uk"]
    };
    const vacantWalks: CommitteeMember = {
      description: "Walks",
      email: "walks@group.example.org.uk",
      fullName: "",
      type: "walks",
      roleType: RoleType.COMMITTEE_MEMBER,
      vacant: true
    };
    const treasurer: CommitteeMember = {
      description: "Treasurer",
      email: "treasurer@group.example.org.uk",
      fullName: "Sam Patel",
      type: "treasurer",
      roleType: RoleType.COMMITTEE_MEMBER
    };
    const committee: CommitteeConfig = {
      contactUs: {},
      roles: [chair(), secretary, vacantWalks, treasurer],
      fileTypes: [],
      expenses: { costPerMile: 0.28 }
    };
    expect(unregisteredCommitteeSenders(committee, "group.example.org.uk", [
      "chair@group.example.org.uk",
      "secretary@group.example.org.uk"
    ])).toEqual([
      { email: "treasurer@group.example.org.uk", name: "Treasurer (Sam Patel)" }
    ]);
  });
});

describe("sendingDomainAuthenticated", () => {

  it("treats a subdomain as ready when the parent domain is authenticated", () => {
    expect(sendingDomainAuthenticated("group.example.org.uk", [
      { domainName: "example.org.uk", authenticated: true }
    ])).toBe(true);
  });

  it("is not ready when no covering domain is authenticated", () => {
    expect(sendingDomainAuthenticated("group.example.org.uk", [
      { domainName: "example.org.uk", authenticated: false }
    ])).toBe(false);
  });
});

describe("roleMailboxExtras", () => {

  it("keeps chair as an extra when the generated role address is chairman", () => {
    const role: CommitteeMember = {
      description: "Chair",
      email: "chairman@group.example.org.uk",
      fullName: "Alex Reed",
      type: "chairman",
      roleType: RoleType.COMMITTEE_MEMBER,
      additionalEmails: ["chair@group.example.org.uk"]
    };
    expect(roleMailboxExtras(role, "group.example.org.uk")).toEqual(["chair@group.example.org.uk"]);
  });
});

describe("committeeSenderDisplayName", () => {

  it("names the role and the person", () => {
    expect(committeeSenderDisplayName(chair())).toEqual("Chair (Alex Reed)");
    expect(committeeSenderDisplayName(chair(), "Sam Walks")).toEqual("Chair (Sam Walks)");
  });

  it("keeps a name that is already in the role format instead of wrapping it again", () => {
    expect(committeeSenderDisplayName(chair(), "Chair (Alex Reed)")).toEqual("Chair (Alex Reed)");
    expect(committeeSenderDisplayName(chair(), "chair (Sam Walks)")).toEqual("chair (Sam Walks)");
  });
});
