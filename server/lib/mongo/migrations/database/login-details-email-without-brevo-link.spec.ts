import expect from "expect";
import { describe, it } from "mocha";
import sinon from "sinon";
import { bodyWithoutBrevoLink, up } from "./20261217110000-login-details-email-without-brevo-link";

const OLD = "Hello\n\nThis is the first email sent to you via our website, using [Brevo](https://www.brevo.com), the email automation system behind every [NGX-Ramblers](https://www.ngx-ramblers.org.uk) website.\n\nThanks";

describe("login details email without the Brevo link", () => {
  it("replaces the old sentence and keeps the rest of the stored email", () => {
    expect(bodyWithoutBrevoLink(OLD)).toEqual("Hello\n\nThis is the first email sent to you from our website.\n\nThanks");
  });

  it("leaves a body a group has reworded alone", () => {
    expect(bodyWithoutBrevoLink("Welcome to our website")).toEqual("Welcome to our website");
  });

  it("saves only the bodies that changed", async () => {
    const bulkWrite = sinon.stub().resolves({});
    const db = {collection: () => ({find: () => ({toArray: async () => [{_id: "a", body: OLD}]}), bulkWrite})};
    await up(db as any, null);
    expect(bulkWrite.firstCall.args[0]).toEqual([{updateOne: {filter: {_id: "a"}, update: {$set: {body: "Hello\n\nThis is the first email sent to you from our website.\n\nThanks"}}}}]);
  });
});
