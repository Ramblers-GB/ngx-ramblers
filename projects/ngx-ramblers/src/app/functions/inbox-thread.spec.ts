import { describe, expect, it } from "vitest";
import { foldersExcludedFromInboxList, foldersExcludedFromLiveMatch, hiddenInboxFolders, InboxAddressSearchField, InboxAddressSearchScope, InboxMessage, InboxMessageDirection, InboxReplyComposeResponse, InboxSenderRuleScope, InboxThread, InboxThreadFolder } from "../models/inbox.model";
import {
  collapseInboxSends,
  inboxJunkSweepSenderSummary,
  inboxDisplayedAddressLine,
  inboxMessageRecipientLine,
  inboxMessageCcAddresses,
  inboxMessageToAddresses,
  inboxSendWasSeparateCopies,
  inboxFolderMovedToTrash,
  inboxFolderSlug,
  inboxFolderViewParamKey,
  inboxMessageAt,
  inboxMessageMatchingId,
  inboxThreadHeaderFrom,
  inboxThreadHeaderTo,
  inboxThreadRowFrom,
  inboxThreadRowPreview,
  inboxThreadRowTo,
  inboxThreadId,
  inboxThreadMatchingSlug,
  inboxThreadUrlSlug,
  aliasMailboxHeading,
  aliasMailboxLabel,
  deliveredToFromMessage,
  inboxThreadLocationLabel,
  inboxThreadRoleLine,
  inboxThreadSlug,
  inboxUserFolderIdFromView,
  inboxUserFolderKeyFromView,
  inboxUserFolderView,
  isInboxThreadMongoId,
  isInboxUserFolderView,
  newestInboxMessage,
  INBOX_OPEN_INLINE_HTML_MAX,
  threadMessagesForOpen,
  inboxAddressSearch,
  inboxEmailSearch,
  inboxFindablePeople,
  inboxPersonName,
  inboxPersonSearch,
  inboxAddressSearchTerm,
  replyAllRecipients,
  uniqueInboxFolderSlug,
  validatedInboxColumnShare
} from "./inbox-thread";

function thread(overrides: Partial<InboxThread> = {}): InboxThread {
  return {
    id: "thread-1",
    normalisedSubject: "Group area email project",
    subject: "Re: Group area email project",
    lastSeenAt: 1000,
    ...overrides
  } as InboxThread;
}

describe("validatedInboxColumnShare", () => {
  const fallback = {from: 1.1, to: 1.4, location: 1.2, subject: 2, date: 1.5};

  it("accepts a complete set of bounded column shares", () => {
    const candidate = {from: 2, to: 1, location: 1.5, subject: 3, date: 1};
    expect(validatedInboxColumnShare(candidate, fallback)).toEqual(candidate);
  });

  it("fills a missing location share from the fallback without resetting the other columns", () => {
    const candidate = {from: 2, to: 1, subject: 3, date: 1};
    expect(validatedInboxColumnShare(candidate, fallback)).toEqual({...candidate, location: fallback.location});
  });

  it("falls back for incomplete, negative or extreme saved values", () => {
    expect(validatedInboxColumnShare({from: 2}, fallback)).toEqual(fallback);
    expect(validatedInboxColumnShare({from: -1, to: 1, subject: 2, date: 1}, fallback)).toEqual(fallback);
    expect(validatedInboxColumnShare({from: 100, to: 1, subject: 2, date: 1}, fallback)).toEqual(fallback);
  });
});

describe("inboxThreadLocationLabel", () => {
  it("shows the folder name when the conversation is filed", () => {
    expect(inboxThreadLocationLabel("Welcomes", "Membership Co-ordinator")).toEqual("Welcomes");
  });

  it("shows the folder name when looking at that folder", () => {
    expect(inboxThreadLocationLabel("To Delete", "Chairman & Website Design")).toEqual("To Delete");
  });

  it("shows the role when the conversation is still in the inbox", () => {
    expect(inboxThreadLocationLabel(null, "Chairman")).toEqual("Chairman");
  });
});

