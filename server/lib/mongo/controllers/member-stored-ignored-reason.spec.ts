import expect from "expect";
import { describe, it } from "mocha";
import { Member } from "../../../../projects/ngx-ramblers/src/app/models/member.model";
import { withStoredIgnoredReason } from "./member";

describe("saving a member Head office says is suspended", () => {
  const stored = {id: "m1", teamEmailsIgnoredReason: "Membership suspended"} as Member;

  it("keeps them off every list even when the save leaves out why they are suspended", () => {
    const saved = withStoredIgnoredReason({id: "m1", mail: {subscriptions: [{id: 1, subscribed: true}]}} as Member, stored);
    expect(saved.mail.subscriptions.map(subscription => [subscription.subscribed, !!subscription.removedByMemberLoadAt])).toEqual([[false, true]]);
  });

  it("follows the save when it says whether they are suspended", () => {
    const saved = withStoredIgnoredReason({id: "m1", teamEmailsIgnoredReason: null, mail: {subscriptions: [{id: 1, subscribed: true}]}} as Member, stored);
    expect(saved.mail.subscriptions).toEqual([{id: 1, subscribed: true}]);
  });
});
