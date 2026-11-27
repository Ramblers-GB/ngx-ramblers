import expect from "expect";
import { describe, it } from "mocha";
import {
  InboxJunkSweepCandidate,
  InboxSenderDecision,
  InboxSenderRule,
  InboxSenderRuleScope,
  InboxThreadFolder
} from "../../../projects/ngx-ramblers/src/app/models/inbox.model";
import { junkSweepEligible, knownCorrespondents, junkSweepMatches, junkSweepRuleFor, junkSweepSenderCounts, junkSweepTargets } from "./inbox-junk-sweep";

function rule(scope: InboxSenderRuleScope, value: string, decision: InboxSenderDecision = InboxSenderDecision.JUNK): InboxSenderRule {
  return {tenantSlug: "group", scope, value, decision, updatedAt: 0, updatedByMemberId: null};
}

function candidate(threadId: string, email: string, overrides: Partial<InboxJunkSweepCandidate> = {}): InboxJunkSweepCandidate {
  return {threadId, roleType: "secretary", email, folder: InboxThreadFolder.INBOX, userFolderId: null, unread: true, ...overrides};
}

describe("inbox junk sweep", () => {
  describe("junkSweepRuleFor", () => {
    const addressRules = new Set(["offers@example.com"]);
    const domainRules = new Set(["spammy.example.net"]);

    it("matches a sender address marked as junk", () => {
      expect(junkSweepRuleFor("offers@example.com", addressRules, domainRules, new Set())).toEqual({scope: InboxSenderRuleScope.ADDRESS, value: "offers@example.com"});
    });

    it("matches a sender at a junk domain or one of its subdomains", () => {
      expect(junkSweepRuleFor("sales@spammy.example.net", addressRules, domainRules, new Set())).toEqual({scope: InboxSenderRuleScope.DOMAIN, value: "spammy.example.net"});
      expect(junkSweepRuleFor("sales@mail.spammy.example.net", addressRules, domainRules, new Set())).toEqual({scope: InboxSenderRuleScope.DOMAIN, value: "spammy.example.net"});
    });

    it("leaves a sender marked as not junk alone, even at a junk domain", () => {
      expect(junkSweepRuleFor("friend@spammy.example.net", addressRules, domainRules, new Set(["friend@spammy.example.net"]))).toBeNull();
    });

    it("leaves an unrelated sender or a missing address alone", () => {
      expect(junkSweepRuleFor("walker@group.example.org.uk", addressRules, domainRules, new Set())).toBeNull();
      expect(junkSweepRuleFor("", addressRules, domainRules, new Set())).toBeNull();
    });
  });

  describe("junkSweepMatches", () => {
    const candidates = [
      candidate("a", "offers@example.com"),
      candidate("b", "sales@spammy.example.net"),
      candidate("c", "walker@group.example.org.uk")
    ];
    const rules = [rule(InboxSenderRuleScope.ADDRESS, "offers@example.com"), rule(InboxSenderRuleScope.DOMAIN, "spammy.example.net")];

    it("uses every junk rule when no targets are given", () => {
      expect(junkSweepMatches(candidates, rules, null).map(match => match.threadId)).toEqual(["a", "b"]);
    });

    it("uses only the targeted rules when targets are given", () => {
      expect(junkSweepMatches(candidates, rules, [{scope: InboxSenderRuleScope.DOMAIN, value: "spammy.example.net"}]).map(match => match.threadId)).toEqual(["b"]);
      expect(junkSweepMatches(candidates, rules, [])).toEqual([]);
    });

    it("ignores rules that say not junk", () => {
      expect(junkSweepMatches(candidates, [rule(InboxSenderRuleScope.DOMAIN, "spammy.example.net", InboxSenderDecision.NOT_JUNK)], null)).toEqual([]);
    });
  });

  describe("junkSweepEligible", () => {
    it("leaves people the group corresponds with alone when only their domain is junk, but not when their address is", () => {
      const matches = junkSweepMatches(
        [candidate("a", "known@spammy.example.net"), candidate("b", "stranger@spammy.example.net"), candidate("c", "known@example.com")],
        [rule(InboxSenderRuleScope.DOMAIN, "spammy.example.net"), rule(InboxSenderRuleScope.ADDRESS, "known@example.com")],
        null);
      expect(junkSweepEligible(matches, new Set(["known@spammy.example.net", "known@example.com"])).map(match => match.threadId)).toEqual(["b", "c"]);
    });
  });

  describe("junkSweepSenderCounts", () => {
    it("counts conversations per rule, most first", () => {
      const matches = junkSweepMatches(
        [candidate("a", "one@spammy.example.net"), candidate("b", "two@spammy.example.net"), candidate("c", "offers@example.com")],
        [rule(InboxSenderRuleScope.DOMAIN, "spammy.example.net"), rule(InboxSenderRuleScope.ADDRESS, "offers@example.com")],
        null);
      expect(junkSweepSenderCounts(matches)).toEqual([
        {scope: InboxSenderRuleScope.DOMAIN, value: "spammy.example.net", count: 2},
        {scope: InboxSenderRuleScope.ADDRESS, value: "offers@example.com", count: 1}
      ]);
    });
  });

  describe("junkSweepTargets", () => {
    it("sweeps every rule when the request names no targets", () => {
      expect(junkSweepTargets({})).toBeNull();
      expect(junkSweepTargets(null)).toBeNull();
    });

    it("keeps well-formed targets, lower-cased, and drops the rest", () => {
      expect(junkSweepTargets({targets: [
        {scope: InboxSenderRuleScope.DOMAIN, value: " Spammy.Example.NET "},
        {scope: "nonsense" as InboxSenderRuleScope, value: "x"},
        {scope: InboxSenderRuleScope.ADDRESS, value: ""}
      ]})).toEqual([{scope: InboxSenderRuleScope.DOMAIN, value: "spammy.example.net"}]);
    });
  });

  describe("knownCorrespondents", () => {
    it("recognises a correspondent whatever the case of the stored address", () => {
      expect(knownCorrespondents(["alex.reed@example.com", "stranger@example.com"], ["Alex.Reed@Example.com ", "someone.else@example.com", null]))
        .toEqual(new Set(["alex.reed@example.com"]));
    });
  });
});
