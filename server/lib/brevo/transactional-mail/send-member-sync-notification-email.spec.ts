import expect from "expect";
import sinon from "sinon";
import { afterEach, describe, it } from "mocha";
import { previewMemberSyncNotificationEmail, sendMemberSyncNotificationEmail } from "./send-member-sync-notification-email";
import * as brevoConfig from "../brevo-config";
import * as rateLimiting from "../common/rate-limiting";
import * as config from "../../mongo/controllers/config";
import * as permission from "../send-permission";
import * as inboxAliases from "../../inbox/inbox-aliases";
import { banner } from "../../mongo/models/banner";
import { member } from "../../mongo/models/member";
import { notificationConfig } from "../../mongo/models/notification-config";
import { ConfigKey } from "../../../../projects/ngx-ramblers/src/app/models/config.model";
import { CommitteeMember } from "../../../../projects/ngx-ramblers/src/app/models/committee.model";
import { Member } from "../../../../projects/ngx-ramblers/src/app/models/member.model";
import {
  MemberSyncNotification,
  MemberSyncNotificationResolution,
  MemberSyncNotificationStatus
} from "../../../../projects/ngx-ramblers/src/app/models/member-sync-notification.model";

const roles = [
  {type: "membership", fullName: "Sam Taylor", email: "membership@group.example.org.uk"}
] as CommitteeMember[];

const jamie = {id: "member-1", email: "jamie@example.com", firstName: "Jamie", lastName: "Reed"} as Member;

const postcodeChange: MemberSyncNotification = {
  id: "notification-1",
  memberId: "member-1",
  fieldName: "postcode",
  localValue: "CT1 1AA",
  headOfficeValue: "CT2 2BB",
  resolution: MemberSyncNotificationResolution.APPLIED_FROM_HEAD_OFFICE,
  status: MemberSyncNotificationStatus.PENDING,
  firstSeenAt: 1,
  lastSeenInSyncRunAt: 1
} as MemberSyncNotification;

describe("member sync notification email", () => {
  const sandbox = sinon.createSandbox();
  afterEach(() => sandbox.restore());

  function stubSetup(configId: string | null = "config-1") {
    sandbox.stub(brevoConfig, "configuredBrevo").resolves({memberSyncNotificationConfigId: configId} as any);
    sandbox.stub(config, "queryKey").callsFake(async key => ({value: key === ConfigKey.SYSTEM ? {group: {href: "https://group.example.org.uk", longName: "Example Group"}} : {roles}}) as any);
    sandbox.stub(banner, "find").returns({lean: async () => []} as any);
    sandbox.stub(notificationConfig, "findById").returns({lean: async () => ({id: "config-1", senderRole: "membership", replyToRole: "membership", signOffRoles: [], subject: {text: "Your membership details"}})} as any);
    sandbox.stub(inboxAliases, "emailGoesToInbox").resolves(false);
  }

  function stubBrevoSend() {
    sandbox.stub(permission, "assertSendAllowed").resolves();
    const send = sandbox.stub().resolves({messageId: "sent-message"});
    sandbox.stub(brevoConfig, "brevoClient").resolves({transactionalEmails: {sendTransacEmail: send}} as any);
    sandbox.stub(rateLimiting, "scheduleBrevo").callsFake(async action => action());
    sandbox.stub(member, "findOne").returns({lean: () => ({exec: async () => null})} as any);
    return send;
  }

  it("previews the email a member would receive without sending it", async () => {
    stubSetup();
    const send = stubBrevoSend();
    const preview = await previewMemberSyncNotificationEmail(jamie, [postcodeChange]);
    expect(preview.problem).toBeNull();
    expect(preview.subject).toEqual("Your membership details");
    expect(preview.toEmail).toEqual("jamie@example.com");
    expect(preview.toName).toEqual("Jamie Reed");
    expect(preview.senderEmail).toEqual("membership@group.example.org.uk");
    expect(preview.htmlContent).toContain("Hi Jamie,");
    expect(preview.htmlContent).toContain("CT1 1AA");
    expect(preview.htmlContent).toContain("CT2 2BB");
    expect(preview.htmlContent).toContain("Applied locally (from Head office)");
    expect(send.called).toBe(false);
  });

  it("sends the same email the preview shows", async () => {
    stubSetup();
    const send = stubBrevoSend();
    const preview = await previewMemberSyncNotificationEmail(jamie, [postcodeChange]);
    const sent = await sendMemberSyncNotificationEmail(jamie, [postcodeChange]);
    expect(sent).toBe(true);
    const request = send.firstCall.args[0];
    expect(request.subject).toEqual(preview.subject);
    expect(request.to).toEqual([{email: "jamie@example.com", name: "Jamie Reed"}]);
    expect(request.htmlContent).toContain("CT2 2BB");
  });

  it("goes to the member's own address even when they hold a committee role, as the preview shows", async () => {
    stubSetup();
    const send = stubBrevoSend();
    const memberId = "0123456789abcdef01234567";
    (config.queryKey as unknown as sinon.SinonStub).callsFake(async (key: ConfigKey) => ({value: key === ConfigKey.SYSTEM ? {group: {href: "https://group.example.org.uk", longName: "Example Group"}} : {roles: [{...roles[0], memberId}]}}));
    sandbox.stub(member, "find").returns({lean: async () => [{_id: memberId, email: jamie.email}]} as any);
    const preview = await previewMemberSyncNotificationEmail(jamie, [postcodeChange]);
    await sendMemberSyncNotificationEmail(jamie, [postcodeChange]);
    expect(send.firstCall.args[0].to[0].email).toEqual(preview.toEmail);
  });

  it("explains why a member without an email address would not be sent anything", async () => {
    stubSetup();
    const preview = await previewMemberSyncNotificationEmail({...jamie, email: null} as Member, [postcodeChange]);
    expect(preview.problem).toEqual("No email address on file");
    expect(preview.htmlContent).toBeNull();
  });

  it("explains that no email is chosen in Mail settings", async () => {
    stubSetup(null);
    const preview = await previewMemberSyncNotificationEmail(jamie, [postcodeChange]);
    expect(preview.problem).toEqual("No member sync notification email is chosen in Mail settings");
  });

  it("does not send when there is nothing to tell the member", async () => {
    stubSetup();
    const send = stubBrevoSend();
    const sent = await sendMemberSyncNotificationEmail(jamie, []);
    expect(sent).toBe(false);
    expect(send.called).toBe(false);
  });
});