describe("inboxThreadSlug", () => {

  it("kebab cases the normalised subject so the URL stays readable", () => {
    expect(inboxThreadSlug(thread())).toEqual("group-area-email-project");
  });

  it("ignores the Re: prefix by preferring the normalised subject", () => {
    expect(inboxThreadSlug(thread({normalisedSubject: "Mailing list settings"}))).toEqual("mailing-list-settings");
  });

  it("falls back to the raw subject when there is no normalised subject", () => {
    expect(inboxThreadSlug(thread({normalisedSubject: undefined, subject: "Member Bulk Load"}))).toEqual("member-bulk-load");
  });

  it("returns an empty slug when the thread has no subject at all", () => {
    expect(inboxThreadSlug(thread({normalisedSubject: undefined, subject: undefined}))).toEqual("");
  });

  it("finds the thread whose slug matches", () => {
    const wanted = thread({id: "thread-2", normalisedSubject: "Walk import problems"});
    const found = inboxThreadMatchingSlug([thread(), wanted], "walk-import-problems");
    expect(found?.id).toEqual("thread-2");
  });

  it("prefers the most recently seen thread when subjects collide", () => {
    const older = thread({id: "older", lastSeenAt: 1000});
    const newer = thread({id: "newer", lastSeenAt: 2000});
    expect(inboxThreadMatchingSlug([older, newer], "group-area-email-project")?.id).toEqual("newer");
  });

  it("returns nothing when no thread matches", () => {
    expect(inboxThreadMatchingSlug([thread()], "no-such-thread")).toBeUndefined();
  });

});

describe("inboxThreadUrlSlug", () => {

  it("prefers the stored slug for the URL", () => {
    expect(inboxThreadUrlSlug(thread({slug: "stored-slug", normalisedSubject: "Other subject"}))).toEqual("stored-slug");
  });

  it("falls back to the subject slug when none is stored", () => {
    expect(inboxThreadUrlSlug(thread({slug: undefined}))).toEqual("group-area-email-project");
  });

});

describe("inboxThreadRoleLine", () => {

  it("uses the address the mail was sent from, not the mailbox the copy arrived in", () => {
    const sent = thread({
      lastDirection: InboxMessageDirection.OUTBOUND,
      sentFrom: {name: "Alex Member", email: "membership@other.example.org.uk"}
    });
    expect(inboxThreadRoleLine(sent, {name: "Chairman", email: "chairman@other.example.org.uk"}))
      .toEqual("from Alex Member <membership@other.example.org.uk>");
  });

  it("falls back to the mailbox when an older outbound thread has no sentFrom", () => {
    const sent = thread({lastDirection: InboxMessageDirection.OUTBOUND});
    expect(inboxThreadRoleLine(sent, {name: "Chairman", email: "chairman@other.example.org.uk"}))
      .toEqual("from Chairman <chairman@other.example.org.uk>");
  });

  it("keeps inbound mail as delivered to the mailbox", () => {
    const incoming = thread({lastDirection: InboxMessageDirection.INBOUND});
    expect(inboxThreadRoleLine(incoming, {name: "Chairman", email: "chairman@other.example.org.uk"}))
      .toEqual("to Chairman <chairman@other.example.org.uk>");
  });

  it("uses the role address the inbound mail was sent to when the role has more than one", () => {
    const incoming = thread({
      lastDirection: InboxMessageDirection.INBOUND,
      deliveredTo: {name: null, email: "member.one@example.org.uk"}
    });
    expect(inboxThreadRoleLine(incoming, {name: "System Administrator", email: "member.one@example.org.uk"}))
      .toEqual("to System Administrator <member.one@example.org.uk>");
  });

});

describe("aliasMailboxLabel", () => {

  it("names a role mailbox by its primary address", () => {
    expect(aliasMailboxLabel({roleType: "chairman", roleEmail: "chairman@example.co.uk", additionalEmails: []}))
      .toEqual("chairman@example.co.uk");
  });

  it("notes extra addresses on the same role mailbox", () => {
    expect(aliasMailboxLabel({
      roleType: "system-administrator",
      roleEmail: "ngx-project-lead@ngx-ramblers.org.uk",
      additionalEmails: ["member.one@ngx-ramblers.org.uk"]
    })).toEqual("ngx-project-lead@ngx-ramblers.org.uk + 1 more");
  });

  it("keeps the catch-all mailbox as Other inbox mail", () => {
    expect(aliasMailboxHeading({roleType: "_general_conn-1", roleEmail: "catchall@example.co.uk"}))
      .toEqual("Other inbox mail");
    expect(aliasMailboxLabel({roleType: "_general_conn-1", roleEmail: "catchall@example.co.uk", additionalEmails: ["extra@example.co.uk"]}))
      .toEqual("Other inbox mail");
  });

});

