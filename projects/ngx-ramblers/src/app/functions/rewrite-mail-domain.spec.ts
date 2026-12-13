import { describe, expect, it } from "vitest";
import { CommitteeConfig, CommitteeMember, RoleType } from "../models/committee.model";
import {
  committeeMailRewriteCount,
  currentMailAddress,
  committeeNeedsMailMove,
  mailDomainForSiteHost,
  ngxRamblersMailDomain,
  replaceEmailDomain,
  rewriteCommitteeMailAddresses
} from "./rewrite-mail-domain";

function role(email: string): CommitteeMember {
  return {
    description: "Chair",
    email,
    fullName: "Justin Lumley",
    type: "chairman",
    roleType: RoleType.COMMITTEE_MEMBER
  };
}

describe("moving a site to its own domain", () => {
  it("does not give back an address that was moved to another role", () => {
    const oldDomain = "group.ngx-ramblers.org.uk";
    const roles = [{...role(`chairman@${oldDomain}`), removedEmails: [`chair@${oldDomain}`]}];
    const moved = rewriteCommitteeMailAddresses({roles} as CommitteeConfig, oldDomain, "group.example.org.uk").roles[0];
    expect(moved.removedEmails).toEqual(["chair@group.example.org.uk"]);
  });
});

describe("currentMailAddress", () => {

  it("treats a former ngx-ramblers address as the same address on the role's domain", () => {
    expect(currentMailAddress("chairman@group.ngx-ramblers.org.uk", "treasurer@group.example.org.uk")).toEqual("chairman@group.example.org.uk");
  });

  it("leaves other addresses alone, including on a site still using its ngx-ramblers address", () => {
    expect(currentMailAddress("alex@example.com", "treasurer@group.example.org.uk")).toEqual("alex@example.com");
    expect(currentMailAddress("chairman@other.ngx-ramblers.org.uk", "chairman@group.ngx-ramblers.org.uk")).toEqual("chairman@other.ngx-ramblers.org.uk");
    expect(currentMailAddress("chairman@group.ngx-ramblers.org.uk", "")).toEqual("chairman@group.ngx-ramblers.org.uk");
  });

});

describe("replaceEmailDomain", () => {

  it("rewrites only addresses on the old domain, and never uses www", () => {
    expect(replaceEmailDomain("chairman@finchley-hornsey.ngx-ramblers.org.uk", "finchley-hornsey.ngx-ramblers.org.uk", "www.fhramblers.org.uk"))
      .toEqual("chairman@fhramblers.org.uk");
    expect(replaceEmailDomain("julia@gmail.com", "finchley-hornsey.ngx-ramblers.org.uk", "fhramblers.org.uk"))
      .toEqual("julia@gmail.com");
  });

});

describe("rewriteCommitteeMailAddresses", () => {

  it("rewrites role mailboxes and extra addresses on the old domain", () => {
    const before: CommitteeConfig = {
      contactUs: {},
      roles: [
        {
          ...role("chairman@old.example"),
          additionalEmails: ["justin.lumley@old.example"],
          inboxNotificationEmail: "justin.lumley@old.example"
        }
      ],
      fileTypes: [],
      expenses: {costPerMile: 0.28}
    };
    const after = rewriteCommitteeMailAddresses(before, "old.example", "new.example");
    expect(after.roles[0].email).toEqual("chairman@new.example");
    expect(after.roles[0].additionalEmails).toEqual(["justin.lumley@new.example"]);
    expect(committeeMailRewriteCount(before, after)).toEqual(1);
  });

  it("repairs a mailbox that was stored with https:// in the domain", () => {
    const before: CommitteeConfig = {
      contactUs: {},
      roles: [role("chairman@https://fhramblers.org.uk")],
      fileTypes: [],
      expenses: {costPerMile: 0.28}
    };
    const after = rewriteCommitteeMailAddresses(before, "https://fhramblers.org.uk", "fhramblers.org.uk");
    expect(after.roles[0].email).toEqual("chairman@fhramblers.org.uk");
  });

});

describe("committeeNeedsMailMove", () => {

  it("is needed when a role still uses the NGX mailbox domain", () => {
    const committee: CommitteeConfig = {
      contactUs: {},
      roles: [role("chair@group.ngx-ramblers.org.uk")],
      fileTypes: [],
      expenses: {costPerMile: 0.28}
    };
    expect(committeeNeedsMailMove(committee, "group.ngx-ramblers.org.uk", "group.example.org.uk")).toEqual(true);
  });

  it("is not needed when roles already use the group domain", () => {
    const committee: CommitteeConfig = {
      contactUs: {},
      roles: [role("chair@group.example.org.uk")],
      fileTypes: [],
      expenses: {costPerMile: 0.28}
    };
    expect(committeeNeedsMailMove(committee, "group.ngx-ramblers.org.uk", "group.example.org.uk")).toEqual(false);
  });

});

describe("mail domain helpers", () => {

  it("names the ngx-ramblers mailbox domain from the environment", () => {
    expect(ngxRamblersMailDomain("finchley-hornsey")).toEqual("finchley-hornsey.ngx-ramblers.org.uk");
    expect(mailDomainForSiteHost("www.fhramblers.org.uk")).toEqual("fhramblers.org.uk");
    expect(mailDomainForSiteHost("https://fhramblers.org.uk")).toEqual("fhramblers.org.uk");
  });

});
