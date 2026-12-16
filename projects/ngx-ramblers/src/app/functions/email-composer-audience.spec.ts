import { describe, expect, it } from "vitest";
import { DateTime } from "luxon";
import { applicableMemberFilters, audienceRow, deliverabilityOptional, memberSelectionWindow, priorSendExclusionApplies, workflowRemovesRecipients } from "./email-composer-audience";
import { Member } from "../models/member.model";
import { MemberSelection, WorkflowAction } from "../models/mail.model";
import { DateRangeUnit, NO_DATE_FILTER } from "../models/search.model";
import { MemberSendBlockReason, RECIPIENT_PRE_FILTERS } from "../models/email-composer.model";
import { membershipNumbersWithoutEmail } from "./member-head-office-email";

const today = DateTime.fromISO("2026-11-21T00:00:00", {zone: "Europe/London"});

describe("email-composer-audience", () => {
  it("works out the selection window from the notification settings", () => {
    expect(memberSelectionWindow(today, 1, DateRangeUnit.MONTHS).windowStart).toBe(today.minus({months: 1}).toMillis());
    expect(memberSelectionWindow(today, 3, NO_DATE_FILTER).noDateFilter).toBe(true);
  });

  it("describes one person in an audience with the reason they cannot be emailed", () => {
    const member = {id: "cat", firstName: "Cat", lastName: "Moor", email: "cat@example.com", doNotEmail: true} as Member;
    expect(audienceRow(member, {respectEmailBlocks: true, respectDoNotEmail: true, respectHeadOfficeConsent: true, referenceListId: null}))
      .toEqual({memberId: "cat", name: "Cat Moor", email: "cat@example.com", unavailableReason: MemberSendBlockReason.DO_NOT_EMAIL});
  });

  it("offers only the email type's own member filter unless the sender may choose one", () => {
    expect(applicableMemberFilters({defaultMemberSelection: MemberSelection.RECENTLY_ADDED}).map(filter => filter.key)).toEqual([MemberSelection.RECENTLY_ADDED]);
    expect(applicableMemberFilters({defaultMemberSelection: MemberSelection.MAILING_LIST})).toEqual([]);
    expect(applicableMemberFilters({defaultMemberSelection: MemberSelection.MAILING_LIST, senderChoosesMemberFilter: true})).toEqual(RECIPIENT_PRE_FILTERS);
    expect(applicableMemberFilters({defaultMemberSelection: MemberSelection.RECENTLY_ADDED, senderChoosesMemberFilter: true}).map(filter => filter.key)).toContain(MemberSelection.NO_HEAD_OFFICE_EMAIL);
    expect(applicableMemberFilters(null)).toEqual(RECIPIENT_PRE_FILTERS);
  });

  it("finds membership numbers whose Head office record has no email address", () => {
    expect(membershipNumbersWithoutEmail([
      {membershipNumber: "M1", email: "alex.reed@example.com"},
      {membershipNumber: "M2", email: "  "},
      {membershipNumber: "M3"},
      {membershipNumber: "", email: null}
    ])).toEqual(["M2", "M3"]);
    expect(membershipNumbersWithoutEmail(null)).toEqual([]);
  });

  it("treats delete and disable workflows as reaching members who cannot be emailed", () => {
    expect(workflowRemovesRecipients({postSendActions: [WorkflowAction.DISABLE_GROUP_MEMBER]})).toBe(true);
    expect(workflowRemovesRecipients({postSendActions: []})).toBe(false);
    expect(deliverabilityOptional(null, MemberSelection.MISSING_FROM_BULK_LOAD_MEMBERS)).toBe(true);
    expect(deliverabilityOptional(null, MemberSelection.RECENTLY_ADDED)).toBe(false);
  });

  it("leaves out people already sent an email only when its own filter is chosen", () => {
    const settings = {defaultMemberSelection: MemberSelection.RECENTLY_ADDED};
    expect(priorSendExclusionApplies(settings, MemberSelection.RECENTLY_ADDED)).toBe(true);
    expect(priorSendExclusionApplies(settings, MemberSelection.EXPIRED_MEMBERS)).toBe(false);
    expect(priorSendExclusionApplies(settings, null)).toBe(false);
  });
});
