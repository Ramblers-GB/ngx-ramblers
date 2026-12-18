import { describe, expect, it } from "vitest";
import { applyAuditField, applyRamblersMember, applySalesforceId, applyTeamEmailsIgnoredReason, existingMemberMatchFor, rowsCombinedForSameMember } from "./member-bulk-apply";
import { memberApplyDates } from "./member-apply-dates";
import { abbreviatedWalksManagerContactName } from "./member-names";
import { MemberApplyContext } from "../models/member-bulk-apply.model";
import { Member, MemberAction, RamblersMember, UpdateAudit, WriteDataRule } from "../models/member.model";
import { MemberSyncNotificationCandidate, MemberSyncNotificationResolution } from "../models/member-sync-notification.model";
import { MemberSyncPolicyMode } from "../models/member-sync-policy.model";
import { AUDIT_FIELDS, InsightHubDateFormat } from "../models/ramblers-insight-hub.model";
import { MailProvider } from "../models/system.model";

function everyField(mode: MemberSyncPolicyMode): Record<string, MemberSyncPolicyMode> {
  return Object.fromEntries(AUDIT_FIELDS.map(field => [field.fieldName, mode]));
}

function contextWith(mode: MemberSyncPolicyMode = MemberSyncPolicyMode.USE_LEGACY_RULES, mailProvider: MailProvider = MailProvider.BREVO): MemberApplyContext {
  return {
    dates: memberApplyDates(),
    syncPolicy: {overrides: everyField(mode)},
    mail: {mailProvider, respectHeadOfficeConsent: true, brevoListIds: [1], listSettings: [{id: 1, autoSubscribeNewMembers: true, memberSubscribable: true, requiresMemberEmailMarketingConsent: false}], autoSubscribeNewMembers: true}
  };
}

function emptyAudit(): UpdateAudit {
  return {fieldChanges: [], fieldsChanged: 0, fieldsSkipped: 0};
}

function applyField(context: MemberApplyContext, fieldName: string, member: Member, ramblersMember: RamblersMember, candidates: MemberSyncNotificationCandidate[] = []): UpdateAudit {
  const updateAudit = emptyAudit();
  applyAuditField(context, updateAudit, member, ramblersMember, AUDIT_FIELDS.find(field => field.fieldName === fieldName), candidates);
  return updateAudit;
}

