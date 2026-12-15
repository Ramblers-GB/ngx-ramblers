import { Member, MemberAction, MemberBulkLoadAudit, MemberFieldResolution, MemberUpdateAudit } from "../models/member.model";
import { EmailTemplateName, MemberSelection, NotificationConfig, WorkflowAction } from "../models/mail.model";
import { MemberBulkLoadSource } from "../models/salesforce.model";
import {
  expiryNotificationConfigIds,
  fieldChangeDetails,
  memberBulkLoadDigest,
  memberBulkLoadDigestCountsLabel,
  memberBulkLoadDigestHasChanges,
  memberBulkLoadDigestHtml,
  memberBulkLoadDigestStatus,
  memberLoadEmailConfigIds,
  memberUpdateAuditHasChanges,
  summariseFieldChanges
} from "./member-bulk-load-digest";

const elizabeth: Member = {
  id: "member-elizabeth",
  firstName: "Elizabeth",
  lastName: "Shearman",
  membershipNumber: "4003046"
} as Member;

const nicholas: Member = {
  id: "member-nicholas",
  firstName: "Nicholas",
  lastName: "Shearman",
  membershipNumber: "4003068"
} as Member;

const session: MemberBulkLoadAudit = {
  id: "session-1",
  createdDate: 1,
  files: {archive: "", data: "ExportAll (4).xlsx"},
  auditLog: [],
  members: []
};

function auditFor(overrides: Partial<MemberUpdateAudit>): MemberUpdateAudit {
  return {
    uploadSessionId: "session-1",
    updateTime: 1,
    memberMatch: MemberAction.found,
    memberAction: MemberAction.updated,
    rowNumber: 1,
    changes: 1,
    ...overrides
  };
}

