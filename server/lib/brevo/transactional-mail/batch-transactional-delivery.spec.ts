import * as composerAudiences from "../../mongo/controllers/email-composer-audience";
import { batchSendJobs, observeBatchProgress } from "./batch-send-progress";
import expect from "expect";
import {afterEach, beforeEach, describe, it} from "mocha";
import sinon from "sinon";
import {keys} from "es-toolkit/compat";
import {Request, Response} from "express";
import {cancelBatchTransactional, startBatchTransactionalSend} from "./batch-transactional-send";
import * as transactionalMail from "./send-transactional-mail";
import * as config from "../../mongo/controllers/config";
import * as permissions from "../send-permission";
import * as salesforcePermissions from "../../salesforce/salesforce-permissions";
import * as aliases from "../../inbox/inbox-aliases";
import * as inbox from "../../inbox/inbox-message-import";
import * as sentHistory from "../../mongo/controllers/member-email-send";
import * as externalRecipients from "../../mongo/controllers/external-recipient";
import * as actions from "../../mongo/controllers/member-bulk-delete";
import {banner} from "../../mongo/models/banner";
import {notificationConfig} from "../../mongo/models/notification-config";
import {member} from "../../mongo/models/member";
import {BrandingMode, MemberSelection, MergeFieldParamsGroup, SendSmtpEmailRequest} from "../../../../projects/ngx-ramblers/src/app/models/mail.model";
import {AddresseeType, BatchSendStatus, ComposerAudienceScope, BatchTransactionalSendRequest, EmailCompositionKind, RecipientMode} from "../../../../projects/ngx-ramblers/src/app/models/email-composer.model";
import {ConfigKey} from "../../../../projects/ngx-ramblers/src/app/models/config.model";
import {composerFilterToken, composerListToken} from "../../../../projects/ngx-ramblers/src/app/functions/email-composer";
import {InboxAliasConfig} from "../../../../projects/ngx-ramblers/src/app/models/inbox.model";