describe("deliveredToFromMessage", () => {

  it("picks the matching extra role address from the inbound To list", () => {
    const message = {
      to: [{name: null, email: "Member.One@ngx-ramblers.org.uk"}],
      cc: []
    } as InboxMessage;
    expect(deliveredToFromMessage(message, {
      roleEmail: "ngx-project-lead@ngx-ramblers.org.uk",
      additionalEmails: ["member.one@ngx-ramblers.org.uk"]
    })?.email).toEqual("Member.One@ngx-ramblers.org.uk");
  });

  it("picks a matching extra address from Cc when To is someone else", () => {
    const message = {
      to: [{name: null, email: "someone@example.org"}],
      cc: [{name: null, email: "member.one@ngx-ramblers.org.uk"}]
    } as InboxMessage;
    expect(deliveredToFromMessage(message, {
      roleEmail: "ngx-project-lead@ngx-ramblers.org.uk",
      additionalEmails: ["member.one@ngx-ramblers.org.uk"]
    })?.email).toEqual("member.one@ngx-ramblers.org.uk");
  });

  it("falls back to the primary role address when none of the headers match", () => {
    const message = {
      to: [{name: null, email: "someone@example.org"}],
      cc: []
    } as InboxMessage;
    expect(deliveredToFromMessage(message, {
      roleEmail: "ngx-project-lead@ngx-ramblers.org.uk",
      additionalEmails: ["member.one@ngx-ramblers.org.uk"]
    })).toEqual({name: null, email: "ngx-project-lead@ngx-ramblers.org.uk"});
  });

});

describe("inboxThreadId", () => {

  it("uses id when the thread has been mapped", () => {
    expect(inboxThreadId(thread({id: "thread-7"}))).toEqual("thread-7");
  });

  it("falls back to _id, because the threads endpoint returns lean documents", () => {
    const lean = {normalisedSubject: "Anything", _id: {toString: () => "6a61e92bbad5cb240142f17a"}} as unknown as InboxThread;
    expect(inboxThreadId(lean)).toEqual("6a61e92bbad5cb240142f17a");
  });

  it("returns an empty string rather than undefined when neither is present", () => {
    expect(inboxThreadId({} as InboxThread)).toEqual("");
  });

});

describe("isInboxThreadMongoId", () => {

  it("accepts a 24-character hex id", () => {
    expect(isInboxThreadMongoId("6a984fd06d0af36088dc720d")).toEqual(true);
  });

  it("rejects the subject slug used in inbox URLs", () => {
    expect(isInboxThreadMongoId("api-queries-and-actions")).toEqual(false);
  });

});

describe("newestInboxMessage", () => {

  it("picks by receivedAt or sentAt, not array order", () => {
    const olderInbound = {messageId: "older", receivedAt: 1000, sentAt: null} as InboxMessage;
    const newerOutbound = {messageId: "newer", receivedAt: null, sentAt: 2000} as InboxMessage;
    expect(newestInboxMessage([olderInbound, newerOutbound])?.messageId).toEqual("newer");
    expect(newestInboxMessage([newerOutbound, olderInbound])?.messageId).toEqual("newer");
  });

  it("returns null for an empty list", () => {
    expect(newestInboxMessage([])).toBeNull();
  });

});

