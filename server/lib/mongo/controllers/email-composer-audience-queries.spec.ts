import expect from "expect";
import sift from "sift";
import { values } from "es-toolkit/compat";
import { DateTime } from "luxon";
import { audienceQuery, filterSelectionQueries, listSubscriberQuery, memberSelectionQuery, sendableQuery, sendBlockReasonQuery } from "./email-composer-audience-queries";
import { memberSelectionWindow } from "../../../../projects/ngx-ramblers/src/app/functions/email-composer-audience";
import { memberSendBlockReason } from "../../../../projects/ngx-ramblers/src/app/functions/member-send-eligibility";
import { MemberSelection, WorkflowAction } from "../../../../projects/ngx-ramblers/src/app/models/mail.model";
import { ComposerAudienceDefinition, ComposerAudienceScope, MemberSendBlockReason, MemberSendRules, RecipientMode } from "../../../../projects/ngx-ramblers/src/app/models/email-composer.model";
import { Member, MemberTerm, WalkLeaderSource } from "../../../../projects/ngx-ramblers/src/app/models/member.model";
import { NO_DATE_FILTER } from "../../../../projects/ngx-ramblers/src/app/models/search.model";

const today = DateTime.fromISO("2026-11-21T00:00:00", {zone: "Europe/London"});
const window = memberSelectionWindow(today, 1, "months");
const allTime = memberSelectionWindow(today, 0, NO_DATE_FILTER);
const recent = today.minus({days: 3}).toMillis();
const old = today.minus({months: 8}).toMillis();
const bulkLoadDateMap = {"M1": old, "M2": recent, "M3": recent};

function id(index: number): string {
  return `64b0000000000000000000${String(index).padStart(2, "0")}`;
}

function fixture(index: number, overrides: Partial<Member>): Member & {_id: string} {
  return {_id: id(index), id: id(index), firstName: `F${index}`, lastName: "Walker", email: `m${index}@example.com`, groupMember: true, mail: {subscriptions: [{id: 3, subscribed: true}]}, ...overrides} as Member & {_id: string};
}

const members = [
  fixture(1, {createdDate: recent, profileSettingsConfirmed: true}),
  fixture(2, {createdDate: recent, emailBlock: {reasonCode: "hardBounce"} as any}),
  fixture(3, {createdDate: recent, emailMarketingConsent: false, doNotEmail: true}),
  fixture(4, {createdDate: recent, groupMember: false}),
  fixture(5, {createdDate: recent, email: ""}),
  fixture(6, {createdDate: old, mail: {subscriptions: [{id: 3, subscribed: false, unsubscribedAt: old}, {id: 4, subscribed: true}]} as any}),
  fixture(7, {createdDate: old, mail: {subscriptions: [{id: 3, subscribed: false, unsubscribedAt: old}]} as any}),
  fixture(8, {createdDate: old, updatedDate: old, membershipExpiryDate: today.minus({months: 3}).toMillis(), memberStatus: "Lapsed"}),
  fixture(9, {createdDate: old, membershipExpiryDate: today.minus({months: 3}).toMillis(), memberTerm: MemberTerm.LIFE, walkLeader: true}),
  fixture(10, {createdDate: old, membershipExpiryDate: today.minus({months: 3}).toMillis(), memberStatus: "Payment Pending", ramblersVolunteerRoles: [{roleName: "walk leader"}]}),
  fixture(11, {createdDate: old, membershipNumber: "M1", displayName: "Fred W"}),
  fixture(12, {createdDate: recent, membershipNumber: "M2"}),
  fixture(13, {createdDate: old, membershipNumber: "M3", mail: {subscriptions: []} as any})
];

const context = {bulkLoadDateMap, lastLoginTimes: {[id(1)]: recent, [id(6)]: old, [id(8)]: old}, walkLeaders: null, noHeadOfficeEmailMembershipNumbers: null};

function matching(query: object): number[] {
  return members.filter(sift(query as any)).map(item => Number(item.id.slice(-2)));
}

const strictRules = {respectEmailBlocks: true, respectDoNotEmail: true, respectHeadOfficeConsent: true, referenceListId: null};

