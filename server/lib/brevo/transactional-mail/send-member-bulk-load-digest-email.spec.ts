import { expect } from "chai";
import { summaryRecipients } from "./send-member-bulk-load-digest-email";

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