describe("inboxThreadHeaderFrom and inboxThreadHeaderTo", () => {

  it("follows the message From and To, not the conversation partner", () => {
    const welcome = {
      messageId: "welcome",
      direction: InboxMessageDirection.INBOUND,
      from: {name: "Alex Member", email: "member.one@staging-lite.ngx-ramblers.org.uk"},
      to: [{name: "Zoe Young", email: "zoe.young184@staging-lite.ngx-ramblers.org.uk"}],
      receivedAt: 2000,
      sentAt: null
    } as InboxMessage;
    expect(inboxThreadHeaderFrom([welcome])?.email).toEqual("member.one@staging-lite.ngx-ramblers.org.uk");
    expect(inboxThreadHeaderTo([welcome]).map(address => address.email)).toEqual(["zoe.young184@staging-lite.ngx-ramblers.org.uk"]);
  });

  it("uses the newest message when the conversation has more than one", () => {
    const earlier = {
      messageId: "earlier",
      from: {name: "Alex Member", email: "member.one@example.org"},
      to: [{name: "Zoe Young", email: "zoe@example.org"}],
      receivedAt: 1000,
      sentAt: null
    } as InboxMessage;
    const reply = {
      messageId: "reply",
      from: {name: "Zoe Young", email: "zoe@example.org"},
      to: [{name: "Alex Member", email: "member.one@example.org"}],
      receivedAt: 2000,
      sentAt: null
    } as InboxMessage;
    expect(inboxThreadHeaderFrom([earlier, reply])?.email).toEqual("zoe@example.org");
    expect(inboxThreadHeaderTo([earlier, reply]).map(address => address.email)).toEqual(["member.one@example.org"]);
  });

  it("returns nothing when there are no messages yet", () => {
    expect(inboxThreadHeaderFrom([])).toBeNull();
    expect(inboxThreadHeaderTo([])).toEqual([]);
  });

  it("lists every address when several people were on To", () => {
    expect(inboxDisplayedAddressLine([{email: "one@example.com", name: "One"}])).toEqual("One <one@example.com>");
    expect(inboxDisplayedAddressLine([
      {email: "one@example.com", name: "One"},
      {email: "two@example.com", name: "Two"}
    ])).toEqual("One <one@example.com>, Two <two@example.com>");
    expect(inboxDisplayedAddressLine([])).toBeNull();
  });

});

describe("inboxMessageMatchingId", () => {

  it("finds the message with the given id", () => {
    const messages = [
      {messageId: "a", receivedAt: 1} as InboxMessage,
      {messageId: "b", receivedAt: 2} as InboxMessage
    ];
    expect(inboxMessageMatchingId(messages, "b")?.messageId).toEqual("b");
  });

  it("returns null when the id is missing or unknown", () => {
    expect(inboxMessageMatchingId([{messageId: "a"} as InboxMessage], null)).toBeNull();
    expect(inboxMessageMatchingId([{messageId: "a"} as InboxMessage], "missing")).toBeNull();
  });

  it("matches Message-IDs with or without wrapping angle brackets", () => {
    const messages = [{messageId: "<abc@example.com>", receivedAt: 1} as InboxMessage];
    expect(inboxMessageMatchingId(messages, "abc@example.com")?.messageId).toEqual("<abc@example.com>");
    expect(inboxMessageMatchingId(messages, "<abc@example.com>")?.messageId).toEqual("<abc@example.com>");
  });

});

describe("inboxMessageAt", () => {

  it("prefers receivedAt and falls back to sentAt", () => {
    expect(inboxMessageAt({receivedAt: 5, sentAt: 9} as InboxMessage)).toEqual(5);
    expect(inboxMessageAt({receivedAt: null, sentAt: 9} as InboxMessage)).toEqual(9);
  });

});

describe("replyAllRecipients", () => {

  const reply = {
    to: {email: "alex.reed@example.com", name: "Alex Reed"},
    cc: [{email: "shared-inbox@example.org.uk", name: "Shared inbox"}]
  } as InboxReplyComposeResponse;

  const target = {
    to: [{email: "support@group.example.org.uk", name: "Support"}, {email: "alex.reed@example.com", name: "Alex Reed"}],
    cc: [{email: "casey.taylor@example.com", name: "Casey Taylor"}]
  } as InboxMessage;

  it("gathers the original to and cc without shared-inbox suggestions", () => {
    const emails = replyAllRecipients(reply, target, []).map(address => address.email);
    expect(emails).toContain("casey.taylor@example.com");
    expect(emails).not.toContain("shared-inbox@example.org.uk");
  });

  it("excludes the person being replied to, so they are not also cc'd", () => {
    const emails = replyAllRecipients(reply, target, []).map(address => address.email);
    expect(emails).not.toContain("alex.reed@example.com");
  });

  it("excludes our own role addresses", () => {
    const emails = replyAllRecipients(reply, target, ["support@group.example.org.uk"]).map(address => address.email);
    expect(emails).not.toContain("support@group.example.org.uk");
  });

  it("de-duplicates addresses appearing in more than one header", () => {
    const duplicated = {to: [{email: "casey.taylor@example.com"}], cc: [{email: "casey.taylor@example.com"}]} as InboxMessage;
    expect(replyAllRecipients(reply, duplicated, []).filter(address => address.email === "casey.taylor@example.com").length).toEqual(1);
  });

  it("copes with a message that has no to or cc", () => {
    expect(replyAllRecipients(reply, {} as InboxMessage, []).map(address => address.email)).toEqual([]);
  });

});

