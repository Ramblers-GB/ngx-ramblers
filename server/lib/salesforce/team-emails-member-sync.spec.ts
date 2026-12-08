import expect from "expect";
import sinon from "sinon";
import * as salesforceSync from "./salesforce-sync";
import * as bulkApply from "../mongo/controllers/member-bulk-apply";
import * as audience from "../mongo/controllers/email-composer-audience";
import * as batchSend from "../brevo/transactional-mail/batch-transactional-send";
import * as dates from "../shared/dates";
import * as bulkLoadAudit from "../mongo/controllers/member-bulk-load-audit";
import * as digestEmail from "../brevo/transactional-mail/send-member-bulk-load-digest-email";
import * as sendPermission from "../brevo/send-permission";
import * as bulkDelete from "../mongo/controllers/member-bulk-delete";
import { MemberBulkLoadDigest } from "../../../projects/ngx-ramblers/src/app/models/member.model";
import { member } from "../mongo/models/member";
import { memberBulkLoadAudit } from "../mongo/models/member-bulk-load-audit";
import { memberUpdateAudit } from "../mongo/models/member-update-audit";
import { teamEmailsSyncRun } from "../mongo/models/team-emails-sync-run";
import { notificationConfig } from "../mongo/models/notification-config";
import { runTeamEmailsMemberSync } from "./team-emails-member-sync";
import { DEFAULT_TEAM_EMAILS_MEMBER_SYNC_SETTINGS, DEFAULT_WITHOUT_EMAIL_ACTIONS, TeamEmailsSafeguard, TeamEmailsSyncRunOutcome } from "../../../projects/ngx-ramblers/src/app/models/team-emails-member-sync.model";
import { MemberSelection, WorkflowAction } from "../../../projects/ngx-ramblers/src/app/models/mail.model";
import { BatchSendEntryStatus, BatchSendStatus } from "../../../projects/ngx-ramblers/src/app/models/email-composer.model";

const NOW = 1_800_000_000_000;
const BASELINE = NOW - 86_400_000;
const EXISTING_MEMBER_ID = "64b000000000000000000001";
const NEW_MEMBER_ID = "64b000000000000000000002";
const WELCOME_ID = "64b000000000000000000003";
const EXPIRY_ID = "64b000000000000000000004";

function digestWith(overrides: Partial<MemberBulkLoadDigest>): MemberBulkLoadDigest {
  return {
    sessionId: "upload-1", uploadedOn: NOW, uploadedByName: "System", dataFileName: "",
    created: [], updated: [], errors: [], skippedCount: 0, totalAudits: 0, problems: [], emailsSent: [], removed: [],
    ...overrides
  };
}

function query(value: unknown): any {
  const chain: any = {exec: async () => value};
  chain.sort = () => chain;
  chain.lean = () => chain;
  return chain;
}

