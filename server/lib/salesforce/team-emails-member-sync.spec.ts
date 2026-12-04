import expect from "expect";
import sinon from "sinon";
import * as salesforceSync from "./salesforce-sync";
import * as bulkApply from "../mongo/controllers/member-bulk-apply";
import * as audience from "../mongo/controllers/email-composer-audience";
import * as batchSend from "../brevo/transactional-mail/batch-transactional-send";
import * as dates from "../shared/dates";
import { member } from "../mongo/models/member";
import { memberBulkLoadAudit } from "../mongo/models/member-bulk-load-audit";
import { teamEmailsSyncRun } from "../mongo/models/team-emails-sync-run";
import { notificationConfig } from "../mongo/models/notification-config";
import { runTeamEmailsMemberSync } from "./team-emails-member-sync";
import { DEFAULT_TEAM_EMAILS_MEMBER_SYNC_SETTINGS, TeamEmailsSyncRunOutcome } from "../../../projects/ngx-ramblers/src/app/models/team-emails-member-sync.model";
import { MemberSelection, WorkflowAction } from "../../../projects/ngx-ramblers/src/app/models/mail.model";
import { BatchSendEntryStatus, BatchSendStatus } from "../../../projects/ngx-ramblers/src/app/models/email-composer.model";

const NOW = 1_800_000_000_000;
const BASELINE = NOW - 86_400_000;
const EXISTING_MEMBER_ID = "64b000000000000000000001";
const NEW_MEMBER_ID = "64b000000000000000000002";
const WELCOME_ID = "64b000000000000000000003";
const EXPIRY_ID = "64b000000000000000000004";

function query(value: unknown): any {
  const chain: any = {exec: async () => value};
  chain.sort = () => chain;
  chain.lean = () => chain;
  return chain;
}

describe("automatic Team Emails member sync", () => {
  const sandbox = sinon.createSandbox();
  afterEach(() => sandbox.restore());

  function setup(previous: unknown = null, failed = 0) {
    sandbox.stub(dates, "dateTimeNowAsValue").returns(NOW);
    sandbox.stub(salesforceSync, "runSalesforceSync").resolves({audit: {members: [{membershipNumber: "123456"}], auditLog: []}, teamCounts: {AB01: 1}} as any);
    sandbox.stub(teamEmailsSyncRun, "findOne").returns(query(previous));
    const record = sandbox.stub(teamEmailsSyncRun, "create").resolves({} as any);
    sandbox.stub(memberBulkLoadAudit, "aggregate").returns(query([]));
    sandbox.stub(memberBulkLoadAudit, "create").resolves({id: "upload-1"} as any);
    sandbox.stub(memberBulkLoadAudit, "updateOne").returns(query({}));
    sandbox.stub(bulkApply, "applyMemberBulkLoad").resolves({created: 1, updated: 0, skipped: 0, failed} as any);
    const configs = sandbox.stub(notificationConfig, "find").returns(query([
      {_id: WELCOME_ID, subject: {text: "Welcome"}, defaultMemberSelection: MemberSelection.RECENTLY_ADDED},
      {_id: EXPIRY_ID, subject: {text: "Membership expiry"}, defaultMemberSelection: MemberSelection.EXPIRED_MEMBERS, postSendActions: [WorkflowAction.DISABLE_GROUP_MEMBER]}
    ]));
    const findMembers = sandbox.stub(member, "find").callsFake(((filter: any) => query(filter.createdDate ? [{_id: NEW_MEMBER_ID}] : [])) as any);
    const select = sandbox.stub(audience, "filterSelectionFor").resolves({memberIds: [EXISTING_MEMBER_ID, NEW_MEMBER_ID]} as any);
    const send = sandbox.stub(batchSend, "sendNotificationToMembersUnattended").callsFake(async (config, ids) => ({
      status: BatchSendStatus.COMPLETED, sentCount: ids.length, skippedCount: 0, failedCount: 0,
      entries: ids.map(memberId => ({memberId, status: BatchSendEntryStatus.Sent}))
    } as any));
    return {record, configs, findMembers, select, send};
  }

  it("stops before selecting, sending or removing anyone when a member update failed", async () => {
    const stubs = setup(null, 1);
    const result = await runTeamEmailsMemberSync({...DEFAULT_TEAM_EMAILS_MEMBER_SYNC_SETTINGS, expiryNotificationConfigId: EXPIRY_ID});
    expect(result.loaded).toBe(false);
    expect(result.errors).toHaveLength(1);
    expect(stubs.configs.called).toBe(false);
    expect(stubs.select.called).toBe(false);
    expect(stubs.send.called).toBe(false);
    expect(stubs.record.firstCall.args[0]).toMatchObject({outcome: TeamEmailsSyncRunOutcome.STOPPED, emailed: 0, removed: 0});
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

});
