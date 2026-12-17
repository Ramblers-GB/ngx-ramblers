import expect from "expect";
import { describe, it } from "mocha";
import { becameFullyUnsubscribed, membersToReportAsFullyOptedOut } from "./member-consent-writeback";
import { Member } from "../../../projects/ngx-ramblers/src/app/models/member.model";

describe("membersToReportAsFullyOptedOut", () => {
  const prior = new Map([["m1", [{id: 1, subscribed: true}]]]);

  it("reports a member who took themselves off every list", () => {
    const saved = {id: "m1", salesforceMemberRef: "ref", email: "jo@example.org", mail: {subscriptions: [{id: 1, subscribed: false}]}} as unknown as Member;
    expect(membersToReportAsFullyOptedOut([saved], prior).map(member => member.id)).toEqual(["m1"]);
  });

  it("never reports a member taken off the lists because Head office says they are suspended or not in the group", () => {
    const saved = {id: "m1", salesforceMemberRef: "ref", email: "jo@example.org", teamEmailsIgnoredReason: "Membership suspended", mail: {subscriptions: [{id: 1, subscribed: false}]}} as unknown as Member;
    expect(membersToReportAsFullyOptedOut([saved], prior)).toEqual([]);
  });
});

describe("becameFullyUnsubscribed", () => {

  it("fires when the last active subscription is removed", () => {
    expect(becameFullyUnsubscribed([{id: 1, subscribed: true}], [{id: 1, subscribed: false}])).toEqual(true);
  });

  it("fires when every subscribed list is unticked at once", () => {
    const prior = [{id: 1, subscribed: true}, {id: 2, subscribed: true}];
    const next = [{id: 1, subscribed: false}, {id: 2, subscribed: false}];
    expect(becameFullyUnsubscribed(prior, next)).toEqual(true);
  });

  it("does not fire when one of several subscriptions remains", () => {
    const prior = [{id: 1, subscribed: true}, {id: 2, subscribed: true}];
    const next = [{id: 1, subscribed: false}, {id: 2, subscribed: true}];
    expect(becameFullyUnsubscribed(prior, next)).toEqual(false);
  });

  it("does not fire when the member was already fully unsubscribed", () => {
    expect(becameFullyUnsubscribed([{id: 1, subscribed: false}], [{id: 1, subscribed: false}])).toEqual(false);
  });

  it("does not fire for a brand new member who starts with no subscriptions", () => {
    expect(becameFullyUnsubscribed(undefined, [{id: 1, subscribed: false}])).toEqual(false);
  });
});