describe("email composer audience queries", () => {
  it("find recently added, expired and bulk load members", () => {
    expect(matching(memberSelectionQuery(MemberSelection.RECENTLY_ADDED, window, context))).toEqual([1, 2, 3, 5, 12]);
    expect(matching(memberSelectionQuery(MemberSelection.RECENTLY_ADDED, allTime, context))).toEqual([1, 2, 3, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
    expect(matching(memberSelectionQuery(MemberSelection.EXPIRED_MEMBERS, window, context))).toEqual([8]);
    expect(matching(memberSelectionQuery(MemberSelection.EXPIRED_MEMBERS, allTime, context))).toEqual([8]);
    expect(matching(memberSelectionQuery(MemberSelection.MISSING_FROM_BULK_LOAD_MEMBERS, window, context))).toEqual([11]);
    expect(matching(memberSelectionQuery(MemberSelection.MISSING_FROM_BULK_LOAD_MEMBERS, allTime, context))).toEqual([11, 12, 13]);
    expect(matching(memberSelectionQuery(MemberSelection.ADDED_IN_LAST_BULK_LOAD_MEMBERS, window, context))).toEqual([12]);
    expect(matching(memberSelectionQuery(MemberSelection.ADDED_IN_LAST_BULK_LOAD_MEMBERS, window, {...context, bulkLoadDateMap: {}}))).toEqual([]);
  });

  it("find members who opted out of Head office email but are still on a mailing list, and members on no list", () => {
    expect(matching(memberSelectionQuery(MemberSelection.OPTED_OUT_ON_MAILING_LIST, window, context))).toEqual([3]);
    expect(matching(memberSelectionQuery(MemberSelection.NOT_ON_ANY_MAILING_LIST, window, context))).toEqual([7, 13]);
  });

  it("find walk leaders from the Head office walk leader flag or a Walk Leader volunteer role in Salesforce mode", () => {
    const walkLeaders = {source: WalkLeaderSource.HEAD_OFFICE, ids: [id(1)]};
    expect(matching(memberSelectionQuery(MemberSelection.WALK_LEADERS, window, {...context, walkLeaders}))).toEqual([9, 10]);
  });

  it("find walk leaders from the walks programme by member id or display name otherwise", () => {
    const walkLeaders = {source: WalkLeaderSource.WALKS_PROGRAMME, ids: [id(1), id(4), "Fred W", "not-a-member"]};
    expect(matching(memberSelectionQuery(MemberSelection.WALK_LEADERS, window, {...context, walkLeaders}))).toEqual([1, 11]);
    expect(matching(memberSelectionQuery(MemberSelection.WALK_LEADERS, window, {...context, walkLeaders: {source: WalkLeaderSource.WALKS_PROGRAMME, ids: []}}))).toEqual([]);
    expect(matching(memberSelectionQuery(MemberSelection.WALK_LEADERS, window, context))).toEqual([]);
  });

  it("find group members whose latest Head office record has no email address", () => {
    const noHeadOfficeEmailMembershipNumbers = ["M1", "M3", "M9"];
    expect(matching(memberSelectionQuery(MemberSelection.NO_HEAD_OFFICE_EMAIL, window, {...context, noHeadOfficeEmailMembershipNumbers}))).toEqual([11, 13]);
    expect(matching(memberSelectionQuery(MemberSelection.NO_HEAD_OFFICE_EMAIL, window, {...context, noHeadOfficeEmailMembershipNumbers: []}))).toEqual([]);
    expect(matching(memberSelectionQuery(MemberSelection.NO_HEAD_OFFICE_EMAIL, window, context))).toEqual([]);
    expect(matching(audienceQuery({scope: ComposerAudienceScope.MEMBER_FILTER, recipientMode: RecipientMode.SELECTED_MEMBERS, preFilterKey: MemberSelection.NO_HEAD_OFFICE_EMAIL}, window, {...context, noHeadOfficeEmailMembershipNumbers}))).toEqual([11, 13]);
  });

  it("find members by login history and profile confirmation", () => {
    expect(matching(memberSelectionQuery(MemberSelection.NEVER_LOGGED_IN, window, context))).toEqual([2, 3, 5, 7, 9, 10, 11, 12, 13]);
    expect(matching(memberSelectionQuery(MemberSelection.NEVER_LOGGED_IN, window, {...context, lastLoginTimes: null}))).toEqual([]);
    expect(matching(memberSelectionQuery(MemberSelection.NOT_LOGGED_IN_RECENTLY, window, context))).toEqual([6, 8]);
    expect(matching(memberSelectionQuery(MemberSelection.NOT_LOGGED_IN_RECENTLY, allTime, context))).toEqual([1, 6, 8]);
    expect(matching(memberSelectionQuery(MemberSelection.PROFILE_NOT_CONFIRMED, window, context))).toEqual([2, 3, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
  });

  it("find group members with an email address who are subscribed to a list", () => {
    expect(matching(listSubscriberQuery(3))).toEqual([1, 2, 3, 8, 9, 10, 11, 12]);
    expect(matching(listSubscriberQuery(4))).toEqual([6]);
    expect(matching(listSubscriberQuery(5))).toEqual([]);
  });

  it("give each person the same reason they cannot be emailed as the rules the send uses", () => {
    [null, 3, 4].flatMap(referenceListId => [
      {respectEmailBlocks: true, respectDoNotEmail: true, respectHeadOfficeConsent: true, referenceListId},
      {respectEmailBlocks: true, respectDoNotEmail: true, respectHeadOfficeConsent: false, referenceListId},
      {respectEmailBlocks: true, respectDoNotEmail: false, respectHeadOfficeConsent: true, referenceListId},
      {respectEmailBlocks: false, respectDoNotEmail: true, respectHeadOfficeConsent: true, referenceListId},
      {respectEmailBlocks: false, respectDoNotEmail: false, respectHeadOfficeConsent: true, referenceListId}
    ]).forEach(rules => values(MemberSendBlockReason).forEach(reason => {
      expect(matching(sendBlockReasonQuery(reason, rules)))
        .toEqual(members.filter(item => memberSendBlockReason(item, rules) === reason).map(item => Number(item.id.slice(-2))));
    }));
  });

  it("never treat a member Head office says is suspended, lapsed or not in the group as sendable, and give the same reason the send gives", () => {
    const people = [fixture(1, {}), fixture(2, {teamEmailsIgnoredReason: "Membership suspended"}), fixture(3, {teamEmailsIgnoredReason: "Membership suspended", doNotEmail: true, emailBlock: {reasonCode: "hardBounce"}} as Partial<Member>), fixture(4, {doNotEmail: true})];
    const ids = (query: object) => people.filter(sift(query as any)).map(item => Number(item.id.slice(-2)));
    const noRules: MemberSendRules = {respectEmailBlocks: false, respectDoNotEmail: false, respectHeadOfficeConsent: false, referenceListId: null};
    expect(ids(sendableQuery(strictRules))).toEqual([1]);
    expect(ids(sendableQuery(noRules))).toEqual([1, 4]);
    [strictRules, noRules].forEach(rules => values(MemberSendBlockReason).forEach(reason => {
      expect(ids(sendBlockReasonQuery(reason, rules))).toEqual(people.filter(item => memberSendBlockReason(item, rules) === reason).map(item => Number(item.id.slice(-2))));
    }));
  });

  it("leave members without Head office marketing consent out of an audience, and never send to anyone marked Do Not Email", () => {
    const people = [fixture(1, {emailMarketingConsent: false}), fixture(2, {emailMarketingConsent: false, doNotEmail: true}), fixture(3, {})];
    const ids = (query: object) => people.filter(sift(query as any)).map(item => Number(item.id.slice(-2)));
    expect(ids(sendableQuery(strictRules))).toEqual([3]);
    expect(ids(sendableQuery({...strictRules, respectHeadOfficeConsent: false}))).toEqual([1, 3]);
    expect(ids(sendBlockReasonQuery(MemberSendBlockReason.NO_MARKETING_CONSENT, strictRules))).toEqual([1]);
  });

  it("build each kind of audience", () => {
    const audience = (shape: Partial<ComposerAudienceDefinition>) => matching(audienceQuery({scope: ComposerAudienceScope.EVERYONE, recipientMode: RecipientMode.SELECTED_MEMBERS, ...shape}, window, context));
    expect(audience({})).toEqual([1, 2, 3, 6, 7, 8, 9, 10, 11, 12, 13]);
    expect(audience({scope: ComposerAudienceScope.MAILING_LIST, listId: 3})).toEqual([1, 2, 3, 8, 9, 10, 11, 12]);
    expect(audience({scope: ComposerAudienceScope.MEMBER_FILTER, preFilterKey: MemberSelection.RECENTLY_ADDED})).toEqual([1, 2, 3, 12]);
    expect(audience({scope: ComposerAudienceScope.MEMBER_FILTER, narrowListId: 4})).toEqual([6]);
    expect(audience({scope: ComposerAudienceScope.NAMED_MEMBERS, memberIds: [id(4), id(5), "not-an-id"]})).toEqual([4, 5]);
    expect(audience({memberIds: [id(4), id(5)], excludedMemberIds: [id(1)]})).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
  });

  it("select members for a filter, applying the send rules unless the email removes or disables its recipients", () => {
    const selection = (preFilterKey: MemberSelection | null, settings: object | null, narrowListId: number | null = null) => {
      const queries = filterSelectionQueries({recipientMode: RecipientMode.SELECTED_MEMBERS, preFilterKey, narrowListId}, settings, strictRules, window, context);
      return {candidates: matching(queries.candidates), available: matching(queries.available), matching: matching(queries.matching)};
    };
    expect(selection(MemberSelection.RECENTLY_ADDED, null)).toEqual({candidates: [1, 2, 3, 5, 6, 7, 8, 9, 10, 11, 12, 13], available: [1, 6, 8, 9, 10, 11, 12, 13], matching: [1, 12]});
    expect(selection(MemberSelection.RECENTLY_ADDED, {postSendActions: [WorkflowAction.DISABLE_GROUP_MEMBER]}).matching).toEqual([1, 2, 3, 5, 12]);
    expect(selection(MemberSelection.MISSING_FROM_BULK_LOAD_MEMBERS, null).matching).toEqual([11]);
    expect(selection(null, null, 3)).toEqual({candidates: [1, 2, 3, 8, 9, 10, 11, 12], available: [1, 8, 9, 10, 11, 12], matching: [1, 8, 9, 10, 11, 12]});
  });
});
