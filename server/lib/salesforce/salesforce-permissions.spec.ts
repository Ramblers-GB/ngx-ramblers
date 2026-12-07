import expect from "expect";
import { describe, it } from "mocha";
import { Member } from "../../../projects/ngx-ramblers/src/app/models/member.model";
import sinon from "sinon";
import { applyHeadOfficeSendingPermissionBounds, protectedEmailPermissionError, protectedListSendError } from "./salesforce-permissions";
import * as salesforceConfig from "./salesforce-config";
import { member } from "../mongo/models/member";

function supporter(values: Partial<Member>): Member {
  return { firstName: "Test", lastName: "Supporter", salesforceMemberRef: "member-ref", ...values };
}

describe("protectedEmailPermissionError", () => {
  it("fails closed when the sender is not matched", () => {
    expect(protectedEmailPermissionError(null, [supporter({ salesforceTeamStatus: "Member" })]))
      .toEqual("The signed-in account is not matched to a Ramblers supporter record");
  });

  it("requires permission to view supporter data", () => {
    const sender = supporter({ canEmailMembers: true, canViewMemberData: false });
    expect(protectedEmailPermissionError(sender, [supporter({ salesforceTeamStatus: "Member" })]))
      .toEqual("Ramblers has not granted permission to view supporter data");
  });

  it("enforces each published audience permission independently", () => {
    const sender = supporter({ canViewMemberData: true, canEmailMembers: true, canEmailVolunteers: false, canEmailWellbeingWalkers: false });
    expect(protectedEmailPermissionError(sender, [supporter({ salesforceTeamStatus: "Member" })])).toBeNull();
    expect(protectedEmailPermissionError(sender, [supporter({ salesforceTeamStatus: "Volunteer" })]))
      .toEqual("Ramblers has not granted permission to email volunteers");
    expect(protectedEmailPermissionError(sender, [supporter({ salesforceTeamStatus: "Wellbeing Walker" })]))
      .toEqual("Ramblers has not granted permission to email Wellbeing Walkers");
  });

  it("does not apply Ramblers permissions to local-only recipients", () => {
    expect(protectedEmailPermissionError(null, [supporter({ salesforceMemberRef: undefined })])).toBeNull();
  });
});

describe("applyHeadOfficeSendingPermissionBounds", () => {
  it("keeps a local grant while Ramblers Team Emails is off", () => {
    const next = supporter({ canEmailMembers: true, canViewMemberData: true });
    const prior = supporter({ canEmailMembers: false, canViewMemberData: false });
    const result = applyHeadOfficeSendingPermissionBounds(next, prior, false);
    expect(result.canEmailMembers).toEqual(true);
    expect(result.canViewMemberData).toEqual(true);
  });

  it("restores Head Office values when Ramblers Team Emails is on", () => {
    const next = supporter({ canEmailMembers: true, canEmailVolunteers: true, canEmailWellbeingWalkers: true, canViewMemberData: true });
    const prior = supporter({ canEmailMembers: true, canEmailVolunteers: false, canEmailWellbeingWalkers: false, canViewMemberData: false });
    expect(applyHeadOfficeSendingPermissionBounds(next, prior, true)).toEqual(supporter({
      canEmailMembers: true,
      canEmailVolunteers: false,
      canEmailWellbeingWalkers: false,
      canViewMemberData: false,
      canViewVolunteerData: false
    }));
  });

  it("fails closed on a new member when Ramblers Team Emails is on", () => {
    const next = supporter({ canEmailMembers: true, canViewMemberData: true });
    expect(applyHeadOfficeSendingPermissionBounds(next, undefined, true)).toEqual(supporter({
      canEmailMembers: false,
      canEmailVolunteers: false,
      canEmailWellbeingWalkers: false,
      canViewMemberData: false,
      canViewVolunteerData: false
    }));
  });
});

describe("protectedListSendError", () => {
  const sandbox = sinon.createSandbox();

  afterEach(() => sandbox.restore());

  function stubMembers(sender: Member | null, recipients: Member[]): sinon.SinonStub {
    sandbox.stub(member, "findById").returns({ lean: () => ({ exec: async () => sender }) } as any);
    return sandbox.stub(member, "find").returns({ select: () => ({ lean: () => ({ exec: async () => recipients }) }) } as any);
  }

  it("allows a campaign with no lists without looking up members", async () => {
    const find = stubMembers(null, []);
    sandbox.stub(salesforceConfig, "configuredSalesforce").resolves({ enabled: true } as any);
    expect(await protectedListSendError("sender-id", [])).toBeNull();
    expect(find.called).toEqual(false);
  });

  it("does not apply Ramblers permissions while Team Emails is off", async () => {
    stubMembers(null, [supporter({ salesforceTeamStatus: "Volunteer" })]);
    sandbox.stub(salesforceConfig, "configuredSalesforce").resolves({ enabled: false } as any);
    expect(await protectedListSendError(null, [7])).toBeNull();
  });

  it("refuses a list campaign that reaches an audience the sender may not email", async () => {
    const sender = supporter({ canViewMemberData: true, canEmailMembers: true, canEmailVolunteers: false });
    const find = stubMembers(sender, [supporter({ salesforceTeamStatus: "Volunteer" })]);
    sandbox.stub(salesforceConfig, "configuredSalesforce").resolves({ enabled: true } as any);
    expect(await protectedListSendError("sender-id", [7, 9])).toEqual("Ramblers has not granted permission to email volunteers");
    expect(JSON.stringify(find.firstCall.args[0])).toContain("\"mail.subscriptions\":{\"$elemMatch\":{\"id\":9,\"subscribed\":true}}");
  });

  it("allows a list campaign when the sender holds every permission it needs", async () => {
    const sender = supporter({ canViewMemberData: true, canEmailMembers: true });
    stubMembers(sender, [supporter({ salesforceTeamStatus: "Member" })]);
    sandbox.stub(salesforceConfig, "configuredSalesforce").resolves({ enabled: true } as any);
    expect(await protectedListSendError("sender-id", [7])).toBeNull();
  });
});
