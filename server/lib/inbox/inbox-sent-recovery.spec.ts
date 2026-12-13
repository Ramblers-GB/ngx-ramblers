import expect from "expect";
import sinon from "sinon";
import { afterEach, beforeEach, describe, it } from "mocha";
import * as aliases from "./inbox-aliases";
import * as messageImport from "./inbox-message-import";
import { recoverRecentSentCompositions } from "./inbox-poller";
import { inboxMailboxConnection } from "../mongo/models/inbox-mailbox-connection";
import { inboxMessage } from "../mongo/models/inbox-message";
import { emailComposition } from "../mongo/models/email-composition";
import { member } from "../mongo/models/member";
import { dateTimeNow } from "../shared/dates";
import { InboxReaderProvider } from "../../../projects/ngx-ramblers/src/app/models/inbox.model";
import { renderEmailComposerMarkdown } from "../../../projects/ngx-ramblers/src/app/functions/email-composer-markdown";

describe("recovering sent emails missing from the inbox", () => {
  const sandbox = sinon.createSandbox();
  const sentAt = dateTimeNow().toMillis() - 60000;
  const counter = {next: 0};

  function composition() {
    counter.next = counter.next + 1;
    return {
      _id: `composition-${counter.next}`,
      ownerMemberId: "member-1",
      sentAt,
      updatedAt: sentAt,
      state: {subject: "Walks programme", unbrandedSenderRoleType: "chair", introMarkdown: "Hello all", externalRecipients: [{name: "Alex Reed", email: "alex.reed@example.com"}]}
    };
  }

  function compositionsFound(item: any) {
    const full = sandbox.stub().resolves([item]);
    sandbox.stub(emailComposition, "find").callsFake(((query: any) => query._id ? {lean: full} : {select: () => ({sort: () => ({lean: async () => [item]})})}) as any);
    return full;
  }

  function messagesFound(messages: any[]) {
    const bodies = sandbox.stub();
    sandbox.stub(inboxMessage, "find").returns({select: (fields: string) => ({lean: async () => {
      if (fields.includes("bodyHtml")) {
        bodies();
      }
      return messages;
    }})} as any);
    return bodies;
  }

  beforeEach(() => {
    sandbox.stub(inboxMailboxConnection, "find").returns({lean: async () => [{_id: "connection-1", enabled: true}]} as any);
    sandbox.stub(aliases, "aliasesForMailbox").resolves([{roleType: "chair", roleEmail: "chair@group.example.org.uk", memberId: "member-1"}] as any);
    sandbox.stub(aliases, "internalEmailsForConnection").resolves(new Set<string>());
    sandbox.stub(member, "find").returns({select: () => ({lean: async () => []})} as any);
  });

  afterEach(() => sandbox.restore());

  it("saves a missing copy, loading that email in full", async () => {
    const full = compositionsFound(composition());
    messagesFound([]);
    const record = sandbox.stub(messageImport, "recordOutboundMessage").resolves({threadId: "thread-1"} as any);
    expect(await recoverRecentSentCompositions()).toBe(1);
    expect(full.calledOnce).toBe(true);
    expect(record.firstCall.args[1]).toMatchObject({subject: "Walks programme", bodyText: "Hello all", to: [{email: "alex.reed@example.com"}]});
  });

  it("corrects a stored copy once, then downloads no email bodies on the next check", async () => {
    const item = composition();
    const full = compositionsFound(item);
    const bodies = messagesFound([{_id: "message-1", externalSource: InboxReaderProvider.EMAIL_COMPOSER, externalId: item._id, subject: "Walks programme", sentAt, bodyHtml: "<p>Older layout</p>"}]);
    const write = sandbox.stub(inboxMessage, "bulkWrite").resolves({} as any);
    await recoverRecentSentCompositions();
    await recoverRecentSentCompositions();
    expect(write.calledOnce).toBe(true);
    expect((write.firstCall.args[0] as any)[0].updateOne.update.$set.bodyHtml).toEqual(renderEmailComposerMarkdown("Hello all"));
    expect(full.calledOnce).toBe(true);
    expect(bodies.calledOnce).toBe(true);
  });

  it("checks a stored copy again when its email has changed", async () => {
    const item = composition();
    const full = compositionsFound(item);
    messagesFound([{_id: "message-1", externalSource: InboxReaderProvider.EMAIL_COMPOSER, externalId: item._id, subject: "Walks programme", sentAt, bodyHtml: renderEmailComposerMarkdown("Hello all")}]);
    await recoverRecentSentCompositions();
    item.updatedAt = sentAt + 1000;
    await recoverRecentSentCompositions();
    expect(full.calledTwice).toBe(true);
  });
});