describe("collapseInboxSends", () => {

  function outbound(overrides: Partial<InboxMessage>): InboxMessage {
    return {
      direction: InboxMessageDirection.OUTBOUND,
      from: {email: "member.one@ngx-ramblers.org.uk", name: "Alex Member"},
      subject: "Re: Group & Area Email Project",
      to: [{email: "ciaran.evans@ramblers.org.uk", name: "Ciaran Evans"}],
      cc: [],
      receivedAt: null,
      ...overrides
    } as InboxMessage;
  }

  it("keeps a follow-up with a different body sent a few minutes later on the same subject", () => {
    const first = outbound({
      messageId: "<first@mail>",
      sentAt: 1_787_066_134_596,
      bodyHtml: "<p>Hi Ciaran,</p><p>Just checking in on the meeting.</p>"
    });
    const followUp = outbound({
      messageId: "<follow-up@mail>",
      sentAt: 1_787_066_374_642,
      bodyHtml: "<p>Sorry, those weekdays were a day out.</p>"
    });
    const collapsed = collapseInboxSends([first, followUp]);
    expect(collapsed.map(message => message.messageId)).toEqual(["<first@mail>", "<follow-up@mail>"]);
  });

  it("still folds identical copies of one send, including extra recipients", () => {
    const first = outbound({
      messageId: "<send-a@mail>",
      sentAt: 1000,
      bodyHtml: "<p>Welcome to The Group</p>",
      to: [{email: "one@example.com", name: "One"}]
    });
    const copy = outbound({
      messageId: "<send-b@mail>",
      sentAt: 2000,
      bodyHtml: "<p>Welcome to The Group</p>",
      to: [{email: "two@example.com", name: "Two"}]
    });
    const collapsed = collapseInboxSends([first, copy]);
    expect(collapsed.length).toEqual(1);
    expect(collapsed[0].to.map(address => address.email)).toEqual(["one@example.com"]);
    expect(collapsed[0].deliveryRecipients.map(address => address.email)).toEqual(["one@example.com", "two@example.com"]);
    expect(inboxMessageRecipientLine(collapsed[0])).toEqual("Sent as 2 separate emails");
    expect(inboxSendWasSeparateCopies(collapsed[0])).toEqual(true);
  });

  it("treats one message sent To one person and Cc another as a single send", () => {
    const message = outbound({
      messageId: "<one-send@mail>",
      sentAt: 1000,
      bodyHtml: "<p>Hello both</p>",
      to: [{email: "to@example.com", name: "To Person"}],
      cc: [{email: "cc@example.com", name: "Cc Person"}],
      deliveryRecipients: [{email: "to@example.com", name: "To Person"}, {email: "cc@example.com", name: "Cc Person"}]
    });
    expect(inboxSendWasSeparateCopies(message)).toEqual(false);
    expect(inboxMessageRecipientLine(message)).toEqual("To Person <to@example.com>");
    expect(inboxMessageToAddresses(message).map(address => address.email)).toEqual(["to@example.com"]);
    expect(inboxMessageCcAddresses(message).map(address => address.email)).toEqual(["cc@example.com"]);
  });

  it("fills an empty stub from the later copy of the same send", () => {
    const stub = outbound({messageId: "<stub@mail>", sentAt: 1000, bodyHtml: "", bodyText: ""});
    const full = outbound({messageId: "<full@mail>", sentAt: 2000, bodyHtml: "<p>Welcome</p>"});
    const collapsed = collapseInboxSends([stub, full]);
    expect(collapsed.length).toEqual(1);
    expect(collapsed[0].bodyHtml).toEqual("<p>Welcome</p>");
  });

  it("does not fold two matching bodies once they are more than five minutes apart", () => {
    const first = outbound({messageId: "<early@mail>", sentAt: 0, bodyHtml: "<p>Same</p>"});
    const later = outbound({messageId: "<late@mail>", sentAt: 5 * 60 * 1000 + 1, bodyHtml: "<p>Same</p>"});
    expect(collapseInboxSends([first, later]).map(message => message.messageId)).toEqual(["<early@mail>", "<late@mail>"]);
  });

});