describe("member-bulk-apply", () => {
  describe("data population rule chosen in the sync policy", () => {
    const context = (): MemberApplyContext => ({...contextWith(), syncPolicy: {overrides: {email: MemberSyncPolicyMode.USE_LEGACY_RULES}, rules: {email: WriteDataRule.CHANGED}}});

    it("takes Head office's email when it has one", () => {
      const member = {id: "member-1", email: "old@example.org"} as Member;
      applyField(context(), "email", member, {email: "new@example.org"} as RamblersMember);
      expect(member.email).toBe("new@example.org");
    });

    it("keeps our email when Head office has none", () => {
      const member = {id: "member-1", email: "old@example.org"} as Member;
      applyField(context(), "email", member, {email: ""} as RamblersMember);
      expect(member.email).toBe("old@example.org");
    });
  });

  describe("member matching", () => {
    it("matches by generated user name before creating a duplicate", () => {
      const existing = {id: "existing", firstName: "Wendy", lastName: "Williams", title: "Ms", userName: "wendy.williams"} as Member;
      const result = existingMemberMatchFor({ramblersMember: {firstName: "Wendy", lastName: "Williams", title: "Ms"} as RamblersMember, contact: null}, [existing]);
      expect(result.member).toBe(existing);
      expect(result.memberMatchType).toBe("user name");
    });

    it("matches by the unique name and title index", () => {
      const existing = {id: "existing", firstName: "Wendy", lastName: "Williams", title: "Ms", userName: "different.user"} as Member;
      const result = existingMemberMatchFor({ramblersMember: {firstName: "Wendy", lastName: "Williams", title: "Ms"} as RamblersMember, contact: null}, [existing]);
      expect(result.member).toBe(existing);
      expect(result.memberMatchType).toBe("name and title");
    });

    it("treats same-named members with different membership numbers as different people and gives the new one a name alias", () => {
      const existing = {id: "existing", membershipNumber: "100", firstName: "Wendy", lastName: "Williams", title: "Ms", userName: "wendy.williams"} as Member;
      const members = [existing];
      const outcome = applyRamblersMember(contextWith(), {firstName: "Wendy", lastName: "Williams", title: "Ms", membershipNumber: "200"} as RamblersMember, members);
      expect(outcome.memberMatch).toBe(MemberAction.created);
      expect(outcome.member.nameAlias).toBe("2");
      expect(outcome.member.userName).toBe("wendy.williams1");
    });

    it("does not match a member created earlier in the same load", () => {
      const members: Member[] = [];
      applyRamblersMember(contextWith(), {firstName: "Ann", lastName: "Lee", membershipNumber: "1"} as RamblersMember, members);
      expect(existingMemberMatchFor({ramblersMember: {firstName: "Ann", lastName: "Lee"} as RamblersMember, contact: null}, members).member).toBeUndefined();
    });
  });

  describe("contact ids", () => {
    it("records a newly gained contact id as a change so the member is saved", () => {
      const existing = {id: "existing", membershipNumber: "5", firstName: "Jo", lastName: "Hart"} as Member;
      const outcome = applyRamblersMember(contextWith(MemberSyncPolicyMode.USE_LEGACY_RULES, MailProvider.NONE), {membershipNumber: "5", firstName: "Jo", lastName: "Hart", salesforceId: "003ABC"} as RamblersMember, [existing]);
      expect(outcome.member.salesforceId).toBe("003ABC");
      expect(outcome.memberAction).toBe(MemberAction.updated);
      expect(outcome.fieldChanges.find(change => change.fieldName === "salesforceId")).toEqual({fieldName: "salesforceId", from: "(none)", to: "003ABC", resolution: "Updated"});
    });

    it("records nothing when the contact id is unchanged", () => {
      const updateAudit = emptyAudit();
      applySalesforceId(updateAudit, {id: "existing", salesforceId: "003ABC"} as Member, "003ABC");
      expect(updateAudit.fieldsChanged).toBe(0);
    });
  });

  describe("unique names in one load", () => {
    it("gives each new member with the same name its own user name and display name", () => {
      const members: Member[] = [];
      const names = ["1", "2", "3"].map(membershipNumber => applyRamblersMember(contextWith(), {firstName: "Ann", lastName: "Lee", membershipNumber} as RamblersMember, members).member);
      expect(names.map(member => member.userName)).toEqual(["ann.lee", "ann.lee1", "ann.lee2"]);
      expect(names.map(member => member.displayName)).toEqual(["Ann L", "Ann L1", "Ann L2"]);
    });
  });

  describe("Walks Manager contact name", () => {
    it("sets contactId to the full name so created members pass walk export validation", () => {
      const outcome = applyRamblersMember(contextWith(), {firstName: "Gillian", lastName: "Smith", title: "Miss", membershipNumber: "3158100"} as RamblersMember, []);
      expect(outcome.member.displayName).toBe("Gillian S");
      expect(outcome.member.contactId).toBe("Gillian Smith");
      expect(abbreviatedWalksManagerContactName(outcome.member.contactId)).toBe(false);
    });
  });

  describe("member sync notifications", () => {
    it("does not report a blank yes/no field as different when Head office sends no", () => {
      const candidates: MemberSyncNotificationCandidate[] = [];
      applyField(contextWith(), "walkLeader", {id: "existing"} as Member, {walkLeader: false} as RamblersMember, candidates);
      expect(candidates).toEqual([]);
    });

    it("still reports a yes held locally when Head office sends no", () => {
      const candidates: MemberSyncNotificationCandidate[] = [];
      applyField(contextWith(), "walkLeader", {id: "existing", walkLeader: true} as Member, {walkLeader: false} as RamblersMember, candidates);
      expect(candidates.map(item => [item.fieldName, item.localValue, item.headOfficeValue])).toEqual([["walkLeader", "true", "false"]]);
    });

    it("does not queue a notification when Head office values are applied automatically", () => {
      const candidates: MemberSyncNotificationCandidate[] = [];
      applyField(contextWith(MemberSyncPolicyMode.ALWAYS_APPLY_HEAD_OFFICE), "email", {id: "member-1", email: "old@example.org"} as Member, {email: "new@example.org"} as RamblersMember, candidates);
      expect(candidates).toEqual([]);
    });

    it("queues a notification when our value is always kept", () => {
      const candidates: MemberSyncNotificationCandidate[] = [];
      applyField(contextWith(MemberSyncPolicyMode.SKIP), "email", {id: "member-1", email: "local@example.org"} as Member, {email: "head-office@example.org"} as RamblersMember, candidates);
      expect(candidates.map(item => [item.fieldName, item.localValue, item.headOfficeValue])).toEqual([["email", "local@example.org", "head-office@example.org"]]);
    });

    it("ignores phone numbers that differ only by spaces", () => {
      const candidates: MemberSyncNotificationCandidate[] = [];
      const member = {id: "member-1", mobileNumber: "07700 900123"} as Member;
      const audit = applyField(contextWith(MemberSyncPolicyMode.SKIP), "mobileNumber", member, {mobileNumber: "07700900123"} as RamblersMember, candidates);
      expect(audit.fieldChanges).toEqual([]);
      expect(candidates).toEqual([]);
      expect(member.mobileNumber).toBe("07700 900123");
    });

    it("ignores email addresses that differ only by capital letters", () => {
      const candidates: MemberSyncNotificationCandidate[] = [];
      const audit = applyField(contextWith(MemberSyncPolicyMode.ALWAYS_APPLY_HEAD_OFFICE), "email", {id: "member-1", email: "Pat.Example@Example.org"} as Member, {email: "pat.example@example.org"} as RamblersMember, candidates);
      expect(audit.fieldChanges).toEqual([]);
      expect(candidates).toEqual([]);
    });

    it("does not report a yes/no field with no value as changed when Head office says no", () => {
      const member = {id: "member-1"} as Member;
      const audit = applyField(contextWith(MemberSyncPolicyMode.ALWAYS_APPLY_HEAD_OFFICE), "wellbeingWalker", member, {wellbeingWalker: false} as RamblersMember);
      expect(audit.fieldChanges).toEqual([]);
      expect(audit.fieldsChanged).toEqual(0);
    });

    it("still sets a yes/no field with no value when Head office says yes", () => {
      const member = {id: "member-1"} as Member;
      applyField(contextWith(MemberSyncPolicyMode.ALWAYS_APPLY_HEAD_OFFICE), "wellbeingWalker", member, {wellbeingWalker: true} as RamblersMember);
      expect(member.wellbeingWalker).toBe(true);
    });

    it("queues a notification when a differing local value is kept", () => {
      const candidates: MemberSyncNotificationCandidate[] = [];
      applyField(contextWith(), "email", {id: "member-1", email: "local@example.org"} as Member, {email: "head-office@example.org"} as RamblersMember, candidates);
      expect(candidates).toEqual([{memberId: "member-1", fieldName: "email", localValue: "local@example.org", headOfficeValue: "head-office@example.org", resolution: MemberSyncNotificationResolution.KEPT_LOCAL_DIVERGENCE}]);
    });
  });

  describe("skip policy", () => {
    it("populates firstName on a new member", () => {
      const member = {firstName: null} as Member;
      const updateAudit = applyField(contextWith(MemberSyncPolicyMode.SKIP), "firstName", member, {firstName: "Gillian", lastName: "Smith"} as RamblersMember);
      expect(member.firstName).toBe("Gillian");
      expect(updateAudit.fieldChanges[0].resolution).toBe("Updated");
    });

    it("keeps the local firstName on an existing member", () => {
      const member = {id: "existing", firstName: "Local"} as Member;
      const updateAudit = applyField(contextWith(MemberSyncPolicyMode.SKIP), "firstName", member, {firstName: "Gillian"} as RamblersMember);
      expect(member.firstName).toBe("Local");
      expect(updateAudit.fieldChanges[0].resolution).toBe("Kept (admin policy)");
    });
  });

  describe("dates", () => {
    it("parses Insight Hub two-digit-year expiry dates", () => {
      const member = {id: "existing"} as Member;
      applyField(contextWith(MemberSyncPolicyMode.ALWAYS_APPLY_HEAD_OFFICE), "membershipExpiryDate", member, {membershipExpiryDate: "15/07/27"} as RamblersMember);
      expect(new Date(member.membershipExpiryDate).getUTCFullYear()).toBe(2027);
    });

    it("keeps the expiry date rule and formats used for Insight Hub exports", () => {
      const field = AUDIT_FIELDS.find(auditField => auditField.fieldName === "membershipExpiryDate");
      expect(field.writeDataIf).toBe(WriteDataRule.CHANGED);
      expect(field.dateFormat).toBe(InsightHubDateFormat.TWO_DIGIT_YEAR);
      expect(AUDIT_FIELDS.find(auditField => auditField.fieldName === "emailPermissionLastUpdated").dateFormat).toBe(InsightHubDateFormat.FOUR_DIGIT_YEAR);
    });
  });

  describe("Team Emails members who would not be on Insight Hub", () => {
    it("stops treating an ignored member as a group member and records why", () => {
      const member = {id: "member-1", groupMember: true} as Member;
      const updateAudit = emptyAudit();
      applyTeamEmailsIgnoredReason(updateAudit, member, "Membership suspended");
      expect(member.groupMember).toBe(false);
      expect(updateAudit.fieldChanges.map(change => change.fieldName)).toEqual(["teamEmailsIgnoredReason", "groupMember"]);
    });

    it("keeps a newly created ignored member out of the group even after mail defaults are applied", () => {
      const outcome = applyRamblersMember(contextWith(), {firstName: "Sam", lastName: "Reed", email: "sam@example.org", membershipNumber: "9", memberStatus: "Suspended", salesforceTeamStatus: "Member"} as RamblersMember, []);
      expect(outcome.memberMatch).toBe(MemberAction.created);
      expect(outcome.member.groupMember).toBe(false);
      expect(outcome.member.teamEmailsIgnoredReason).toBe("Membership suspended");
    });

    it("does not touch mail subscriptions, so nothing is written back to Head office", () => {
      const member = {id: "member-1", groupMember: true, mail: {subscriptions: [{id: 1, subscribed: true}]}} as unknown as Member;
      applyTeamEmailsIgnoredReason(emptyAudit(), member, "Membership lapsed");
      expect(member.mail.subscriptions).toEqual([{id: 1, subscribed: true}]);
    });

    it("clears the reason when the member would be on Insight Hub again", () => {
      const member = {id: "member-1", groupMember: false, teamEmailsIgnoredReason: "Membership suspended"} as Member;
      const updateAudit = emptyAudit();
      applyTeamEmailsIgnoredReason(updateAudit, member, null);
      expect(member.teamEmailsIgnoredReason).toBeNull();
      expect(updateAudit.fieldChanges[0].resolution).toBe("No longer ignored");
    });
  });

  describe("one person with two Head office records", () => {
    const membershipRow = {firstName: "Ann", lastName: "Lee", title: "Mrs", membershipNumber: "300", salesforceId: "contact-member", memberStatus: "Active", salesforceTeamStatus: "Member", walkLeader: true, ramblersVolunteerRoles: [{roleName: "Walk Leader", displayName: "Walk Leader"}]} as RamblersMember;
    const volunteerRow = {firstName: "Ann", lastName: "Lee", title: null, membershipNumber: null, salesforceId: "contact-volunteer", memberStatus: null, salesforceTeamStatus: "Volunteer", walkLeader: false, ramblersVolunteerRoles: [{roleName: "Group Publicity Officer", displayName: "Group Publicity Officer"}]} as RamblersMember;
    const existing = (): Member => ({id: "member-1", firstName: "Ann", lastName: "Lee", userName: "ann.lee", salesforceId: "contact-volunteer", membershipNumber: null} as Member);

    it("keeps the membership record whichever order the records arrive in, with roles from both", () => {
      [[membershipRow, volunteerRow], [volunteerRow, membershipRow]].forEach(rows => {
        const combined = rowsCombinedForSameMember(rows, [existing()]);
        expect(combined).toHaveLength(1);
        expect(combined[0].rowNumbers).toEqual([1, 2]);
        expect(combined[0].ramblersMember.membershipNumber).toBe("300");
        expect(combined[0].ramblersMember.salesforceId).toBe("contact-member");
        expect(combined[0].ramblersMember.salesforceTeamStatus).toBe("Member");
        expect(combined[0].ramblersMember.walkLeader).toBe(true);
        expect(combined[0].ramblersMember.ramblersVolunteerRoles.map(role => role.roleName).sort()).toEqual(["Group Publicity Officer", "Walk Leader"]);
      });
    });

    it("updates the member once and no longer marks them as ignored", () => {
      const members = [existing()];
      const outcomes = rowsCombinedForSameMember([membershipRow, volunteerRow], members).map(row => applyRamblersMember(contextWith(), row.ramblersMember, members));
      expect(outcomes).toHaveLength(1);
      expect(members[0].membershipNumber).toBe("300");
      expect(members[0].teamEmailsIgnoredReason).toBeFalsy();
    });

    it("leaves records for different members alone", () => {
      const other = {firstName: "Bob", lastName: "Hart", membershipNumber: "400"} as RamblersMember;
      expect(rowsCombinedForSameMember([membershipRow, other], [existing()])).toEqual([{ramblersMember: membershipRow, rowNumbers: [1]}, {ramblersMember: other, rowNumbers: [2]}]);
    });

    it("combines both records of a person who is not a member of the site yet", () => {
      const email = "ann.lee@example.com";
      const combined = rowsCombinedForSameMember([{...volunteerRow, email}, {...membershipRow, email}], []);
      expect(combined).toHaveLength(1);
      expect(combined[0].ramblersMember.membershipNumber).toBe("300");
    });

    it("joins a record to the earliest matching person when it matches two", () => {
      const byEmail = {firstName: "Ann", lastName: "Lee", email: "ann.lee@example.com"} as RamblersMember;
      const byMembership = {firstName: "Ann", lastName: "Lee", membershipNumber: "600", salesforceId: "contact-600"} as RamblersMember;
      const both = {firstName: "Ann", lastName: "Lee", email: "ann.lee@example.com", membershipNumber: "600"} as RamblersMember;
      expect(rowsCombinedForSameMember([byEmail, byMembership, both], []).map(row => row.rowNumbers)).toEqual([[1, 3], [2]]);
    });

    it("joins records that match the same site member even with nothing else in common", () => {
      const first = {firstName: "Ann", lastName: "Lee", salesforceId: "contact-volunteer"} as RamblersMember;
      const second = {firstName: "Ann", lastName: "Lee", salesforceId: "contact-other"} as RamblersMember;
      const unrelated = {firstName: "Bob", lastName: "Hart", membershipNumber: "401"} as RamblersMember;
      expect(rowsCombinedForSameMember([first, unrelated, second], [existing()]).map(row => row.rowNumbers)).toEqual([[1, 3], [2]]);
    });

    it("combines the same Head office record sent for more than one team", () => {
      const combined = rowsCombinedForSameMember([{...membershipRow, groupCodes: ["XX01"]}, {...membershipRow, groupCodes: ["XX02"]}], []);
      expect(combined).toHaveLength(1);
      expect(combined[0].ramblersMember.groupCodes).toEqual(["XX01", "XX02"]);
    });
  });

  describe("joint members sharing an email address", () => {
    const email = "reed.family@example.com";
    const alex = {firstName: "Alex", lastName: "Reed", title: "Mr", membershipNumber: "500", salesforceId: "contact-alex", email, memberStatus: "Active", salesforceTeamStatus: "Member", ramblersVolunteerRoles: [{roleName: "Group Secretary", displayName: "Group Secretary"}]} as RamblersMember;
    const sam = {...alex, firstName: "Sam", title: "Mrs", membershipNumber: "501", salesforceId: "contact-sam", ramblersVolunteerRoles: [{roleName: "Group Treasurer", displayName: "Group Treasurer"}]} as RamblersMember;
    const load = (rows: RamblersMember[], members: Member[]) => rowsCombinedForSameMember(rows, members).map(row => applyRamblersMember(contextWith(), row.ramblersMember, members));

    it("saves both people with their own roles, and the address only for the member who already has it", () => {
      const existingAlex = {id: "member-alex", firstName: "Alex", lastName: "Reed", userName: "alex.reed", membershipNumber: "500", email} as Member;
      [[alex, sam], [sam, alex]].forEach(rows => {
        const outcomes = load(rows, [{...existingAlex}]);
        const alexOutcome = outcomes.find(outcome => outcome.member.membershipNumber === "500");
        const samOutcome = outcomes.find(outcome => outcome.member.membershipNumber === "501");
        expect(outcomes).toHaveLength(2);
        expect(alexOutcome.member.email).toBe(email);
        expect(alexOutcome.emailWithheld).toBe(false);
        expect(alexOutcome.member.ramblersVolunteerRoles.map(role => role.roleName)).toEqual(["Group Secretary"]);
        expect(samOutcome.memberMatch).toBe(MemberAction.created);
        expect(samOutcome.member.email).toBeFalsy();
        expect(samOutcome.emailWithheld).toBe(true);
        expect(samOutcome.member.ramblersVolunteerRoles.map(role => role.roleName)).toEqual(["Group Treasurer"]);
        expect(samOutcome.fieldChanges.find(change => change.fieldName === "email").resolution).toBe("Not saved: Alex Reed already has this email address");
      });
    });

    it("gives the address to the first one listed when neither is a member yet", () => {
      const outcomes = load([alex, sam], []);
      expect(outcomes.map(outcome => outcome.member.email || null)).toEqual([email, null]);
    });

    it("keeps a different address the second person already has, even when Head office values always apply", () => {
      const members = [{id: "member-alex", membershipNumber: "500", firstName: "Alex", lastName: "Reed", email} as Member, {id: "member-sam", membershipNumber: "501", firstName: "Sam", lastName: "Reed", email: "sam.reed@example.com"} as Member];
      const outcome = applyRamblersMember(contextWith(MemberSyncPolicyMode.ALWAYS_APPLY_HEAD_OFFICE), sam, members);
      expect(outcome.member.email).toBe("sam.reed@example.com");
    });
  });

  describe("which lists a member is put on", () => {
    function contextRespectingConsent(respectHeadOfficeConsent: boolean): MemberApplyContext {
      const context = contextWith();
      return {...context, mail: {...context.mail, respectHeadOfficeConsent}};
    }

    function subscribedListIds(member: Member): number[] {
      return (member.mail?.subscriptions ?? []).filter(subscription => subscription.subscribed).map(subscription => subscription.id);
    }

    it("puts an ordinary new member on the auto-subscribe lists", () => {
      const outcome = applyRamblersMember(contextRespectingConsent(false), {firstName: "Ann", lastName: "Lee", email: "ann@example.org", membershipNumber: "11", memberStatus: "Active", emailMarketingConsent: "true", salesforceTeamStatus: "Member"} as unknown as RamblersMember, []);
      expect(subscribedListIds(outcome.member)).toEqual([1]);
    });

    it("keeps a suspended member off every list, even when the site does not respect Head office consent", () => {
      const outcome = applyRamblersMember(contextRespectingConsent(false), {firstName: "Sam", lastName: "Reed", email: "sam@example.org", membershipNumber: "9", memberStatus: "Suspended", salesforceTeamStatus: "Member"} as unknown as RamblersMember, []);
      expect(outcome.member.groupMember).toBe(false);
      expect(subscribedListIds(outcome.member)).toEqual([]);
    });

    it("keeps a member marked Do Not Email by Head office off every list", () => {
      const outcome = applyRamblersMember(contextRespectingConsent(false), {firstName: "Kit", lastName: "Shaw", email: "kit@example.org", membershipNumber: "12", memberStatus: "Active", doNotEmail: "true", emailMarketingConsent: "true", salesforceTeamStatus: "Member"} as unknown as RamblersMember, []);
      expect(outcome.member.doNotEmail).toBe(true);
      expect(subscribedListIds(outcome.member)).toEqual([]);
    });

    it("takes an existing member off every list when Head office suspends them, and records why", () => {
      const existing = {id: "existing", membershipNumber: "14", firstName: "Pat", lastName: "Cole", email: "pat@example.org", groupMember: true, emailMarketingConsent: true, mail: {subscriptions: [{id: 1, subscribed: true}]}} as unknown as Member;
      const outcome = applyRamblersMember(contextRespectingConsent(false), {firstName: "Pat", lastName: "Cole", email: "pat@example.org", membershipNumber: "14", memberStatus: "Suspended", emailMarketingConsent: "true", salesforceTeamStatus: "Member"} as unknown as RamblersMember, [existing]);
      expect(subscribedListIds(outcome.member)).toEqual([]);
      expect(outcome.member.mail.subscriptions[0].unsubscribedAt).toBeUndefined();
      expect(outcome.fieldChanges.some(change => change.resolution === "Not on any list: Membership suspended")).toBe(true);
    });

    it("puts a member back on the auto-subscribe lists when their membership is current again", () => {
      const existing = {id: "existing", membershipNumber: "15", firstName: "Ray", lastName: "Dunn", email: "ray@example.org", groupMember: false, teamEmailsIgnoredReason: "Membership suspended", emailMarketingConsent: true, mail: {subscriptions: [{id: 1, subscribed: false}]}} as unknown as Member;
      const outcome = applyRamblersMember(contextRespectingConsent(false), {firstName: "Ray", lastName: "Dunn", email: "ray@example.org", membershipNumber: "15", memberStatus: "Active", emailMarketingConsent: "true", salesforceTeamStatus: "Member"} as unknown as RamblersMember, [existing]);
      expect(outcome.member.teamEmailsIgnoredReason).toBeNull();
      expect(subscribedListIds(outcome.member)).toEqual([1]);
      expect(outcome.fieldChanges.some(change => change.resolution === "Back on the group's lists: membership current again")).toBe(true);
    });

    it("keeps a member without Head office consent off every list when the site respects that consent", () => {
      const outcome = applyRamblersMember(contextRespectingConsent(true), {firstName: "Lee", lastName: "Moss", email: "lee@example.org", membershipNumber: "13", memberStatus: "Active", emailMarketingConsent: "false", salesforceTeamStatus: "Member"} as unknown as RamblersMember, []);
      expect(subscribedListIds(outcome.member)).toEqual([]);
    });
  });

  describe("consent", () => {
    it("unsubscribes a member from every list when Head office consent is not given", () => {
      const existing = {id: "existing", membershipNumber: "5", firstName: "Jo", lastName: "Hart", emailMarketingConsent: true, mail: {subscriptions: [{id: 1, subscribed: true}]}} as unknown as Member;
      const outcome = applyRamblersMember(contextWith(), {membershipNumber: "5", firstName: "Jo", lastName: "Hart", emailMarketingConsent: "false"} as unknown as RamblersMember, [existing]);
      expect(outcome.member.mail.subscriptions[0].subscribed).toBe(false);
      expect(outcome.fieldChanges.some(change => change.resolution === "Head office email marketing consent not given")).toBe(true);
    });
  });
});
