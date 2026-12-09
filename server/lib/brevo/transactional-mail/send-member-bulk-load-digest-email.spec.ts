import { expect } from "chai";
import { digestEmailRequestFor, summaryRecipients } from "./send-member-bulk-load-digest-email";

describe("member bulk load summary recipients", () => {
  it("sends to the role recipients and the membership alert emails, once each", () => {
    const recipients = summaryRecipients(
      [{name: "Membership Secretary", email: "membership@example.org.uk"}],
      [{name: "Pat Lee", email: "pat@example.org.uk"}, {name: "Membership", email: "MEMBERSHIP@example.org.uk"}, {name: "", email: " "}]
    );
    expect(recipients.map(recipient => recipient.email)).to.deep.equal(["membership@example.org.uk", "pat@example.org.uk"]);
  });

  it("uses the membership alert emails when the email configuration names no roles", () => {
    expect(summaryRecipients([], [{name: "Pat Lee", email: "pat@example.org.uk"}])).to.deep.equal([{name: "Pat Lee", email: "pat@example.org.uk"}]);
  });
});

describe("member bulk load summary sent to each person", () => {
  it("addresses each copy, and its footer, to that person alone", () => {
    const request: any = {subject: "Summary", to: [], params: {memberMergeFields: {FULL_NAME: "Committee", EMAIL: "first@example.org"}}};
    const copy = digestEmailRequestFor(request, {name: "Nick", email: "nick@example.org"});
    expect(copy.to).to.deep.equal([{name: "Nick", email: "nick@example.org"}]);
    expect(copy.params.memberMergeFields.EMAIL).to.equal("nick@example.org");
    expect(copy.params.memberMergeFields.FULL_NAME).to.equal("Committee");
    expect(request.params.memberMergeFields.EMAIL).to.equal("first@example.org");
  });
});