describe("threadMessagesForOpen", () => {
  function outbound(overrides: Partial<InboxMessage>): InboxMessage {
    return {
      direction: InboxMessageDirection.OUTBOUND,
      from: {email: "alex.reed@example.com", name: "Alex Reed"},
      subject: "Contributor environment bundle",
      to: [{email: "chair@group.example.org.uk", name: "Chair"}],
      cc: [],
      receivedAt: null,
      ...overrides
    } as InboxMessage;
  }

  it("keeps the newest HTML even when it is larger than the inline limit", () => {
    const older = outbound({
      messageId: "<old@mail>",
      sentAt: 1000,
      bodyHtml: "x".repeat(INBOX_OPEN_INLINE_HTML_MAX + 1),
      bodyText: "older preview"
    });
    const newest = outbound({
      messageId: "<new@mail>",
      sentAt: 2000,
      bodyHtml: "y".repeat(INBOX_OPEN_INLINE_HTML_MAX + 1),
      bodyText: "newest"
    });
    const opened = threadMessagesForOpen([older, newest]);
    expect(opened[0].bodyHtml).toBeNull();
    expect(opened[0].bodyHtmlDeferred).toBe(true);
    expect(opened[0].bodyText).toEqual("older preview");
    expect(opened[1].bodyHtml?.length).toEqual(INBOX_OPEN_INLINE_HTML_MAX + 1);
    expect(opened[1].bodyHtmlDeferred).toBeUndefined();
  });

  it("keeps small HTML on older messages", () => {
    const older = outbound({messageId: "<old@mail>", sentAt: 1000, bodyHtml: "<p>Hi</p>"});
    const newest = outbound({messageId: "<new@mail>", sentAt: 2000, bodyHtml: "<p>Later</p>"});
    const opened = threadMessagesForOpen([older, newest]);
    expect(opened.map(message => message.bodyHtml)).toEqual(["<p>Hi</p>", "<p>Later</p>"]);
  });
});

describe("hiddenInboxFolders", () => {

  it("keeps junk and deleted out of the live inbox", () => {
    expect(hiddenInboxFolders()).toEqual([InboxThreadFolder.JUNK, InboxThreadFolder.DELETED]);
  });

  it("keeps sent and drafts out of the Inbox folder list", () => {
    expect(foldersExcludedFromInboxList()).toEqual([
      InboxThreadFolder.JUNK,
      InboxThreadFolder.DELETED,
      InboxThreadFolder.SENT,
      InboxThreadFolder.DRAFTS
    ]);
  });

  it("keeps junk, deleted and drafts out of live conversation matching and Sent", () => {
    expect(foldersExcludedFromLiveMatch()).toEqual([
      InboxThreadFolder.JUNK,
      InboxThreadFolder.DELETED,
      InboxThreadFolder.DRAFTS
    ]);
  });

});

describe("inbox user folder views", () => {

  const walkReports = {id: "aaaaaaaaaaaaaaaaaaaaaaaa", name: "Walk reports", slug: "walk-reports", sortIndex: 0, unreadCount: 1};

  it("uses the folder slug in the mailbox view", () => {
    expect(inboxUserFolderView(walkReports)).toBe("folder:walk-reports");
    expect(inboxUserFolderIdFromView("folder:walk-reports", [walkReports])).toBe(walkReports.id);
  });

  it("still opens a mailbox view that used the folder id", () => {
    expect(inboxUserFolderIdFromView("folder:aaaaaaaaaaaaaaaaaaaaaaaa", [walkReports])).toBe(walkReports.id);
    expect(inboxUserFolderIdFromView("folder:aaaaaaaaaaaaaaaaaaaaaaaa")).toBe(walkReports.id);
  });

  it("kebab-cases a folder name for the slug", () => {
    expect(inboxFolderSlug("Walk reports")).toBe("walk-reports");
    expect(uniqueInboxFolderSlug("walk-reports", ["walk-reports"])).toBe("walk-reports-2");
  });

  it("treats folders named under Deleted or Trash as mail-client trash moves", () => {
    expect(inboxFolderMovedToTrash("Deleted/Mongo2")).toBe(true);
    expect(inboxFolderMovedToTrash("Trash/Walks")).toBe(true);
    expect(inboxFolderMovedToTrash("Deleted Items/Walks")).toBe(true);
    expect(inboxFolderMovedToTrash("Mongo")).toBe(false);
    expect(inboxFolderMovedToTrash("Cloudflare")).toBe(false);
  });

  it("returns null when the mailbox view is not a user folder", () => {
    expect(isInboxUserFolderView("folders")).toBe(false);
    expect(inboxUserFolderKeyFromView("inbox")).toBe(null);
    expect(inboxUserFolderIdFromView("inbox")).toBe(null);
    expect(inboxUserFolderIdFromView("folder:")).toBe(null);
    expect(inboxUserFolderIdFromView(null)).toBe(null);
  });

});

