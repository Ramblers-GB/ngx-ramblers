import expect from "expect";
import sinon from "sinon";
import { afterEach, describe, it } from "mocha";
import * as config from "../mongo/controllers/config";
import { InboxMessage } from "../../../projects/ngx-ramblers/src/app/models/inbox.model";
import { withCurrentMailDomain } from "./inbox-current-domain";

describe("inbox current domain", () => {
  const sandbox = sinon.createSandbox();
  const address = (email: string) => ({name: "Someone", email});
  const message = {
    from: address("chair@group.ngx-ramblers.org.uk"),
    to: [address("Secretary@group.ngx-ramblers.org.uk"), address("chair@other.ngx-ramblers.org.uk"), address("alex.reed@example.com")],
    cc: [],
    deliveryRecipients: [address("paths@group.ngx-ramblers.org.uk")]
  } as InboxMessage;
  const committee = (...emails: string[]) => sandbox.stub(config, "queryKey").resolves({value: {roles: emails.map(email => ({email}))}} as any);

  afterEach(() => sandbox.restore());

  it("moves only this site's old addresses onto its own domain", async () => {
    committee("chair@group.example.org.uk", "secretary@group.example.org.uk");
    const moved = await withCurrentMailDomain(message, "ngx-ramblers-group");
    expect(moved.from.email).toEqual("chair@group.example.org.uk");
    expect(moved.to.map(item => item.email.toLowerCase())).toEqual(["secretary@group.example.org.uk", "chair@other.ngx-ramblers.org.uk", "alex.reed@example.com"]);
    expect(moved.deliveryRecipients[0].email).toEqual("paths@group.example.org.uk");
  });

  it("changes nothing while any role still uses the old domain", async () => {
    committee("chair@group.ngx-ramblers.org.uk", "secretary@group.example.org.uk");
    expect(await withCurrentMailDomain(message, "ngx-ramblers-group")).toEqual(message);
  });

  it("does not look anything up for mail that never used the old domain", async () => {
    const lookup = committee("chair@group.example.org.uk");
    await withCurrentMailDomain({...message, from: address("alex.reed@example.com"), to: [], deliveryRecipients: []} as InboxMessage, "ngx-ramblers-group");
    expect(lookup.called).toBe(false);
  });
});
