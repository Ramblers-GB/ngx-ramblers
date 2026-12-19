import expect from "expect";
import { afterEach, beforeEach, describe, it } from "mocha";
import sinon from "sinon";
import { ForwardEmailTarget } from "../../../projects/ngx-ramblers/src/app/models/committee.model";
import * as transactional from "../brevo/transactional-mail/send-transactional-mail";
import * as messages from "../brevo/common/messages";
import * as ingress from "../cloudflare/cloudflare-ingress-connection";
import * as cloudflareConfig from "../cloudflare/cloudflare-config";
import * as systemConfiguration from "../config/system-config";
import * as aliases from "../inbox/inbox-aliases";
import * as imports from "../inbox/inbox-message-import";
import * as config from "../mongo/controllers/config";
import { sendContactUsTransactionalMail } from "./resolve-and-send";

describe("where a Contact Us message goes on a site with an inbox", () => {
  const sandbox = sinon.createSandbox();
  const roleEmail = "support@group.example.org.uk";
  const stubs = {send: null as sinon.SinonStub, store: null as sinon.SinonStub};

  beforeEach(() => {
    sandbox.stub(aliases, "connectedInboxEmails").resolves([]);
    sandbox.stub(aliases, "cloudflareIngressProviderActive").resolves(true);
    sandbox.stub(ingress, "ensureCloudflareIngressConnection").resolves({id: "connection-1"} as any);
    sandbox.stub(cloudflareConfig, "siteMailDomain").resolves("group.example.org.uk");
    sandbox.stub(systemConfiguration, "systemConfig").resolves({} as any);
    sandbox.stub(messages, "performTemplateSubstitution").callsFake((async (_request: any, draft: any) => {
      draft.htmlContent = `<a href="{{ mirror }}">View this email in your browser</a><p>Hello</p>`;
    }) as any);
    stubs.store = sandbox.stub(imports, "storeInboundMessage").resolves({} as any);
    stubs.send = sandbox.stub(transactional, "sendTransactionalMail").resolves();
  });

  afterEach(() => sandbox.restore());

  async function submit(forwardEmailTarget: ForwardEmailTarget, role: any = {memberId: "member-1"}): Promise<void> {
    sandbox.stub(config, "queryKey").resolves({value: {roles: [{type: "support", email: roleEmail, contactUsTarget: ForwardEmailTarget.ROLE_EMAIL, forwardEmailTarget, ...role}]}} as any);
    const body = {to: [{name: "Support", email: roleEmail}], contactUsRecipientRole: "support", subject: "Question", replyTo: {name: "Alex Reed", email: "alex@example.com"}};
    const next = sandbox.spy();
    await sendContactUsTransactionalMail({body} as any, {json: sandbox.spy(), status: sandbox.stub().returnsThis()} as any, next);
    expect(next.called).toBe(false);
  }

  it("is sent as an email when the role's email goes to a person", async () => {
    await submit(ForwardEmailTarget.MEMBER_EMAIL);
    expect(stubs.store.called).toBe(false);
    expect(stubs.send.calledOnce).toBe(true);
    expect(stubs.send.firstCall.args[0].body.to.map((address: any) => address.email)).toEqual([roleEmail]);
  });

  it("is saved to the inbox, without a browser link, when the role's email goes there", async () => {
    await submit(ForwardEmailTarget.CATCHALL);
    expect(stubs.send.called).toBe(false);
    expect(stubs.store.firstCall.args[1].bodyHtml).toBe("<p>Hello</p>");
  });

  it("is saved to the inbox when the role forwards to a mailbox connected to it", async () => {
    (aliases.connectedInboxEmails as sinon.SinonStub).resolves(["mailbox@example.com"]);
    await submit(ForwardEmailTarget.CUSTOM, {contactUsTarget: undefined, forwardEmailCustom: "Mailbox@example.com"});
    expect(stubs.send.called).toBe(false);
    expect(stubs.store.calledOnce).toBe(true);
  });

  it("is saved to the inbox when the role's email is not forwarded to anyone", async () => {
    await submit(ForwardEmailTarget.NONE);
    expect(stubs.send.called).toBe(false);
    expect(stubs.store.calledOnce).toBe(true);
  });
});