describe("inboxThreadRowFrom and inboxThreadRowTo", () => {
  const inbound = {
    lastDirection: InboxMessageDirection.INBOUND,
    externalAddress: {name: "Jane Member", email: "jane@example.com"},
    deliveredTo: {name: "Treasurer", email: "treasurer@group.org.uk"}
  } as InboxThread;
  const outbound = {
    lastDirection: InboxMessageDirection.OUTBOUND,
    externalAddress: {name: "Jane Member", email: "jane@example.com"},
    sentFrom: {name: "Treasurer", email: "treasurer@group.org.uk"}
  } as InboxThread;

  it("shows the correspondent as From and our address as To for an inbound thread", () => {
    expect(inboxThreadRowFrom(inbound)).toBe("Jane Member <jane@example.com>");
    expect(inboxThreadRowTo(inbound, inbound.deliveredTo)).toBe("Treasurer <treasurer@group.org.uk>");
    expect(inboxThreadRowPreview(inbound)).toBe("Latest incoming message");
  });

  it("shows the actual inbound sender when the counterparty is the recipient", () => {
    const thread = {...inbound, externalAddress: inbound.deliveredTo, receivedFrom: {name: "Alex Reed", email: "webmaster@group.example.org.uk"}};
    expect(inboxThreadRowFrom(thread)).toBe("Alex Reed <webmaster@group.example.org.uk>");
    expect(inboxThreadRowTo(thread, inbound.deliveredTo)).toBe("Treasurer <treasurer@group.org.uk>");
  });

  it("keeps the correspondent as From after we reply, with You: on the preview", () => {
    expect(inboxThreadRowFrom(outbound)).toBe("Jane Member <jane@example.com>");
    expect(inboxThreadRowTo(outbound, outbound.sentFrom)).toBe("Treasurer <treasurer@group.org.uk>");
    expect(inboxThreadRowPreview(outbound)).toBe("You: sent the latest message");
  });

  it("falls back to the correspondent email when the name is missing", () => {
    const bare = {lastDirection: InboxMessageDirection.OUTBOUND, externalAddress: {name: "", email: "jane@example.com"}} as InboxThread;
    expect(inboxThreadRowFrom(bare)).toBe("jane@example.com");
    expect(inboxThreadRowTo(bare, {name: null, email: "treasurer@group.org.uk"})).toBe("treasurer@group.org.uk");
  });
});

describe("inboxJunkSweepSenderSummary", () => {
  it("lists how many conversations each sender or domain accounts for", () => {
    expect(inboxJunkSweepSenderSummary([
      {scope: InboxSenderRuleScope.DOMAIN, value: "spammy.example.net", count: 9},
      {scope: InboxSenderRuleScope.ADDRESS, value: "offers@example.com", count: 5}
    ])).toBe("9 from spammy.example.net, 5 from offers@example.com");
  });
});

describe("inboxAddressSearch", () => {
  it("reads a person, an address or a domain from a from:, to: or any: search", () => {
    expect(inboxAddressSearch("any:\"Andrew  Hickling\"")).toEqual({field: InboxAddressSearchField.ANY, scope: InboxAddressSearchScope.NAME, value: "Andrew Hickling"});
    expect(inboxAddressSearch("from:Alice@Example.com")).toEqual({field: InboxAddressSearchField.FROM, scope: InboxAddressSearchScope.ADDRESS, value: "alice@example.com"});
    expect(inboxAddressSearch("  TO: @example.com ")).toEqual({field: InboxAddressSearchField.TO, scope: InboxAddressSearchScope.DOMAIN, value: "example.com"});
  });

  it("treats anything else as an ordinary search", () => {
    expect(inboxAddressSearch("alice@example.com")).toBeNull();
    expect(inboxAddressSearch("from:alice")).toBeNull();
    expect(inboxAddressSearch("any:\"\"")).toBeNull();
    expect(inboxAddressSearch("any:\"alice@example.com\"")).toBeNull();
    expect(inboxAddressSearch("cc:alice@example.com")).toBeNull();
    expect(inboxAddressSearch("from:alice@example.com minutes")).toBeNull();
    expect(inboxAddressSearch(null)).toBeNull();
  });
});

