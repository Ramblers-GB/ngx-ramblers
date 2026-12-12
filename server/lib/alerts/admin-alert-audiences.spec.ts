import expect from "expect";
import { afterEach, describe, it } from "mocha";
import sinon from "sinon";
import * as config from "../mongo/controllers/config";
import { alertRecipientsFor, configuredAdminAlertAudience, setAdminAlertRecipients } from "./admin-alerts";
import { RecipientAddressMode } from "../../../projects/ngx-ramblers/src/app/models/email-composer.model";
import { ScheduledTaskProblem, scheduledTaskAlertAudiences } from "../cron/scheduled-task-alerts";
import { AdminAlertAudience } from "../../../projects/ngx-ramblers/src/app/models/admin-alerts.model";
import { ScheduledTaskId } from "../../../projects/ngx-ramblers/src/app/models/scheduled-task.model";

const operations = {email: "ops@example.org.uk", name: "Ops"};
const membership = {email: "members@example.org.uk", name: "Members"};

describe("admin alert audiences", () => {
  const sandbox = sinon.createSandbox();

  afterEach(() => sandbox.restore());

  function storedConfiguration(value: object) {
    sandbox.stub(config, "queryKey").resolves({value} as any);
  }

  it("sends failed member load tasks to the membership list and other tasks to operations", () => {
    expect(scheduledTaskAlertAudiences(ScheduledTaskId.TEAM_EMAILS_MEMBER_SYNC, ScheduledTaskProblem.FAILED)).toEqual([AdminAlertAudience.MEMBERSHIP]);
    expect(scheduledTaskAlertAudiences(ScheduledTaskId.BACKUPS, ScheduledTaskProblem.FAILED)).toEqual([AdminAlertAudience.OPERATIONS]);
  });

  it("also tells operations when a member load task was missed or interrupted", () => {
    expect(scheduledTaskAlertAudiences(ScheduledTaskId.TEAM_EMAILS_MEMBER_SYNC, ScheduledTaskProblem.MISSED)).toEqual([AdminAlertAudience.MEMBERSHIP, AdminAlertAudience.OPERATIONS]);
    expect(scheduledTaskAlertAudiences(ScheduledTaskId.TEAM_EMAILS_MEMBER_SYNC, ScheduledTaskProblem.INCOMPLETE)).toEqual([AdminAlertAudience.MEMBERSHIP, AdminAlertAudience.OPERATIONS]);
  });

  it("sends each person one alert when they are on both lists", async () => {
    storedConfiguration({recipients: [operations, membership], membershipRecipients: [{...membership, email: "MEMBERS@example.org.uk"}]});
    expect(await alertRecipientsFor([AdminAlertAudience.MEMBERSHIP, AdminAlertAudience.OPERATIONS])).toEqual([{...membership, email: "MEMBERS@example.org.uk"}, operations]);
  });

  it("uses the membership recipients when there are some", async () => {
    storedConfiguration({recipients: [operations], membershipRecipients: [membership]});
    expect(await alertRecipientsFor([AdminAlertAudience.MEMBERSHIP])).toEqual([membership]);
    expect(await alertRecipientsFor([AdminAlertAudience.OPERATIONS])).toEqual([operations]);
  });

  it("falls back to the operations recipients when no membership recipients are set", async () => {
    storedConfiguration({recipients: [operations]});
    expect(await alertRecipientsFor([AdminAlertAudience.MEMBERSHIP])).toEqual([operations]);
  });

  it("keeps the other list when saving one", async () => {
    storedConfiguration({recipients: [operations]});
    const save = sandbox.stub(config, "createOrUpdateKey").resolves({} as any);
    await setAdminAlertRecipients([membership], AdminAlertAudience.MEMBERSHIP);
    expect(save.firstCall.args[1]).toEqual({recipients: [operations], membershipRecipients: [membership], recipientAddressModes: {[AdminAlertAudience.MEMBERSHIP]: RecipientAddressMode.COMMITTEE_ROLE}});
  });

  it("remembers an address that must be kept exactly as given", async () => {
    storedConfiguration({});
    const save = sandbox.stub(config, "createOrUpdateKey").resolves({} as any);
    await setAdminAlertRecipients([{...operations, exactAddress: true}, membership]);
    expect(save.firstCall.args[1].recipients).toEqual([{...operations, exactAddress: true}, membership]);
  });

  it("sends to committee role addresses unless personal addresses were chosen", async () => {
    storedConfiguration({recipients: [operations], recipientAddressModes: {[AdminAlertAudience.OPERATIONS]: RecipientAddressMode.PERSONAL}});
    expect((await configuredAdminAlertAudience(AdminAlertAudience.OPERATIONS)).recipientAddressMode).toEqual(RecipientAddressMode.PERSONAL);
    expect((await configuredAdminAlertAudience(AdminAlertAudience.MEMBERSHIP)).recipientAddressMode).toEqual(RecipientAddressMode.COMMITTEE_ROLE);
  });

  it("keeps the address choice for each list separately", async () => {
    storedConfiguration({recipients: [operations], recipientAddressModes: {[AdminAlertAudience.OPERATIONS]: RecipientAddressMode.PERSONAL}});
    const save = sandbox.stub(config, "createOrUpdateKey").resolves({} as any);
    await setAdminAlertRecipients([membership], AdminAlertAudience.MEMBERSHIP, RecipientAddressMode.COMMITTEE_ROLE);
    expect(save.firstCall.args[1].recipientAddressModes).toEqual({[AdminAlertAudience.OPERATIONS]: RecipientAddressMode.PERSONAL, [AdminAlertAudience.MEMBERSHIP]: RecipientAddressMode.COMMITTEE_ROLE});
  });
});