describe("composer batch delivery and sent inbox headers", () => {
  const sandbox = sinon.createSandbox();
  const senderId = "aaaaaaaaaaaaaaaaaaaaaaaa";
  const role = {type: "secretary", memberId: senderId, email: "secretary@group.example.org.uk", fullName: "Alex Reed"};
  const to = [{email: "chair@group.example.org.uk"}, {email: "guest@example.com"}];
  const cc = [{email: "sam.taylor@example.com"}];
  const bcc = [{email: "casey.reed@example.com"}];

  beforeEach(() => {
    sandbox.stub(permissions, "assertSendAllowed").resolves();
    sandbox.stub(salesforcePermissions, "protectedEmailSendError").resolves(null);
    sandbox.stub(config, "queryKey").callsFake(async key => ({value: key === ConfigKey.COMMITTEE ? {roles: [role]} : {}}));
    sandbox.stub(config, "queryKeyProjected").resolves({value: {}} as any);
    sandbox.stub(banner, "find").returns({lean: async () => []} as any);
    sandbox.stub(member, "find").returns({lean: async () => []} as any);
    sandbox.stub(member, "findById").returns({select: () => ({lean: async () => ({firstName: "Alex", lastName: "Reed"})})} as any);
    sandbox.stub(notificationConfig, "findById").returns({lean: async () => ({_id: "notification", senderRole: role.type})} as any);
    sandbox.stub(aliases, "derivedAliasForRoleType").resolves({roleEmail: role.email, mailboxConnectionId: null} as InboxAliasConfig);
    sandbox.stub(inbox, "recordOutboundMessage").resolves({} as any);
    sandbox.stub(sentHistory, "recordMemberEmailSends").resolves({} as any);
    sandbox.stub(externalRecipients, "recordSendUsage").resolves({} as any);
  });

  afterEach(() => sandbox.restore());

  async function send(overrides: Partial<BatchTransactionalSendRequest> = {}) {
    const sent: SendSmtpEmailRequest[] = [];
    sandbox.stub(transactionalMail, "sendTransactionalEmailRequest").callsFake(async request => {
      sent.push(request);
      return {response: null, body: {messageId: "message-1"}, renderedHtmlContent: "<p>Hello everyone</p>"};
    });
    const completion = new Promise<void>(resolve => {
      sandbox.stub(actions, "applyPostSendActionsToMembers").callsFake(async () => {
        resolve();
        return {} as any;
      });
    });
    const request: BatchTransactionalSendRequest = {
      brandingMode: BrandingMode.UNBRANDED,
      recipientMode: RecipientMode.SELECTED_MEMBERS,
      compositionKind: EmailCompositionKind.STANDARD,
      notificationConfigId: "notification",
      bannerId: null,
      subject: "Group arrangements",
      addresseeType: AddresseeType.NONE,
      signoffRoles: [],
      htmlBody: "Hello everyone",
      memberIds: [],
      externalRecipients: to,
      ccRecipients: cc,
      bccRecipients: bcc,
      sharedToRecipients: true,
      ...overrides
    };
    const response = {json: sandbox.spy(), status: sandbox.stub().returnsThis()};
    await startBatchTransactionalSend({body: request, user: {memberId: senderId, committee: true}, protocol: "https", get: () => "group.example.org.uk"} as unknown as Request, response as unknown as Response);
    expect(response.status.calledOnceWithExactly(200)).toBe(true);
    await completion;
    return sent;
  }

  it("requires composer access before resolving an audience definition", async () => {
    const resolve = sandbox.stub(composerAudiences, "memberIdsForAudience");
    const response = {json: sandbox.spy(), status: sandbox.stub().returnsThis()};
    await startBatchTransactionalSend({body: {
      memberIds: [], audiences: {to: [{scope: ComposerAudienceScope.EVERYONE}], cc: [], bcc: []}
    }, user: {memberId: senderId}} as unknown as Request, response as unknown as Response);
    expect(response.status.calledWith(403)).toBe(true);
    expect(resolve.called).toBe(false);
  });

  [null, 5].forEach(cancelAfter => {
    it(cancelAfter ? "cancels an 8000-person job without sending the remaining recipients" : "resolves and personalises 8000 recipients on the server, with bounded reads and incremental progress", async () => {
      const clock: any = sandbox.useFakeTimers({toFake: ["setTimeout"]});
      clock.loopLimit = 20000;
      const people = Array.from({length: 8000}, (_, index) => ({
        _id: index.toString(16).padStart(24, "0"),
        firstName: `Alex ${index}`,
        lastName: "Reed",
        email: `alex.${index}@example.com`,
        groupMember: true
      }));
      const byId = new Map(people.map(person => [person._id, person]));
      sandbox.stub(composerAudiences, "memberIdsForAudience").resolves(people.map(person => person._id));
      const reads: number[] = [];
      (member.find as sinon.SinonStub).callsFake(criteria => {
        const ids = criteria._id?.$in ?? [];
        reads.push(ids.length);
        return {lean: async () => ids.map(id => byId.get(id)).filter(Boolean)};
      });
      const jobIdsBefore = new Set(batchSendJobs.keys());
      const delivery = send({
        brandingMode: BrandingMode.BRANDED,
        sharedToRecipients: false,
        memberIds: [],
        audiences: {to: [{scope: ComposerAudienceScope.MAILING_LIST, recipientMode: RecipientMode.SELECTED_MEMBERS, listId: 7}], cc: [], bcc: []},
        externalRecipients: [], ccRecipients: [], bccRecipients: []
      });
      await clock.tickAsync(0);
      const jobId = [...batchSendJobs.keys()].find(id => !jobIdsBefore.has(id));
      const updates: number[] = [];
      const stop = observeBatchProgress(jobId, event => {
        if (!event.snapshot) {
          updates.push(event.progress.entries.length);
          if (cancelAfter && event.progress.sentCount === cancelAfter) {
            void cancelBatchTransactional({params: {jobId}} as any, {status: sandbox.stub().returnsThis(), json: sandbox.spy()} as any);
          }
        }
      });
      await clock.runAllAsync();
      const sent = await delivery;
      stop();
      expect(sent).toHaveLength(cancelAfter ?? 8000);
      expect(sent[0].to[0].email).toBe("alex.0@example.com");
      const lastIndex = (cancelAfter ?? 8000) - 1;
      expect(sent[lastIndex].to[0].email).toBe(`alex.${lastIndex}@example.com`);
      expect(sent[0].params.memberMergeFields).not.toEqual(sent[lastIndex].params.memberMergeFields);
      expect(reads).toHaveLength(16);
      expect(Math.max(...reads)).toBe(500);
      expect(updates.length).toBeGreaterThan(cancelAfter ?? 8000);
      expect(Math.max(...updates)).toBe(1);
      expect(batchSendJobs.get(jobId).status).toBe(cancelAfter ? BatchSendStatus.CANCELLED : BatchSendStatus.COMPLETED);
      expect(batchSendJobs.get(jobId).sentCount).toBe(cancelAfter ?? 8000);
      expect((sentHistory.recordMemberEmailSends as sinon.SinonStub).firstCall.args[0].entries).toHaveLength(cancelAfter ?? 8000);
    }).timeout(30000);
  });

  [BrandingMode.BRANDED, BrandingMode.UNBRANDED].forEach(brandingMode => {
    [composerListToken(7, "Committee", 2), composerFilterToken(MemberSelection.RECENTLY_ADDED, "All members", 2)].forEach(token => {
      [{externalRecipients: [token]}, {ccRecipients: [token]}, {bccRecipients: [token]}].forEach(header => {
        it(`rejects an unexpanded ${token.listId ? "list" : "filter"} in ${keys(header)[0]} for ${brandingMode}`, async () => {
          const sendMail = sandbox.stub(transactionalMail, "sendTransactionalEmailRequest");
          const response = {json: sandbox.spy(), status: sandbox.stub().returnsThis()};
          await startBatchTransactionalSend({body: {
            brandingMode,
            memberIds: [],
            externalRecipients: to,
            ...header
          }} as Request, response as unknown as Response);
          expect(response.status.calledOnceWithExactly(400)).toBe(true);
          expect(response.json.firstCall.args[0].error.message).toContain("must be expanded");
          expect(sendMail.called).toBe(false);
          expect((permissions.assertSendAllowed as sinon.SinonStub).called).toBe(false);
        });
      });
    });
  });

  it("emails a member without Head office marketing consent who was picked by name, but not one who came from an audience", async () => {
    const named = "bbbbbbbbbbbbbbbbbbbbbbb1";
    const fromAudience = "bbbbbbbbbbbbbbbbbbbbbbb2";
    const fromBulkChip = "bbbbbbbbbbbbbbbbbbbbbbb3";
    const people = [named, fromAudience, fromBulkChip].map((_id, index) => ({_id, firstName: `Jo ${index}`, lastName: "Hill", email: `jo.${index}@example.com`, groupMember: true, emailMarketingConsent: false}));
    const byId = new Map(people.map(person => [person._id, person]));
    sandbox.stub(composerAudiences, "memberIdsForAudience").resolves([fromAudience]);
    (member.find as sinon.SinonStub).callsFake(criteria => ({lean: async () => (criteria._id?.$in ?? []).map(id => byId.get(id)).filter(Boolean)}));
    const jobIdsBefore = new Set(batchSendJobs.keys());
    const sent = await send({
      brandingMode: BrandingMode.BRANDED,
      sharedToRecipients: false,
      memberIds: [],
      audiences: {to: [{scope: ComposerAudienceScope.MAILING_LIST, recipientMode: RecipientMode.SELECTED_MEMBERS, listId: 7}], cc: [], bcc: []},
      externalRecipients: [{email: "jo.0@example.com", memberId: named}, {email: "jo.2@example.com", memberId: fromBulkChip, fromBulkAudience: true}],
      ccRecipients: [], bccRecipients: []
    });
    const job = batchSendJobs.get([...batchSendJobs.keys()].find(id => !jobIdsBefore.has(id)));
    expect(sent.map(request => request.to[0].email)).toEqual(["jo.0@example.com"]);
    expect(job.entries.filter(entry => entry.errorMessage === "No Head office marketing consent").map(entry => entry.memberId).sort()).toEqual([fromAudience, fromBulkChip]);
  });

  it("leaves out a member without Head office marketing consent whose address was given by an automatic email, such as a meeting invite", async () => {
    const guest = {_id: "bbbbbbbbbbbbbbbbbbbbbbb4", firstName: "Sam", lastName: "Lee", email: "sam.lee@example.com", groupMember: true, emailMarketingConsent: false};
    (member.find as sinon.SinonStub).callsFake(criteria => ({lean: async () => (criteria.email?.$in ?? []).includes(guest.email) ? [guest] : []}));
    const jobIdsBefore = new Set(batchSendJobs.keys());
    const sent = await send({
      brandingMode: BrandingMode.BRANDED,
      sharedToRecipients: false,
      memberIds: [],
      recipientMode: undefined,
      externalRecipients: [{email: guest.email, name: "Sam Lee"}],
      ccRecipients: [], bccRecipients: []
    });
    const job = batchSendJobs.get([...batchSendJobs.keys()].find(id => !jobIdsBefore.has(id)));
    expect(sent).toEqual([]);
    expect(job.entries.map(entry => entry.errorMessage)).toEqual(["No Head office marketing consent"]);
  });

  it("rejects a non-committee list before starting any delivery", async () => {
    const sendMail = sandbox.stub(transactionalMail, "sendTransactionalEmailRequest");
    const response = {json: sandbox.spy(), status: sandbox.stub().returnsThis()};
    await startBatchTransactionalSend({body: {
      brandingMode: BrandingMode.UNBRANDED,
      recipientListIds: [42],
      memberIds: [],
      externalRecipients: to
    }, user: {memberId: senderId}} as unknown as Request, response as unknown as Response);
    expect(response.status.calledOnceWithExactly(403)).toBe(true);
    expect(sendMail.called).toBe(false);
    expect(response.json.firstCall.args[0].error.message).toContain("all on the committee");
  });

  it("sends one mixed unbranded message and records the shared To and Cc without exposing Bcc", async () => {
    const sent = await send();
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({to: to.map(recipient => ({...recipient, name: recipient.email})), cc: cc.map(recipient => ({...recipient, name: recipient.email})), bcc: bcc.map(recipient => ({...recipient, name: recipient.email})), replyTo: {email: role.email}});
    const record = (inbox.recordOutboundMessage as sinon.SinonStub).firstCall.args[1];
    expect(record.to.map(recipient => recipient.email)).toEqual(to.map(recipient => recipient.email));
    expect(record.cc.map(recipient => recipient.email)).toEqual(cc.map(recipient => recipient.email));
    expect(JSON.stringify(record)).not.toContain(bcc[0].email);
  });

  it("keeps an explicitly chosen role mailbox even when its holder has another role", async () => {
    (member.find as sinon.SinonStub).returns({lean: async () => [{_id: senderId, email: "alex.reed@example.com"}]});
    const chosen = [{email: "treasurer@group.example.org.uk", memberId: senderId, committeeRoleType: "treasurer"}, to[1]];
    const sent = await send({externalRecipients: chosen, useCommitteeRoleAddresses: true});
    expect(sent).toHaveLength(1);
    expect(sent[0].to.map(recipient => recipient.email)).toEqual(chosen.map(recipient => recipient.email));
    expect((member.find as sinon.SinonStub).called).toBe(false);
  });

  [
    {label: "keeps an address given without picking a member", recipient: {email: "alex.reed@example.com"}, expected: "alex.reed@example.com"},
    {label: "uses the role address for a picked member", recipient: {email: "alex.reed@example.com", memberId: senderId}, expected: role.email}
  ].forEach(({label, recipient, expected}) => {
    it(`${label} on a branded send to role addresses`, async () => {
      (member.find as sinon.SinonStub).returns({lean: async () => [{_id: senderId, firstName: "Alex", lastName: "Reed", email: "alex.reed@example.com"}]});
      const sent = await send({brandingMode: BrandingMode.BRANDED, sharedToRecipients: false, externalRecipients: [recipient], ccRecipients: [], bccRecipients: [], useCommitteeRoleAddresses: true});
      expect(sent.flatMap(request => request.to.map(address => address.email))).toEqual([expected]);
    });
  });

  it("sends one shared unbranded email to hand-picked people when a mailing list was only used earlier to choose from", async () => {
    const sent = await send({narrowListId: 3});
    expect(sent).toHaveLength(1);
    expect(sent[0].to.map(recipient => recipient.email)).toEqual(to.map(recipient => recipient.email));
  });

  it("sends one shared unbranded email with a retained newsletter type", async () => {
    const sent = await send({compositionKind: EmailCompositionKind.NEWSLETTER});
    expect(sent).toHaveLength(1);
    expect(sent[0].to.map(recipient => recipient.email)).toEqual(to.map(recipient => recipient.email));
  });

  it("sends one shared email when a mailing list and all other recipients are on the committee", async () => {
    const committeeTo = [{email: role.email}, to[0]];
    (member.find as sinon.SinonStub).returns({lean: async () => [...committeeTo, ...cc, ...bcc].map(address => ({...address, committee: true}))});
    const sent = await send({recipientMode: RecipientMode.ENTIRE_LIST, recipientListIds: [7], externalRecipients: committeeTo});
    expect(sent).toHaveLength(1);
    expect(sent[0].to.map(recipient => recipient.email)).toEqual(committeeTo.map(recipient => recipient.email));
    expect(sent[0].cc.map(recipient => recipient.email)).toEqual(cc.map(recipient => recipient.email));
    expect(sent[0].bcc.map(recipient => recipient.email)).toEqual(bcc.map(recipient => recipient.email));
  });

  [
    {label: "an expanded list", overrides: {narrowListId: 3, externalRecipients: [{...to[0], fromBulkAudience: true}, to[1]]}},
    {label: "a member filter", overrides: {preFilterKey: MemberSelection.RECENTLY_ADDED}}
  ].forEach(({label, overrides}) => {
    it(`sends private copies to To, Cc and Bcc when shared headers are requested for ${label}`, async () => {
      (member.find as sinon.SinonStub).returns({lean: async () => [{committee: true, email: to[0].email}]});
      const sent = await send({
        ...overrides,
        ccRecipients: [{email: to[0].email.toUpperCase()}, ...cc],
        bccRecipients: [{email: cc[0].email.toUpperCase()}, ...bcc]
      });
      expect(sent.map(request => request.to.map(recipient => recipient.email))).toEqual([...to, ...cc, ...bcc].map(recipient => [recipient.email]));
      expect(sent.every(request => !request.cc && !request.bcc)).toBe(true);
      expect(JSON.stringify((inbox.recordOutboundMessage as sinon.SinonStub).args)).not.toContain(bcc[0].email);
    });
  });

  [
    {label: "branded", overrides: {brandingMode: BrandingMode.BRANDED}},
    {label: "first-name personalised", overrides: {addresseeType: AddresseeType.FIRST_NAME}},
    {label: "member merge fields", overrides: {htmlBody: `{{params.${MergeFieldParamsGroup.MEMBER}.FNAME}}`}},
    {label: "branded mailing lists", overrides: {brandingMode: BrandingMode.BRANDED, recipientMode: RecipientMode.ENTIRE_LIST}}
  ].forEach(({label, overrides}) => {
    it(`sends ${label} to each recipient separately even if shared headers were requested`, async () => {
      const sent = await send(overrides);
      const recipients = overrides.brandingMode === BrandingMode.BRANDED ? to : [...to, ...cc, ...bcc];
      expect(sent.map(request => request.to.map(recipient => recipient.email))).toEqual(recipients.map(recipient => [recipient.email]));
    });
  });
});