describe("inboxAddressSearchTerm", () => {
  it("writes each kind of search so that it reads back the same", () => {
    const searches = [
      inboxPersonSearch({name: "Andrew Hickling", email: "secretary@example.org.uk"}, InboxAddressSearchField.ANY),
      inboxEmailSearch("Alice@Example.com", InboxAddressSearchScope.ADDRESS, InboxAddressSearchField.TO),
      inboxEmailSearch("alice@example.com", InboxAddressSearchScope.DOMAIN, InboxAddressSearchField.FROM)
    ];
    expect(searches.map(search => inboxAddressSearchTerm(search))).toEqual(["any:\"Andrew Hickling\"", "to:alice@example.com", "from:@example.com"]);
    expect(searches.map(search => inboxAddressSearch(inboxAddressSearchTerm(search)))).toEqual(searches);
    expect(inboxAddressSearchTerm(null)).toBeNull();
  });
});

describe("inboxPersonSearch", () => {
  it("searches by name when there is one, and by address otherwise", () => {
    expect(inboxPersonSearch({name: " \"Andrew Hickling\" ", email: "a@example.com"}, InboxAddressSearchField.FROM)).toEqual({field: InboxAddressSearchField.FROM, scope: InboxAddressSearchScope.NAME, value: "Andrew Hickling"});
    expect(inboxPersonSearch({name: "a@example.com", email: "a@example.com"}, InboxAddressSearchField.ANY)).toEqual({field: InboxAddressSearchField.ANY, scope: InboxAddressSearchScope.ADDRESS, value: "a@example.com"});
    expect(inboxPersonSearch({name: null, email: "not-an-address"}, InboxAddressSearchField.ANY)).toBeNull();
  });

  it("keeps apostrophes in names", () => {
    expect(inboxPersonName("Seán O'Brien")).toBe("Seán O'Brien");
  });
});

describe("inboxFindablePeople", () => {
  it("lists each other person once, leaving out the group's own addresses", () => {
    expect(inboxFindablePeople([
      {name: "Andrew Hickling", email: "secretary@craven.example.org.uk"},
      {name: "andrew hickling", email: "andrew_hickling@example.com"},
      {name: null, email: "secretary@group.example.org.uk"},
      {name: null, email: "walker@example.com"},
      null,
      {name: "No address", email: ""}
    ], ["Secretary@group.example.org.uk"])).toEqual([
      {name: "Andrew Hickling", email: "secretary@craven.example.org.uk"},
      {name: null, email: "walker@example.com"}
    ]);
  });

  it("puts the parent folder in a nested folder's address, and still opens its older address", () => {
    const folder = (id: string, name: string, slug: string, parentId: string | null = null) => ({id, name, slug, parentId, sortIndex: 0, unreadCount: 0});
    const folders = [folder("1", "Paths", "paths"), folder("2", "Sent Items", "sent-items", "1"), folder("3", "Walks", "walks"), folder("4", "Sent Items", "sent-items-2", "3")];
    expect(folders.map(item => inboxFolderViewParamKey(item, folders))).toEqual(["paths", "paths-sent-items", "walks", "walks-sent-items"]);
    expect(inboxUserFolderIdFromView("folder:walks-sent-items", folders)).toBe("4");
    expect(inboxUserFolderIdFromView("folder:sent-items", folders)).toBe("2");
  });

  it("uses a folder's own address when two folders would share the same one", () => {
    const folders = [{id: "1", name: "A-B", slug: "a-b", sortIndex: 0, unreadCount: 0}, {id: "2", name: "A B", slug: "a-b-2", sortIndex: 1, unreadCount: 0}];
    expect(folders.map(item => inboxFolderViewParamKey(item, folders))).toEqual(["a-b", "a-b-2"]);
  });
});