describe("automatic Team Emails member sync", () => {
  const sandbox = sinon.createSandbox();
  afterEach(() => sandbox.restore());

  function setup(previous: unknown = null, failedMemberIds: string[] = [], total = 1000) {
    sandbox.stub(dates, "dateTimeNowAsValue").returns(NOW);
    sandbox.stub(salesforceSync, "runSalesforceSync").resolves({audit: {members: [{membershipNumber: "123456"}], auditLog: []}, teamCounts: {AB01: 1}} as any);
    sandbox.stub(teamEmailsSyncRun, "findOne").returns(query(previous));
    const record = sandbox.stub(teamEmailsSyncRun, "create").resolves({} as any);
    sandbox.stub(memberBulkLoadAudit, "aggregate").returns(query([]));
    sandbox.stub(memberBulkLoadAudit, "create").resolves({id: "upload-1"} as any);
    sandbox.stub(memberBulkLoadAudit, "updateOne").returns(query({}));
    sandbox.stub(bulkApply, "applyMemberBulkLoad").resolves({total, created: 1, updated: 0, skipped: 0, failed: failedMemberIds.length, failedMemberIds} as any);
    const configs = sandbox.stub(notificationConfig, "find").returns(query([
      {_id: WELCOME_ID, subject: {text: "Welcome"}, defaultMemberSelection: MemberSelection.RECENTLY_ADDED},
      {_id: EXPIRY_ID, subject: {text: "Membership expiry"}, defaultMemberSelection: MemberSelection.EXPIRED_MEMBERS, postSendActions: [WorkflowAction.DISABLE_GROUP_MEMBER]}
    ]));
    const createdByLoads = sandbox.stub(memberUpdateAudit, "distinct").returns(query([EXISTING_MEMBER_ID, NEW_MEMBER_ID]) as any);
    const findMembers = sandbox.stub(member, "find").callsFake(((filter: any) => query(filter.createdDate ? [{_id: NEW_MEMBER_ID}] : [])) as any);
    const select = sandbox.stub(audience, "filterSelectionFor").resolves({memberIds: [EXISTING_MEMBER_ID, NEW_MEMBER_ID]} as any);
    const send = sandbox.stub(batchSend, "sendNotificationToMembersUnattended").callsFake(async (config, ids) => ({
      status: BatchSendStatus.COMPLETED, sentCount: ids.length, skippedCount: 0, failedCount: 0,
      entries: ids.map(memberId => ({memberId, status: BatchSendEntryStatus.Sent}))
    } as any));
    const digest = sandbox.stub(bulkLoadAudit, "memberBulkLoadSessionDigest").resolves(digestWith({}));
    sandbox.stub(bulkLoadAudit, "recordMemberBulkLoadSummarySent").resolves();
    sandbox.stub(sendPermission, "assertSendAllowed").resolves();
    const summaryMapped = sandbox.stub(digestEmail, "memberBulkLoadDigestEmailMapped").resolves(true);
    const summary = sandbox.stub(digestEmail, "sendMemberBulkLoadDigestEmailToUsualRecipients")
      .resolves({sent: true, recipients: [{name: "Membership Secretary", email: "membership@example.org"}], problem: null});
    return {record, configs, findMembers, select, send, digest, summary, summaryMapped, createdByLoads};
  }

  it("stops before selecting, sending or removing anyone when too many members failed to save, and emails the summary", async () => {
    const stubs = setup(null, [EXISTING_MEMBER_ID], 10);
    stubs.digest.resolves(digestWith({problems: ["Stopped by a safeguard"]}));
    const result = await runTeamEmailsMemberSync({...DEFAULT_TEAM_EMAILS_MEMBER_SYNC_SETTINGS, expiryNotificationConfigId: EXPIRY_ID});
    expect(result.loaded).toBe(false);
    expect(result.errors).toHaveLength(1);
    expect(stubs.configs.called).toBe(false);
    expect(stubs.select.called).toBe(false);
    expect(stubs.send.called).toBe(false);
    expect(stubs.summary.calledOnce).toBe(true);
    expect(stubs.record.firstCall.args[0]).toMatchObject({outcome: TeamEmailsSyncRunOutcome.STOPPED, safeguard: TeamEmailsSafeguard.TOO_MANY_FAILED_SAVES, emailed: 0, removed: 0});
  });

  it("carries on when only a few members failed to save, leaving them out of the emails and reporting them", async () => {
    const stubs = setup({_id: "64b000000000000000000005", outcome: TeamEmailsSyncRunOutcome.LOADED, supporterCount: 1, teamCounts: {AB01: 1}, completedAt: NOW - 1000}, [EXISTING_MEMBER_ID], 1000);
    stubs.digest.resolves(digestWith({problems: ["1 member could not be saved"]}));
    sandbox.stub(member, "countDocuments").callsFake(((filter: any) => query(filter._id ? 0 : 1000)) as any);
    const result = await runTeamEmailsMemberSync({...DEFAULT_TEAM_EMAILS_MEMBER_SYNC_SETTINGS, expiryNotificationConfigId: EXPIRY_ID});
    expect(result.loaded).toBe(true);
    expect(result.errors.some(message => message.includes("1 member could not be saved"))).toBe(true);
    expect(stubs.send.firstCall.args[1]).toEqual([NEW_MEMBER_ID]);
    expect(stubs.summary.calledOnce).toBe(true);
    expect(stubs.record.firstCall.args[0]).toMatchObject({outcome: TeamEmailsSyncRunOutcome.LOADED});
  });

  it("persists a welcome baseline on the first successful automatic load without sending welcomes", async () => {
    const stubs = setup();
    const result = await runTeamEmailsMemberSync({...DEFAULT_TEAM_EMAILS_MEMBER_SYNC_SETTINGS, welcomeNotificationConfigId: WELCOME_ID});
    expect(result.loaded).toBe(true);
    expect(stubs.send.called).toBe(false);
    expect(stubs.record.firstCall.args[0]).toMatchObject({outcome: TeamEmailsSyncRunOutcome.LOADED, welcomeBaselineAt: NOW});
  });

  it("welcomes only members created after the initial baseline and preserves that baseline", async () => {
    const stubs = setup({_id: "64b000000000000000000005", outcome: TeamEmailsSyncRunOutcome.LOADED, supporterCount: 1, teamCounts: {AB01: 1}, completedAt: NOW - 1000, welcomeBaselineAt: BASELINE});
    const result = await runTeamEmailsMemberSync({...DEFAULT_TEAM_EMAILS_MEMBER_SYNC_SETTINGS, welcomeNotificationConfigId: WELCOME_ID});
    expect(result.errors).toEqual([]);
    expect(stubs.findMembers.calledWith({_id: {$in: [EXISTING_MEMBER_ID, NEW_MEMBER_ID]}, createdDate: {$gt: BASELINE}}, {_id: 1})).toBe(true);
    expect(stubs.send.firstCall.args[1]).toEqual([NEW_MEMBER_ID]);
    expect(stubs.record.firstCall.args[0]).toMatchObject({welcomeBaselineAt: BASELINE});
  });

  it("uses the last successful load as a baseline for runs saved before the baseline field existed", async () => {
    const stubs = setup({_id: "64b000000000000000000005", outcome: TeamEmailsSyncRunOutcome.LOADED, supporterCount: 1, teamCounts: {AB01: 1}, completedAt: BASELINE});
    await runTeamEmailsMemberSync({...DEFAULT_TEAM_EMAILS_MEMBER_SYNC_SETTINGS, welcomeNotificationConfigId: WELCOME_ID});
    expect(stubs.findMembers.calledWith({_id: {$in: [EXISTING_MEMBER_ID, NEW_MEMBER_ID]}, createdDate: {$gt: BASELINE}}, {_id: 1})).toBe(true);
    expect(stubs.record.firstCall.args[0]).toMatchObject({welcomeBaselineAt: BASELINE});
  });

  it("keeps the welcome baseline out of expiry selections after a successful load", async () => {
    const stubs = setup({_id: "64b000000000000000000005", outcome: TeamEmailsSyncRunOutcome.LOADED, supporterCount: 1, teamCounts: {AB01: 1}, completedAt: BASELINE, welcomeBaselineAt: BASELINE});
    sandbox.stub(member, "countDocuments").callsFake(((filter: any) => query(filter._id ? 2 : 100)) as any);
    const result = await runTeamEmailsMemberSync({...DEFAULT_TEAM_EMAILS_MEMBER_SYNC_SETTINGS, expiryNotificationConfigId: EXPIRY_ID});
    expect(result.errors).toEqual([]);
    expect(stubs.findMembers.callCount).toBe(1);
    expect(stubs.send.firstCall.args[1]).toEqual([EXISTING_MEMBER_ID, NEW_MEMBER_ID]);
  });

  it("never removes a member who was added by hand rather than by a member load", async () => {
    const stubs = setup({_id: "64b000000000000000000005", outcome: TeamEmailsSyncRunOutcome.LOADED, supporterCount: 1, teamCounts: {AB01: 1}, completedAt: BASELINE, welcomeBaselineAt: BASELINE});
    sandbox.stub(member, "countDocuments").callsFake(((filter: any) => query(filter._id ? 1 : 100)) as any);
    stubs.createdByLoads.returns(query([NEW_MEMBER_ID]) as any);
    stubs.findMembers.callsFake(((filter: any) => query(filter.$or?.some((clause: any) => clause._id?.$nin) ? [{_id: EXISTING_MEMBER_ID}] : [])) as any);
    const result = await runTeamEmailsMemberSync({...DEFAULT_TEAM_EMAILS_MEMBER_SYNC_SETTINGS, expiryNotificationConfigId: EXPIRY_ID});
    expect(result.errors).toEqual([]);
    expect(stubs.createdByLoads.firstCall.args).toEqual(["memberId", {memberAction: "created"}]);
    expect(stubs.send.firstCall.args[1]).toEqual([NEW_MEMBER_ID]);
  });

  it("acts on members without emailing them, and never on members added by hand", async () => {
    const stubs = setup({_id: "64b000000000000000000005", outcome: TeamEmailsSyncRunOutcome.LOADED, supporterCount: 1, teamCounts: {AB01: 1}, completedAt: BASELINE, welcomeBaselineAt: BASELINE});
    sandbox.stub(member, "countDocuments").callsFake(((filter: any) => query(filter._id ? 1 : 100)) as any);
    stubs.createdByLoads.returns(query([NEW_MEMBER_ID]) as any);
    stubs.findMembers.callsFake(((filter: any) => query(filter.$or?.some((clause: any) => clause._id?.$nin) ? [{_id: EXISTING_MEMBER_ID}] : [])) as any);
    const selection = sandbox.stub(audience, "memberIdsForSelection").resolves([EXISTING_MEMBER_ID, NEW_MEMBER_ID]);
    const act = sandbox.stub(bulkDelete, "applyPostSendActionsToMembers").resolves({disabled: 0, deleted: 1, disabledMemberIds: [], deletedMemberIds: [NEW_MEMBER_ID]});
    const result = await runTeamEmailsMemberSync({...DEFAULT_TEAM_EMAILS_MEMBER_SYNC_SETTINGS, withoutEmail: DEFAULT_WITHOUT_EMAIL_ACTIONS});
    expect(result.errors).toEqual([]);
    expect(selection.firstCall.args[0]).toEqual(DEFAULT_WITHOUT_EMAIL_ACTIONS);
    expect(act.firstCall.args[0]).toEqual([NEW_MEMBER_ID]);
    expect(act.firstCall.args[1]).toEqual([WorkflowAction.BULK_DELETE_GROUP_MEMBER]);
    expect(stubs.send.called).toBe(false);
    expect(stubs.record.firstCall.args[0]).toMatchObject({removed: 1, emailed: 0});
  });

  it("acts on nobody without emailing when too many members would go in one load", async () => {
    setup({_id: "64b000000000000000000005", outcome: TeamEmailsSyncRunOutcome.LOADED, supporterCount: 1, teamCounts: {AB01: 1}, completedAt: BASELINE, welcomeBaselineAt: BASELINE});
    sandbox.stub(member, "countDocuments").callsFake(((filter: any) => query(filter._id ? 2 : 10)) as any);
    sandbox.stub(audience, "memberIdsForSelection").resolves([EXISTING_MEMBER_ID, NEW_MEMBER_ID]);
    const act = sandbox.stub(bulkDelete, "applyPostSendActionsToMembers").resolves({disabled: 0, deleted: 0, disabledMemberIds: [], deletedMemberIds: []});
    const result = await runTeamEmailsMemberSync({...DEFAULT_TEAM_EMAILS_MEMBER_SYNC_SETTINGS, withoutEmail: DEFAULT_WITHOUT_EMAIL_ACTIONS});
    expect(result.trip).not.toBeNull();
    expect(act.called).toBe(false);
  });

  it("emails a summary after a load that created a member", async () => {
    const stubs = setup();
    stubs.digest.resolves(digestWith({created: [{name: "New Walker", membershipNumber: "123456", errorText: null}]}));
    const result = await runTeamEmailsMemberSync(DEFAULT_TEAM_EMAILS_MEMBER_SYNC_SETTINGS);
    expect(stubs.summary.calledOnce).toBe(true);
    expect(result.messages).toContain("Summary emailed to Membership Secretary.");
    expect(result.errors).toEqual([]);
  });

  it("sends no summary when the load changed nothing", async () => {
    const stubs = setup();
    const result = await runTeamEmailsMemberSync(DEFAULT_TEAM_EMAILS_MEMBER_SYNC_SETTINGS);
    expect(stubs.summary.called).toBe(false);
    expect(result.messages).toContain("Nothing changed, so no summary email was sent.");
  });

  it("sends no summary when the summary is turned off", async () => {
    const stubs = setup();
    stubs.digest.resolves(digestWith({created: [{name: "New Walker", membershipNumber: "123456", errorText: null}]}));
    await runTeamEmailsMemberSync({...DEFAULT_TEAM_EMAILS_MEMBER_SYNC_SETTINGS, emailSummaryWhenChanged: false});
    expect(stubs.digest.called).toBe(false);
    expect(stubs.summary.called).toBe(false);
  });

  it("reports a summary that could not be sent so admins are alerted", async () => {
    const stubs = setup();
    stubs.digest.resolves(digestWith({created: [{name: "New Walker", membershipNumber: "123456", errorText: null}]}));
    stubs.summary.resolves({sent: false, recipients: [], problem: "Brevo refused the email."});
    const result = await runTeamEmailsMemberSync(DEFAULT_TEAM_EMAILS_MEMBER_SYNC_SETTINGS);
    expect(result.errors).toEqual(["The summary email was not sent: Brevo refused the email."]);
  });

  it("skips the summary without failing the load when no summary email is set up", async () => {
    const stubs = setup();
    stubs.digest.resolves(digestWith({created: [{name: "New Walker", membershipNumber: "123456", errorText: null}]}));
    stubs.summaryMapped.resolves(false);
    const result = await runTeamEmailsMemberSync(DEFAULT_TEAM_EMAILS_MEMBER_SYNC_SETTINGS);
    expect(stubs.summary.called).toBe(false);
    expect(result.errors).toEqual([]);
    expect(result.messages).toContain("No summary email is set up in Mail Settings → Built-in Processes, so no summary was sent.");
  });

});
