import { describe, expect, it } from "vitest";
import { applyAutoSubscribeDefaults, setSelectionSubscription, setSubscription, subscribedByDefault, withholdListsFromIgnoredMember } from "./mail-subscription-defaults";
import { Member } from "../models/member.model";
import { MemberApplyMailContext } from "../models/member-bulk-apply.model";
import { ListSetting } from "../models/mail.model";
import { MailProvider } from "../models/system.model";

const listSetting: ListSetting = {id: 1, autoSubscribeNewMembers: true, memberSubscribable: true, requiresMemberEmailMarketingConsent: false} as ListSetting;
const mail: MemberApplyMailContext = {mailProvider: MailProvider.BREVO, respectHeadOfficeConsent: false, brevoListIds: [1], listSettings: [listSetting], autoSubscribeNewMembers: true};

function ignored(): Member {
  return {id: "m1", email: "jo@example.org", groupMember: false, teamEmailsIgnoredReason: "Membership suspended", mail: {subscriptions: [{id: 1, subscribed: true}]}} as unknown as Member;
}

describe("mail-subscription-defaults", () => {
  it("does not put a member on a list by default when they are ignored or marked Do Not Email", () => {
    expect(subscribedByDefault(listSetting, {email: "jo@example.org"} as Member)).toBe(true);
    expect(subscribedByDefault(listSetting, ignored())).toBe(false);
    expect(subscribedByDefault(listSetting, {email: "jo@example.org", doNotEmail: true} as Member)).toBe(false);
  });

  it("refuses to subscribe an ignored member to any list, however it is asked", () => {
    const viaSetting = ignored();
    setSubscription(viaSetting, 1, true, mail, 0);
    expect(viaSetting.mail.subscriptions[0].subscribed).toBe(false);
    const viaSelection = ignored();
    setSelectionSubscription(viaSelection, 1, true);
    expect(viaSelection.mail.subscriptions[0].subscribed).toBe(false);
  });

  it("takes an ignored member off every list when their record is saved, and leaves other members alone", () => {
    expect(withholdListsFromIgnoredMember(ignored(), 5).mail.subscriptions[0].subscribed).toBe(false);
    const current = {id: "m2", email: "al@example.org", mail: {subscriptions: [{id: 1, subscribed: true}]}} as unknown as Member;
    expect(withholdListsFromIgnoredMember(current, 5).mail.subscriptions[0].subscribed).toBe(true);
  });
});

describe("putting a reinstated member back on the group's lists", () => {
  it("leaves off a list they had unsubscribed themselves from", () => {
    const member = {id: "m1", email: "jo@example.org", groupMember: true, mail: {subscriptions: [{id: 1, subscribed: false, unsubscribedAt: 1}]}} as unknown as Member;
    expect(applyAutoSubscribeDefaults(member, mail, 2, true)).toBe(false);
    expect(member.mail.subscriptions[0].subscribed).toBe(false);
  });

  it("puts them back on a list they were taken off while suspended", () => {
    const member = {id: "m1", email: "jo@example.org", groupMember: true, mail: {subscriptions: [{id: 1, subscribed: false}]}} as unknown as Member;
    expect(applyAutoSubscribeDefaults(member, mail, 2, true)).toBe(true);
    expect(member.mail.subscriptions[0].subscribed).toBe(true);
  });
});

describe("lists a member load took a member off", () => {
  it("puts a reinstated member back on a list they lost for missing consent once consent is back", () => {
    const member = {id: "m1", email: "jo@example.org", groupMember: true, emailMarketingConsent: true, mail: {subscriptions: [{id: 1, subscribed: false, unsubscribedAt: 1, removedByMemberLoadAt: 1}]}} as unknown as Member;
    expect(applyAutoSubscribeDefaults(member, mail, 2, true)).toBe(true);
    expect(member.mail.subscriptions[0]).toEqual({id: 1, subscribed: true, unsubscribedAt: undefined});
  });

  it("keeps a reinstated member off a list they unsubscribed from after the member load took them off it", () => {
    const member = {id: "m1", email: "jo@example.org", groupMember: true, emailMarketingConsent: true, mail: {subscriptions: [{id: 1, subscribed: false, unsubscribedAt: 9, removedByMemberLoadAt: 1}]}} as unknown as Member;
    expect(applyAutoSubscribeDefaults(member, {...mail, listSettings: [{...listSetting, autoSubscribeNewMembers: false}]}, 10, true)).toBe(false);
  });

  it("keeps a reinstated member off a list once Head office marks them Do Not Email", () => {
    const member = {id: "m1", email: "jo@example.org", groupMember: true, doNotEmail: true, mail: {subscriptions: [{id: 1, subscribed: false, removedByMemberLoadAt: 1}]}} as unknown as Member;
    expect(applyAutoSubscribeDefaults(member, mail, 10, true)).toBe(false);
  });

  it("marks the lists it takes away from a suspended member", () => {
    expect(withholdListsFromIgnoredMember(ignored(), 5).mail.subscriptions).toEqual([{id: 1, subscribed: false, removedByMemberLoadAt: 5}]);
  });
});