describe("member bulk load digest", () => {
  it("groups created, updated, skipped and failed members", () => {
    const digest = memberBulkLoadDigest(
      session,
      [
        auditFor({rowNumber: 1, memberAction: MemberAction.created, memberId: "member-elizabeth", fieldChanges: []}),
        auditFor({
          rowNumber: 2,
          memberAction: MemberAction.updated,
          memberId: "member-nicholas",
          fieldChanges: [{fieldName: "email", from: "", to: "n@example.com", resolution: "Updated"}]
        }),
        auditFor({rowNumber: 3, memberAction: MemberAction.skipped, memberId: "member-elizabeth"}),
        auditFor({
          rowNumber: 4,
          memberAction: MemberAction.error,
          member: {firstName: "Pat", lastName: "Lee"} as Member,
          auditErrorMessage: {message: "ValidationError: email is required"}
        })
      ],
      [elizabeth, nicholas],
      "Tim Weston"
    );

    expect(digest.uploadedByName).toEqual("Tim Weston");
    expect(digest.dataFileName).toEqual("ExportAll (4).xlsx");
    expect(digest.created.map(member => member.name)).toEqual(["Elizabeth Shearman"]);
    expect(digest.updated.map(member => member.name)).toEqual(["Nicholas Shearman"]);
    expect(digest.skippedCount).toEqual(1);
    expect(digest.errors[0].errorText).toEqual("email is required");
    expect(memberBulkLoadDigestCountsLabel(digest)).toEqual("1 created, 1 updated, 1 skipped, 1 failed, 0 emailed, 0 removed");
  });

  it("lists new and updated members, each email sent and removed members, but not skipped members", () => {
    expect(summariseFieldChanges([])).toContain("No changes");
    const html = memberBulkLoadDigestHtml(
      memberBulkLoadDigest(
        session,
        [
          auditFor({memberAction: MemberAction.created, memberId: "member-elizabeth"}),
          auditFor({memberAction: MemberAction.skipped, memberId: "member-nicholas"}),
          auditFor({
            memberAction: MemberAction.updated,
            memberId: "member-nicholas",
            fieldChanges: [
              {fieldName: "postcode", from: "CT1 1AA", to: "CT2 2BB", resolution: MemberFieldResolution.HEAD_OFFICE_OVERRIDE},
              {fieldName: "mobileNumber", from: "07700 900000", to: "07700 900001", resolution: MemberFieldResolution.KEPT}
            ]
          })
        ],
        [elizabeth, nicholas],
        "System",
        {
          emailsSent: [
            {subject: "Expired Members Warning", members: [{name: "Sam Warned", membershipNumber: "111", email: "sam@example.com", errorText: null}]},
            {subject: "Expired Membership", members: [{name: "Jo Expired", membershipNumber: "222", email: "jo@example.com", errorText: null}]}
          ],
          removed: [{name: "Jo Expired", membershipNumber: "222", email: "jo@example.com", errorText: null}]
        }
      ),
      "Sunday, 19 April 2026, 9:55:59 am",
      "https://example.org.uk/admin/member-bulk-load"
    );
    expect(html).toContain("Elizabeth Shearman");
    expect(html).toContain("1 created, 1 updated, 1 skipped, 0 failed, 2 emailed, 1 removed");
    expect(html).toContain("Nicholas Shearman (4003068) <span style=\"color:#6c757d;\">· Active</span>");
    expect(html).toContain(">Postcode</span></li>");
    expect(html).not.toContain("Mobile Number");
    expect(html).toContain("Sent &quot;Expired Members Warning&quot;");
    expect(html).toContain("Sam Warned (111)");
    expect(html).toContain("Sent &quot;Expired Membership&quot;");
    expect(html).toContain("Removed from the site");
    expect(html).toContain("Jo Expired (222)");
    expect(html).toContain("Open upload history");
  });

  it("shows each member as active, ignored with the reason, expired or not a group member", () => {
    const now = 1_000;
    expect(memberBulkLoadDigestStatus(elizabeth, now)).toEqual("Active");
    expect(memberBulkLoadDigestStatus({...elizabeth, teamEmailsIgnoredReason: "Membership suspended"}, now)).toEqual("Ignored: Membership suspended");
    expect(memberBulkLoadDigestStatus({...elizabeth, groupMember: false}, now)).toEqual("Not a group member");
    expect(memberBulkLoadDigestStatus({...elizabeth, membershipExpiryDate: 999}, now)).toEqual("Membership expired");
    expect(memberBulkLoadDigestStatus(null, now)).toEqual("");
    const digest = memberBulkLoadDigest(session, [auditFor({memberAction: MemberAction.created, memberId: "member-elizabeth"})],
      [{...elizabeth, teamEmailsIgnoredReason: "Membership suspended"}], "System", undefined, now);
    expect(digest.created[0].status).toEqual("Ignored: Membership suspended");
  });

  it("treats the member-removing email as the expiry email and its follow-on as the warning", () => {
    const config = (overrides: Partial<NotificationConfig>): NotificationConfig => ({
      subject: {text: ""},
      bannerId: null,
      preSendActions: [],
      postSendActions: [],
      defaultMemberSelection: MemberSelection.RECENTLY_ADDED,
      ...overrides
    } as NotificationConfig);
    const ids = expiryNotificationConfigIds([
      config({id: "welcome", templateName: "welcome-to-the-group"}),
      config({id: "expiry", templateName: "anything", postSendActions: [WorkflowAction.BULK_DELETE_GROUP_MEMBER], nextNotificationConfigId: "warning"}),
      config({id: "warning", templateName: "custom-warning"}),
      config({id: "second-warning", templateName: EmailTemplateName.MEMBERSHIP_EXPIRY_WARNING})
    ]);
    expect(ids.expiryIds).toEqual(["expiry"]);
    expect(ids.warningIds).toEqual(["warning", "second-warning"]);
  });

  it("only counts a load as changed when a member was created, updated, emailed, removed or failed", () => {
    const quiet = memberBulkLoadDigest(session, [auditFor({memberAction: MemberAction.skipped, memberId: "member-elizabeth"})], [elizabeth], "System");
    expect(memberBulkLoadDigestHasChanges(quiet)).toBe(false);
    expect(memberBulkLoadDigestHasChanges({...quiet, emailsSent: [{subject: "Welcome", members: [{name: "New Walker", membershipNumber: "333", errorText: null}]}]})).toBe(true);
    expect(memberBulkLoadDigestHasChanges({...quiet, removed: [{name: "Jo Expired", membershipNumber: "222", errorText: null}]})).toBe(true);
  });

  it("puts problems from the load first in the summary and counts them as worth emailing", () => {
    const stopped = memberBulkLoadDigest({...session, auditLog: [{status: "info", message: "Loaded"}, {status: "error", message: "Stopped by a safeguard: too many failed"}]}, [], [], "System");
    expect(stopped.problems).toEqual(["Stopped by a safeguard: too many failed"]);
    expect(memberBulkLoadDigestHasChanges(stopped)).toBe(true);
    const html = memberBulkLoadDigestHtml(stopped, "8 Dec 2026", "https://example.org/history");
    expect(html).toContain("Needs attention");
    expect(html.indexOf("Needs attention")).toBeLessThan(html.indexOf("created"));
  });

  it("includes the scheduled welcome email and the emails it calls alongside the expiry emails", () => {
    const config = (overrides: Partial<NotificationConfig>): NotificationConfig => ({
      subject: {text: ""},
      bannerId: null,
      preSendActions: [],
      postSendActions: [],
      defaultMemberSelection: MemberSelection.RECENTLY_ADDED,
      ...overrides
    } as NotificationConfig);
    const configs = [
      config({id: "welcome", templateName: "welcome-to-the-group", nextNotificationConfigId: "welcome-follow-up"}),
      config({id: "welcome-follow-up", templateName: "follow-up"}),
      config({id: "newsletter", templateName: "newsletter"}),
      config({id: "expiry", templateName: "anything", postSendActions: [WorkflowAction.BULK_DELETE_GROUP_MEMBER]})
    ];
    expect(memberLoadEmailConfigIds(configs, ["welcome"])).toEqual(["welcome", "welcome-follow-up", "expiry"]);
  });
});

