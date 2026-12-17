import { describe, expect, it } from "vitest";
import { emailComposerAllowed, fullyUnsubscribedAt, listUnsubscribedAt, memberSendBlockReason, memberSubscribedToList } from "./member-send-eligibility";
import { Member, MemberCookie } from "../models/member.model";
import { MemberSendBlockReason, MemberSendRules } from "../models/email-composer.model";

const allRules: MemberSendRules = {respectEmailBlocks: true, respectDoNotEmail: true, respectHeadOfficeConsent: true, referenceListId: null};

function member(overrides: Partial<Member> = {}): Member {
  return {id: "m1", email: "jo@example.com", groupMember: true, mail: {subscriptions: [{id: 3, subscribed: true}]}, ...overrides} as Member;
}

describe("member-send-eligibility", () => {
  it("treats a group member with an email address and a live subscription as subscribed", () => {
    expect(memberSubscribedToList(member(), 3)).toBe(true);
    expect(memberSubscribedToList(member({groupMember: false}), 3)).toBe(false);
    expect(memberSubscribedToList(member({email: ""}), 3)).toBe(false);
    expect(memberSubscribedToList(member(), 4)).toBe(false);
  });

  it("finds when a member left one list, and when they left every list", () => {
    const left = member({mail: {subscriptions: [{id: 3, subscribed: false, unsubscribedAt: 100}, {id: 4, subscribed: false, unsubscribedAt: 200}]}} as Partial<Member>);
    expect(listUnsubscribedAt(left, 3)).toBe(100);
    expect(fullyUnsubscribedAt(left)).toBe(200);
    expect(fullyUnsubscribedAt(member())).toBeNull();
  });

  it("gives the first reason a member cannot be emailed, in order: blocked, unsubscribed, do not email, no marketing consent", () => {
    expect(memberSendBlockReason(member({emailBlock: {reasonCode: "hardBounce"}} as Partial<Member>), allRules)).toBe(MemberSendBlockReason.BLOCKED);
    expect(memberSendBlockReason(member({mail: {subscriptions: [{id: 3, subscribed: false, unsubscribedAt: 100}]}} as Partial<Member>), allRules)).toBe(MemberSendBlockReason.UNSUBSCRIBED_FROM_ALL);
    expect(memberSendBlockReason(member({mail: {subscriptions: [{id: 3, subscribed: false, unsubscribedAt: 100}]}} as Partial<Member>), {...allRules, referenceListId: 3})).toBe(MemberSendBlockReason.UNSUBSCRIBED_FROM_LIST);
    expect(memberSendBlockReason(member({doNotEmail: true}), allRules)).toBe(MemberSendBlockReason.DO_NOT_EMAIL);
    expect(memberSendBlockReason(member({doNotEmail: true, emailMarketingConsent: false}), allRules)).toBe(MemberSendBlockReason.DO_NOT_EMAIL);
    expect(memberSendBlockReason(member({emailMarketingConsent: false}), allRules)).toBe(MemberSendBlockReason.NO_MARKETING_CONSENT);
    expect(memberSendBlockReason(member(), allRules)).toBeNull();
  });

  it("lets a member without Head office marketing consent be emailed when consent does not apply, but never one marked Do Not Email", () => {
    const pickedByName: MemberSendRules = {...allRules, respectHeadOfficeConsent: false};
    expect(memberSendBlockReason(member({emailMarketingConsent: false}), pickedByName)).toBeNull();
    expect(memberSendBlockReason(member({emailMarketingConsent: false, doNotEmail: true}), pickedByName)).toBe(MemberSendBlockReason.DO_NOT_EMAIL);
  });

  it("ignores blocks and unsubscribes unless the site respects them, and Do Not Email unless it is respected", () => {
    const noRules: MemberSendRules = {respectEmailBlocks: false, respectDoNotEmail: false, respectHeadOfficeConsent: false, referenceListId: null};
    expect(memberSendBlockReason(member({emailBlock: {reasonCode: "hardBounce"}, doNotEmail: true} as Partial<Member>), noRules)).toBeNull();
  });

  it("never lets a member Head office says is suspended, lapsed or not in the group be emailed, whatever the site settings", () => {
    const noRules: MemberSendRules = {respectEmailBlocks: false, respectDoNotEmail: false, respectHeadOfficeConsent: false, referenceListId: null};
    expect(memberSendBlockReason(member({teamEmailsIgnoredReason: "Membership suspended"}), noRules)).toBe(MemberSendBlockReason.NOT_CURRENT_MEMBER);
    expect(memberSendBlockReason(member({teamEmailsIgnoredReason: "Membership suspended", doNotEmail: true}), allRules)).toBe(MemberSendBlockReason.NOT_CURRENT_MEMBER);
  });

  it("lets committee members, social admins and walk admins use the email composer", () => {
    expect(emailComposerAllowed({committee: true} as MemberCookie)).toBe(true);
    expect(emailComposerAllowed({socialAdmin: true} as MemberCookie)).toBe(true);
    expect(emailComposerAllowed({walkAdmin: true} as MemberCookie)).toBe(true);
    expect(emailComposerAllowed({memberAdmin: true} as MemberCookie)).toBe(false);
    expect(emailComposerAllowed(null)).toBe(false);
  });
});
