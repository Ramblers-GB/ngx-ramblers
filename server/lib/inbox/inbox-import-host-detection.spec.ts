import expect from "expect";
import { describe, it, afterEach } from "mocha";
import sinon from "sinon";
import { Resolver } from "dns/promises";
import {
  detectInboxImportHost,
  mailDomain,
  providerForDomain,
  providerForMailServers,
  serverFromMailDirectory
} from "./inbox-import-host-detection";
import { InboxImportDetectionSource, InboxImportSignIn } from "../../../projects/ngx-ramblers/src/app/models/inbox-import.model";

const MAIL_DIRECTORY_XML = `<?xml version="1.0"?>
<clientConfig version="1.1">
  <emailProvider id="example.org.uk">
    <incomingServer type="imap">
      <hostname>imap.%EMAILDOMAIN%</hostname>
      <port>143</port>
      <socketType>STARTTLS</socketType>
    </incomingServer>
    <incomingServer type="imap">
      <hostname>secure.%EMAILDOMAIN%</hostname>
      <port>993</port>
      <socketType>SSL</socketType>
    </incomingServer>
    <incomingServer type="pop3">
      <hostname>pop.example.org.uk</hostname>
      <port>995</port>
      <socketType>SSL</socketType>
    </incomingServer>
  </emailProvider>
</clientConfig>`;

describe("inbox import host detection", () => {
  const sandbox = sinon.createSandbox();

  afterEach(() => sandbox.restore());

  it("reads the domain from an email address or a bare domain and ignores anything that is not one", () => {
    expect(mailDomain(" Secretary@Example.ORG.uk ")).toEqual("example.org.uk");
    expect(mailDomain("secretary")).toBeNull();
    expect(mailDomain("secretary@localhost")).toBeNull();
    expect(mailDomain("Example.ORG.uk")).toEqual("example.org.uk");
  });

  it("recognises well-known personal email domains", () => {
    expect(providerForDomain("btinternet.com").host).toEqual("mail.btinternet.com");
    expect(providerForDomain("hotmail.co.uk").signIn).toEqual(InboxImportSignIn.PASSWORD_REFUSED);
    expect(providerForDomain("example.org.uk")).toBeNull();
  });

  it("works out the provider from where a domain's mail is delivered", () => {
    expect(providerForMailServers(["mx.stackmail.com."]).host).toEqual("mail.stackmail.com");
    expect(providerForMailServers(["ASPMX.L.GOOGLE.COM."]).label).toEqual("Gmail");
    expect(providerForMailServers(["example-org-uk.mail.protection.outlook.com"]).label).toEqual("Microsoft 365 / Outlook.com");
    expect(providerForMailServers(["mail.notgoogle.com"])).toBeNull();
  });

  it("takes the secure IMAP server from the public mail settings directory", () => {
    expect(serverFromMailDirectory(MAIL_DIRECTORY_XML, "example.org.uk")).toEqual({host: "secure.example.org.uk", port: 993});
    expect(serverFromMailDirectory("<clientConfig/>", "example.org.uk")).toBeNull();
  });

  it("answers a well-known address without any network lookup", async () => {
    const mx = sandbox.stub(Resolver.prototype, "resolveMx");
    const detection = await detectInboxImportHost("someone@gmail.com");
    expect(detection).toEqual({domain: "gmail.com", host: "imap.gmail.com", port: 993, provider: "Gmail", signIn: InboxImportSignIn.APP_PASSWORD, source: InboxImportDetectionSource.KNOWN_ADDRESS});
    expect(mx.called).toBe(false);
  });

  it("finds a group domain hosted on Stackmail from its mail records", async () => {
    sandbox.stub(Resolver.prototype, "resolveMx").resolves([{exchange: "mx.stackmail.com", priority: 10}]);
    const detection = await detectInboxImportHost("secretary@example.org.uk");
    expect(detection.host).toEqual("mail.stackmail.com");
    expect(detection.source).toEqual(InboxImportDetectionSource.MAIL_SERVERS);
  });

  it("uses the domain's own IMAP service record when the mail servers are not recognised", async () => {
    sandbox.stub(Resolver.prototype, "resolveMx").resolves([{exchange: "mx.unknown-host.net", priority: 10}]);
    sandbox.stub(Resolver.prototype, "resolveSrv").resolves([{name: "imap.example.org.uk.", port: 993, priority: 0, weight: 0}]);
    const detection = await detectInboxImportHost("secretary@example.org.uk");
    expect(detection).toEqual({domain: "example.org.uk", host: "imap.example.org.uk", port: 993, provider: null, signIn: InboxImportSignIn.PASSWORD, source: InboxImportDetectionSource.SERVICE_RECORD});
  });

  it("falls back to the public mail settings directory, then to asking for the server", async () => {
    sandbox.stub(Resolver.prototype, "resolveMx").resolves([]);
    sandbox.stub(Resolver.prototype, "resolveSrv").rejects(new Error("ENOTFOUND"));
    const fetchStub = sandbox.stub(global, "fetch");
    fetchStub.onFirstCall().resolves(new Response(MAIL_DIRECTORY_XML, {status: 200}));
    fetchStub.onSecondCall().resolves(new Response("", {status: 404}));
    const found = await detectInboxImportHost("secretary@example.org.uk");
    const notFound = await detectInboxImportHost("secretary@example.org.uk");
    expect(found.host).toEqual("secure.example.org.uk");
    expect(found.source).toEqual(InboxImportDetectionSource.MAIL_DIRECTORY);
    expect(notFound.host).toBeNull();
    expect(notFound.source).toBeNull();
  });
});
