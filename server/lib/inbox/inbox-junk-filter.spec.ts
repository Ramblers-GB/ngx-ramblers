import expect from "expect";
import { describe, it } from "mocha";
import {
  InboxJunkReason,
  InboxJunkSignals,
  InboxMessage,
  InboxMessageDirection,
  InboxReaderProvider,
  InboxSenderDecision,
  InboxSenderRuleScope,
  InboxThreadFolder
} from "../../../projects/ngx-ramblers/src/app/models/inbox.model";
import { domainBlocklistListed, inboundJunkFolder, domainBlocklistRefused, domainWithParents, isBlindCopy, junkVerdict, senderRuleRefusal, senderRuleValue } from "./inbox-junk-filter";
import { authenticationFailedFromHeaderValues, authenticationFromHeaderValues } from "./inbox-message-authentication";

const internalEmails = new Set(["membership@group.example.org.uk", "chair@group.example.org.uk", "alex.reed@example.com"]);
const internalDomains = new Set(["group.example.org.uk"]);

function signals(overrides: Partial<InboxJunkSignals> = {}): InboxJunkSignals {
  return {
    addressDecision: null,
    domainDenied: false,
    trustedSender: false,
    blindCopy: false,
    catchAllRecipient: false,
    authenticationFailed: false,
    domainListed: false,
    ...overrides
  };
}

function message(overrides: Partial<InboxMessage> = {}): InboxMessage {
  return {
    threadId: "",
    mailboxConnectionId: null,
    direction: InboxMessageDirection.INBOUND,
    messageId: "<msg-1@example.net>",
    inReplyTo: null,
    references: [],
    from: {name: "Sender", email: "offers@throwaway.example.net"},
    to: [{name: null, email: "membership@group.example.org.uk"}],
    cc: [],
    subject: "Subject",
    bodyHtml: null,
    bodyText: null,
    receivedAt: null,
    sentAt: null,
    externalSource: InboxReaderProvider.CLOUDFLARE_INGRESS,
    externalId: null,
    attachments: [],
    ...overrides
  };
}

