import expect from "expect";
import sinon from "sinon";
import * as audiences from "../../mongo/controllers/email-composer-audience";
import * as config from "../../mongo/controllers/config";
import { member } from "../../mongo/models/member";
import { explicitRecipientBlockError, resolveBatchRecipientAudiences } from "./batch-recipient-audiences";
import { BatchTransactionalSendRequest, BrandingMode, ComposerAudienceScope, RecipientMode } from "../../../../projects/ngx-ramblers/src/app/models/email-composer.model";

describe("batch recipient audience resolution", () => {
  const sandbox = sinon.createSandbox();
  afterEach(() => sandbox.restore());
  const definition = (listId: number) => ({scope: ComposerAudienceScope.MAILING_LIST, recipientMode: RecipientMode.SELECTED_MEMBERS, listId});
  const id = "64b000000000000000000001";
  const blockedId = "64b000000000000000000002";
  const unsubscribedId = "64b000000000000000000003";
  const noConsentId = "64b000000000000000000004";
  const brevoRules = (value: object) => sandbox.stub(config, "queryKey").resolves({key: "brevo", value} as any);

  it("resolves To, Cc and Bcc independently and removes duplicate copied addresses", async () => {
    brevoRules({});
    sandbox.stub(audiences, "memberIdsForAudience").resolves([id]);
    sandbox.stub(member, "find").returns({lean: async () => [{_id: id, firstName: "Alex", lastName: "Reed", email: "alex@example.com"}]} as any);
    const request = {memberIds: [id], audiences: {to: [definition(1)], cc: [definition(2)], bcc: [definition(3)]}, ccRecipients: [{email: "ALEX@example.com"}]} as BatchTransactionalSendRequest;
    const resolved = await resolveBatchRecipientAudiences(request);
    expect(resolved.memberIds).toEqual([id]);
    expect(resolved.ccRecipients).toHaveLength(1);
    expect(resolved.bccRecipients).toEqual([{email: "alex@example.com", name: "Alex Reed", memberId: id, saveForReuse: false}]);
    expect(request.audiences).not.toBeNull();
    expect(resolved.audiences).toBeNull();
  });

  it("leaves blocked, unsubscribed and Do Not Email members out of copied audiences", async () => {
    brevoRules({respectEmailBlocks: true});
    sandbox.stub(audiences, "memberIdsForAudience").resolves([id, blockedId, unsubscribedId, noConsentId]);
    sandbox.stub(member, "find").returns({lean: async () => [
      {_id: id, firstName: "Alex", lastName: "Reed", email: "alex@example.com"},
      {_id: blockedId, firstName: "Blake", lastName: "Stone", email: "blake@example.com", emailBlock: {blocked: true}},
      {_id: unsubscribedId, firstName: "Casey", lastName: "Hill", email: "casey@example.com", mail: {subscriptions: [{id: 2, subscribed: false, unsubscribedAt: 1}]}},
      {_id: noConsentId, firstName: "Drew", lastName: "Lane", email: "drew@example.com", doNotEmail: true}
    ]} as any);
    const request = {memberIds: [], narrowListId: 2, audiences: {to: [], cc: [definition(2)], bcc: [definition(2)]}} as BatchTransactionalSendRequest;
    const resolved = await resolveBatchRecipientAudiences(request);
    expect(resolved.ccRecipients.map(recipient => recipient.memberId)).toEqual([id]);
    expect(resolved.bccRecipients.map(recipient => recipient.memberId)).toEqual([id]);
  });

  it("leaves members without marketing consent out of copied audiences unless the site does not respect consent", async () => {
    brevoRules({respectEmailBlocks: false});
    sandbox.stub(audiences, "memberIdsForAudience").resolves([id, noConsentId]);
    sandbox.stub(member, "find").returns({lean: async () => [
      {_id: id, firstName: "Alex", lastName: "Reed", email: "alex@example.com"},
      {_id: noConsentId, firstName: "Drew", lastName: "Lane", email: "drew@example.com", emailMarketingConsent: false}
    ]} as any);
    const resolved = await resolveBatchRecipientAudiences({recipientMode: RecipientMode.SELECTED_MEMBERS, memberIds: [], audiences: {to: [], cc: [definition(2)], bcc: []}} as BatchTransactionalSendRequest);
    expect(resolved.ccRecipients.map(recipient => recipient.memberId)).toEqual([id]);
  });

  it("still leaves members without marketing consent out when an automatic email gives no recipient mode", async () => {
    brevoRules({respectEmailBlocks: false});
    sandbox.stub(audiences, "memberIdsForAudience").resolves([id, noConsentId]);
    sandbox.stub(member, "find").returns({lean: async () => [
      {_id: id, firstName: "Alex", lastName: "Reed", email: "alex@example.com"},
      {_id: noConsentId, firstName: "Drew", lastName: "Lane", email: "drew@example.com", emailMarketingConsent: false}
    ]} as any);
    const resolved = await resolveBatchRecipientAudiences({memberIds: [], audiences: {to: [], cc: [definition(2)], bcc: []}} as BatchTransactionalSendRequest);
    expect(resolved.ccRecipients.map(recipient => recipient.memberId)).toEqual([id]);
  });

  it("copies members without marketing consent to a whole-list send, where the list decides who receives it", async () => {
    brevoRules({respectEmailBlocks: false});
    sandbox.stub(audiences, "memberIdsForAudience").resolves([id, noConsentId]);
    sandbox.stub(member, "find").returns({lean: async () => [
      {_id: id, firstName: "Alex", lastName: "Reed", email: "alex@example.com"},
      {_id: noConsentId, firstName: "Drew", lastName: "Lane", email: "drew@example.com", emailMarketingConsent: false}
    ]} as any);
    const resolved = await resolveBatchRecipientAudiences({recipientMode: RecipientMode.ENTIRE_LIST, memberIds: [], audiences: {to: [], cc: [definition(2)], bcc: []}} as BatchTransactionalSendRequest);
    expect(resolved.ccRecipients.map(recipient => recipient.memberId)).toEqual([id, noConsentId]);
  });

  it("copies members without marketing consent when the site does not respect consent", async () => {
    brevoRules({respectEmailBlocks: false, respectHeadOfficeConsent: false});
    sandbox.stub(audiences, "memberIdsForAudience").resolves([id, noConsentId]);
    sandbox.stub(member, "find").returns({lean: async () => [
      {_id: id, firstName: "Alex", lastName: "Reed", email: "alex@example.com"},
      {_id: noConsentId, firstName: "Drew", lastName: "Lane", email: "drew@example.com", emailMarketingConsent: false}
    ]} as any);
    const request = {memberIds: [], audiences: {to: [], cc: [definition(2)], bcc: []}} as BatchTransactionalSendRequest;
    const resolved = await resolveBatchRecipientAudiences(request);
    expect(resolved.ccRecipients.map(recipient => recipient.memberId)).toEqual([id, noConsentId]);
  });

  it("stops before delivery if a copied recipient cannot be resolved", async () => {
    brevoRules({});
    sandbox.stub(audiences, "memberIdsForAudience").resolves([id]);
    sandbox.stub(member, "find").returns({lean: async () => []} as any);
    const request = {memberIds: [], audiences: {to: [], cc: [definition(2)], bcc: []}} as BatchTransactionalSendRequest;
    await expect(resolveBatchRecipientAudiences(request)).rejects.toThrow("Cc or Bcc recipients could not be resolved");
  });

  it("preserves existing requests without audience definitions", async () => {
    const lookup = sandbox.stub(audiences, "memberIdsForAudience");
    const request = {memberIds: [id]} as BatchTransactionalSendRequest;
    expect(await resolveBatchRecipientAudiences(request)).toBe(request);
    expect(lookup.called).toBe(false);
  });

  describe("addresses sent as typed", () => {
    const rules = (brevo: object, roles: object[] = []) => sandbox.stub(config, "queryKey").callsFake(async (key: string) => (key === "committee" ? {key, value: {roles}} : {key, value: brevo}) as any);

    it("refuses a branded send with a pasted Bcc address of a member marked Do Not Email", async () => {
      rules({});
      const find = sandbox.stub(member, "find").returns({lean: async () => [{_id: noConsentId, firstName: "Drew", lastName: "Lane", email: "drew@example.com", doNotEmail: true}]} as any);
      const request = {brandingMode: BrandingMode.BRANDED, externalRecipients: [{email: "alex@example.com", memberId: id}], bccRecipients: [{email: "Drew@Example.com", exactAddress: true}]} as BatchTransactionalSendRequest;
      expect(await explicitRecipientBlockError(request)).toEqual("Drew Lane cannot be emailed. Remove them from the recipients before sending.");
      expect(find.firstCall.args[0]).toEqual({$or: [{email: {$in: ["Drew@Example.com", "drew@example.com"]}}]});
    });

    it("checks Cc and an exact To address the same way", async () => {
      rules({});
      sandbox.stub(member, "find").returns({lean: async () => [{_id: noConsentId, firstName: "Drew", lastName: "Lane", email: "drew@example.com", doNotEmail: true}]} as any);
      expect(await explicitRecipientBlockError({brandingMode: BrandingMode.BRANDED, ccRecipients: [{email: "drew@example.com"}]} as BatchTransactionalSendRequest)).toContain("Drew Lane");
      expect(await explicitRecipientBlockError({brandingMode: BrandingMode.BRANDED, externalRecipients: [{email: "drew@example.com", exactAddress: true}]} as BatchTransactionalSendRequest)).toContain("Drew Lane");
    });

    it("allows copies to members who can be emailed and to committee role inboxes", async () => {
      rules({}, [{type: "secretary", email: "secretary@group.example.org.uk"}]);
      const find = sandbox.stub(member, "find").returns({lean: async () => [{_id: id, firstName: "Alex", lastName: "Reed", email: "alex@example.com"}]} as any);
      const request = {brandingMode: BrandingMode.BRANDED, ccRecipients: [{email: "secretary@group.example.org.uk"}, {email: "chair@group.example.org.uk", committeeRoleType: "chair"}], bccRecipients: [{email: "alex@example.com"}]} as BatchTransactionalSendRequest;
      expect(await explicitRecipientBlockError(request)).toBeNull();
      expect(find.firstCall.args[0]).toEqual({$or: [{email: {$in: ["alex@example.com"]}}]});
    });

    it("lets a committee member's own address through when it was typed, as the composer does", async () => {
      rules({}, [{type: "chair", email: "chair@group.example.org.uk", memberId: noConsentId}]);
      sandbox.stub(member, "find").returns({lean: async () => [{_id: noConsentId, firstName: "Drew", lastName: "Lane", email: "drew@example.com", doNotEmail: true}]} as any);
      expect(await explicitRecipientBlockError({brandingMode: BrandingMode.BRANDED, bccRecipients: [{email: "drew@example.com", exactAddress: true}]} as BatchTransactionalSendRequest)).toBeNull();
      expect(await explicitRecipientBlockError({brandingMode: BrandingMode.BRANDED, ccRecipients: [{email: "drew@example.com", memberId: noConsentId}]} as BatchTransactionalSendRequest)).toContain("Drew Lane");
    });

    it("leaves unbranded correspondence and members without marketing consent alone", async () => {
      rules({});
      const find = sandbox.stub(member, "find").returns({lean: async () => [{_id: noConsentId, email: "drew@example.com", emailMarketingConsent: false}]} as any);
      expect(await explicitRecipientBlockError({brandingMode: BrandingMode.UNBRANDED, bccRecipients: [{email: "drew@example.com"}]} as BatchTransactionalSendRequest)).toBeNull();
      expect(find.called).toBe(false);
      expect(await explicitRecipientBlockError({brandingMode: BrandingMode.BRANDED, bccRecipients: [{email: "drew@example.com"}]} as BatchTransactionalSendRequest)).toBeNull();
      expect(await explicitRecipientBlockError({brandingMode: BrandingMode.BRANDED, recipientMode: RecipientMode.SELECTED_MEMBERS, bccRecipients: [{email: "drew@example.com", fromBulkAudience: true}]} as BatchTransactionalSendRequest)).toContain("drew@example.com");
    });
  });
});