describe("fieldChangeDetails", () => {
  it("shows the site value next to the Team Emails value, with blanks named", () => {
    expect(fieldChangeDetails([
      {fieldName: "mobileNumber", from: "07700 900001", to: "07700 900002", resolution: MemberFieldResolution.NOT_OVERWRITTEN},
      {fieldName: "email", from: "", to: "walker@example.org.uk", resolution: MemberFieldResolution.UPDATED}
    ], MemberBulkLoadSource.RAMBLERS_TEAM_EMAILS)).toEqual([
      {fieldLabel: "Mobile Number", siteLabel: "site", siteValue: "07700 900001", incomingLabel: "Team Emails", incomingValue: "07700 900002", resolution: MemberFieldResolution.NOT_OVERWRITTEN},
      {fieldLabel: "Email", siteLabel: "site", siteValue: "(blank)", incomingLabel: "Team Emails", incomingValue: "walker@example.org.uk", resolution: MemberFieldResolution.UPDATED}
    ]);
  });

  it("names Insight Hub for an Insight Hub load", () => {
    expect(fieldChangeDetails([{fieldName: "email", from: "a@example.org.uk", to: "b@example.org.uk", resolution: MemberFieldResolution.UPDATED}], MemberBulkLoadSource.INSIGHT_HUB_XLSX)[0].incomingLabel).toBe("Insight Hub");
  });

  it("shows values the load worked out itself as before and after, not as coming from Head office", () => {
    const details = fieldChangeDetails([
      {fieldName: "mailSubscriptions", from: "subscribed", to: "unsubscribed", resolution: "Head office email marketing consent not given"},
      {fieldName: "groupMember", from: "true", to: "false", resolution: MemberFieldResolution.UPDATED}
    ], MemberBulkLoadSource.RAMBLERS_TEAM_EMAILS);
    expect(details.map(detail => [detail.siteLabel, detail.incomingLabel])).toEqual([["was", "now"], ["was", "now"]]);
  });

  it("returns nothing when there are no field changes", () => {
    expect(fieldChangeDetails(null)).toEqual([]);
  });
});

describe("memberUpdateAuditHasChanges", () => {
  it("is false for an audit with no field changes and no error", () => {
    expect(memberUpdateAuditHasChanges({fieldChanges: []} as MemberUpdateAudit)).toBe(false);
  });

  it("is true when a field differs", () => {
    expect(memberUpdateAuditHasChanges({fieldChanges: [{fieldName: "email", from: "a", to: "b", resolution: MemberFieldResolution.UPDATED}]} as MemberUpdateAudit)).toBe(true);
  });

  it("is true when the save failed", () => {
    expect(memberUpdateAuditHasChanges({fieldChanges: [], auditErrorMessage: {message: "ValidationError"}} as MemberUpdateAudit)).toBe(true);
  });
});