describe("inbox junk filter", () => {

  describe("junkVerdict", () => {
    it("keeps a message with no signals in the inbox", () => {
      expect(junkVerdict(signals())).toEqual({junk: false, reasons: []});
    });

    it("keeps an unknown sender's blind copy in the inbox when nothing else is wrong", () => {
      expect(junkVerdict(signals({blindCopy: true}))).toEqual({junk: false, reasons: []});
    });

    it("treats a blind copy to a catch-all address from an unknown sender as junk", () => {
      expect(junkVerdict(signals({blindCopy: true, catchAllRecipient: true}))).toEqual({junk: true, reasons: [InboxJunkReason.BLIND_COPY, InboxJunkReason.CATCH_ALL_RECIPIENT]});
    });

    it("keeps mail openly addressed to a catch-all address", () => {
      expect(junkVerdict(signals({catchAllRecipient: true}))).toEqual({junk: false, reasons: []});
    });

    it("keeps a blind copy to a catch-all address from a sender the group knows", () => {
      expect(junkVerdict(signals({blindCopy: true, catchAllRecipient: true, trustedSender: true}))).toEqual({junk: false, reasons: []});
    });

    it("adds blind copy as a reason when another signal files the message as junk", () => {
      expect(junkVerdict(signals({blindCopy: true, domainListed: true}))).toEqual({junk: true, reasons: [InboxJunkReason.BLIND_COPY, InboxJunkReason.DOMAIN_LISTED]});
    });

    it("keeps a trusted sender's blind copy in the inbox", () => {
      expect(junkVerdict(signals({blindCopy: true, trustedSender: true}))).toEqual({junk: false, reasons: []});
    });

    it("does not trust a sender whose authentication failed", () => {
      expect(junkVerdict(signals({trustedSender: true, authenticationFailed: true})))
        .toEqual({junk: true, reasons: [InboxJunkReason.AUTHENTICATION_FAILED]});
    });

    it("lists every reason that applies", () => {
      expect(junkVerdict(signals({blindCopy: true, authenticationFailed: true, domainListed: true})).reasons)
        .toEqual([InboxJunkReason.BLIND_COPY, InboxJunkReason.AUTHENTICATION_FAILED, InboxJunkReason.DOMAIN_LISTED]);
    });

    it("files a sender marked as junk even when they are trusted", () => {
      expect(junkVerdict(signals({addressDecision: InboxSenderDecision.JUNK, trustedSender: true})))
        .toEqual({junk: true, reasons: [InboxJunkReason.DENIED_SENDER]});
    });

    it("keeps a sender marked as not junk even when every other signal fires", () => {
      expect(junkVerdict(signals({addressDecision: InboxSenderDecision.NOT_JUNK, domainDenied: true, blindCopy: true, authenticationFailed: true, domainListed: true})))
        .toEqual({junk: false, reasons: []});
    });

    it("files a sender from a denied domain unless they are trusted", () => {
      expect(junkVerdict(signals({domainDenied: true}))).toEqual({junk: true, reasons: [InboxJunkReason.DENIED_DOMAIN]});
      expect(junkVerdict(signals({domainDenied: true, trustedSender: true}))).toEqual({junk: false, reasons: []});
    });
  });

  describe("isBlindCopy", () => {
    it("is false when a role address is a visible recipient", () => {
      expect(isBlindCopy(message(), internalEmails, internalDomains)).toBe(false);
    });

    it("is false when any address at the site's domain is visible, including cc", () => {
      expect(isBlindCopy(message({to: [{name: null, email: "someone@elsewhere.example.com"}], cc: [{name: null, email: "Walks@Group.Example.org.uk"}]}), internalEmails, internalDomains)).toBe(false);
    });

    it("is true when the visible recipient is someone else entirely", () => {
      expect(isBlindCopy(message({to: [{name: null, email: "someone@elsewhere.example.com"}]}), internalEmails, internalDomains)).toBe(true);
    });

    it("is true when there are no visible recipients", () => {
      expect(isBlindCopy(message({to: [], cc: []}), internalEmails, internalDomains)).toBe(true);
    });
  });

  describe("authentication results", () => {
    const passing = "i=1; mx.example.net; dkim=pass header.d=example.net; spf=pass smtp.mailfrom=example.net; dmarc=pass header.from=example.net";

    it("reads passes the same way for every provider", () => {
      expect(authenticationFromHeaderValues([passing])).toEqual({dmarcPass: true, dkimPass: true, spfPass: true});
    });

    it("treats a DMARC failure, or an SPF failure without a DKIM pass, as failed", () => {
      expect(authenticationFailedFromHeaderValues(["mx.example.net; dmarc=fail header.from=example.net"])).toBe(true);
      expect(authenticationFailedFromHeaderValues(["mx.example.net; spf=fail smtp.mailfrom=example.net"])).toBe(true);
      expect(authenticationFailedFromHeaderValues(["mx.example.net; spf=fail smtp.mailfrom=example.net; dkim=fail"])).toBe(true);
    });

    it("does not fail forwarded mail whose SPF fails but which DKIM or DMARC vouches for", () => {
      expect(authenticationFailedFromHeaderValues(["mx.example.net; spf=fail smtp.mailfrom=forwarder.example.com; dkim=pass header.d=example.net; dmarc=pass header.from=example.net"])).toBe(false);
      expect(authenticationFailedFromHeaderValues(["mx.example.net; spf=fail smtp.mailfrom=forwarder.example.com; dkim=pass header.d=example.net"])).toBe(false);
      expect(authenticationFailedFromHeaderValues(["mx.example.net; dmarc=fail header.from=example.net", "i=1; arc.example.com; dmarc=pass header.from=example.net"])).toBe(false);
    });

    it("does not treat a pass, a soft failure, a DKIM failure or no headers as failed", () => {
      expect(authenticationFailedFromHeaderValues([passing])).toBe(false);
      expect(authenticationFailedFromHeaderValues(["mx.example.net; spf=softfail; dkim=fail"])).toBe(false);
      expect(authenticationFailedFromHeaderValues([])).toBe(false);
    });
  });

  describe("domain blocklist answers", () => {
    it("counts a listing answer and ignores a refusal answer", () => {
      expect(domainBlocklistListed(["127.0.1.2"])).toBe(true);
      expect(domainBlocklistListed(["127.255.255.254"])).toBe(false);
      expect(domainBlocklistListed([])).toBe(false);
    });

    it("recognises a refusal answer so the check can be paused", () => {
      expect(domainBlocklistRefused(["127.255.255.254"])).toBe(true);
      expect(domainBlocklistRefused(["127.0.1.2"])).toBe(false);
    });
  });

  describe("sender rules", () => {
    it("checks a domain and each parent domain, but not the bare top-level domain", () => {
      expect(domainWithParents("mail.offers.example.net")).toEqual(["mail.offers.example.net", "offers.example.net", "example.net"]);
      expect(domainWithParents("")).toEqual([]);
    });

    it("remembers the address or the domain of the sender", () => {
      expect(senderRuleValue(InboxSenderRuleScope.ADDRESS, "Offers@Throwaway.Example.net")).toEqual("offers@throwaway.example.net");
      expect(senderRuleValue(InboxSenderRuleScope.DOMAIN, "Offers@Throwaway.Example.net")).toEqual("throwaway.example.net");
    });

    it("refuses to remember the site's own addresses and domain", () => {
      expect(senderRuleRefusal(InboxSenderRuleScope.ADDRESS, "alex.reed@example.com", internalEmails, internalDomains)).toContain("own addresses");
      expect(senderRuleRefusal(InboxSenderRuleScope.ADDRESS, "walks@group.example.org.uk", internalEmails, internalDomains)).toContain("own addresses");
      expect(senderRuleRefusal(InboxSenderRuleScope.DOMAIN, "group.example.org.uk", internalEmails, internalDomains)).toContain("own domain");
    });

    it("refuses to deny a domain that many people share", () => {
      expect(senderRuleRefusal(InboxSenderRuleScope.DOMAIN, "gmail.com", internalEmails, internalDomains)).toContain("shared by many people");
      expect(senderRuleRefusal(InboxSenderRuleScope.ADDRESS, "someone@gmail.com", internalEmails, internalDomains)).toBeNull();
    });

    it("accepts an ordinary sender", () => {
      expect(senderRuleRefusal(InboxSenderRuleScope.DOMAIN, "throwaway.example.net", internalEmails, internalDomains)).toBeNull();
    });
  });

  describe("inboundJunkFolder", () => {
    const junk = {junk: true, reasons: [InboxJunkReason.AUTHENTICATION_FAILED]};

    it("files junk for a shared role mailbox in Junk", () => {
      expect(inboundJunkFolder(junk, "secretary", ["welfare"], true)).toEqual(InboxThreadFolder.JUNK);
    });

    it("keeps junk for a private role mailbox in that role's inbox, as Junk is shared with everyone who can read it", () => {
      expect(inboundJunkFolder(junk, "welfare", ["welfare"], true)).toEqual(InboxThreadFolder.INBOX);
    });

    it("files mail that is not junk in the inbox", () => {
      expect(inboundJunkFolder({junk: false, reasons: []}, "secretary", [], true)).toEqual(InboxThreadFolder.INBOX);
    });

    it("keeps junk in the inbox when nobody on the site can read Junk, as in Private mode or with no Junk grant", () => {
      expect(inboundJunkFolder(junk, "secretary", [], false)).toEqual(InboxThreadFolder.INBOX);
    });
  });
});
