import { QueryPagination } from "./api-request.model";
import { ApiResponse, Identifiable } from "./api-response.model";
import { MailchimpSubscription } from "./mailchimp.model";
import { EmailAddress, MailIdentifiers, MailSubscription, SendSmtpEmailRequest } from "./mail.model";
import { sortBy } from "../functions/arrays";
import { Contact, HasNgSelectAttributes } from "./ramblers-walks-manager.model";
import { ExtendedGroupEvent } from "./group-event.model";

export enum ProfileUpdateType {
  LOGIN_DETAILS = "login details",
  PERSONAL_DETAILS = "personal details",
  CONTACT_PREFERENCES = "contact preferences",
  PHOTOS_AND_VIDEO = "photos and video"
}

export enum RoutePreferenceAction {
  FAVOURITE = "favourite",
  HIDE = "hide",
  SHOW_ALL = "show-all",
  UNFAVOURITE = "unfavourite"
}

export const EMAIL_SIGNATURE_MAX_LENGTH = 5000;
export const EMAIL_SIGNATURE_NAME_MAX_LENGTH = 100;
export const EMAIL_SIGNATURES_MAX = 20;

export interface EmailSignature {
  id: string;
  name: string;
  markdown: string;
  addToNewEmails: boolean;
}

export interface MemberEmailSignatures {
  signatures: EmailSignature[];
}

export interface MemberRoutePreferences {
  favouriteKeys: string[];
  hiddenKeys: string[];
}

export interface RoutePreferenceChange {
  action: RoutePreferenceAction;
  key: string | null;
}

export interface CachedMemberRoutePreferences {
  preferences: MemberRoutePreferences;
  pending: RoutePreferenceChange[];
}

export enum MemberChangeStamp {
  PROFILE_SETTINGS = "profile-settings",
  PHOTO_VIDEO_OPT_OUT = "photo-video-opt-out"
}

export enum SiteMemberLabel {
  GROUP = "Group Member",
  AREA = "Area Member"
}

export enum MemberAdminSiteUseFilter {
  NEVER_LOGGED_IN = "Never logged in",
  HAS_LOGGED_IN = "Has logged in",
  PROFILE_NOT_CONFIRMED = "Profile not confirmed",
  PROFILE_CONFIRMED = "Profile confirmed"
}

export const MEMBER_ADMIN_SITE_USE_FILTER_GROUP = "Login and profile";

export interface MemberLatestLogin {
  memberId: string | null;
  userName: string | null;
  loginTime: number;
}

export interface MemberLoginAuditSource {
  userName?: string;
  loginTime?: number;
  member?: { memberId?: string };
}

export interface LatestLoginGroup {
  _id: { memberId?: string; userName?: string };
  loginTime: number;
}

export interface MemberLatestLoginApiResponse extends ApiResponse {
  request: any;
  response?: MemberLatestLogin[];
}

export interface HelpInfo {
  monthsInPast: number;
  showHelp: boolean;
}

export interface MemberFilterSelection {
  id: string;
  order?: number;
  member?: Member;
  memberInformation?: string;
  memberName?: string;
  memberQualifier?: string;
  text?: string;
  memberGrouping: string;
  disabled: boolean;
}

export type IdentifiableOrId = Identifiable | string ;


export interface MailchimpSegmentId {
  segmentId: number;
}

export interface EnteredMemberCredentials {
  userName?: string;
  newPassword?: string;
  newPasswordConfirm?: string;
}

export interface MemberCookie {
  memberId: string;
  walkAdmin: boolean;
  volunteerAdmin?: boolean;
  socialAdmin: boolean;
  socialMember: boolean;
  contentAdmin: boolean;
  annualReviewAdmin?: boolean;
  memberAdmin: boolean;
  viewAsMember?: boolean;
  financeAdmin: boolean;
  committee: boolean;
  treasuryAdmin: boolean;
  fileAdmin: boolean;
  firstName: string;
  postcode: string;
  userName: string;
  lastName: string;
  profileSettingsConfirmed: boolean;
}

export interface SessionStatus {
  title: string;
  status?: MemberAction;
}

export interface MailchimpSegmentIds {
  walks?: number;
  socialEvents?: number;
  general?: number;
  directMail?: number;
  expenseApprover?: number;
  expenseTreasurer?: number;
  walkLeader?: number;
  walkCoordinator?: number;
}

export interface MailSettings extends MailIdentifiers {
  subscriptions: MailSubscription[];
  lastSyncedSignature?: string;
  lastSyncedListIds?: number[];
}

export interface FirstAndLastName {
  firstName: string;
  lastName: string;
}

export interface Member extends HasEmailFirstAndLastName, MemberPrivileges, Auditable, Identifiable {
  memberId?: string;
  expiredPassword?: boolean;
  password?: string;
  nameAlias?: string;
  mobileNumber?: string;
  displayName?: string;
  contactId?: string;
  salesforceId?: string;
  salesforceMemberRef?: string;
  salesforceTeamStatus?: string;
  salesforceTeamRelationshipFrom?: number;
  teamEmailsIgnoredReason?: string;
  groupCodes?: string[];
  wellbeingWalker?: boolean;
  walkLeader?: boolean;
  canEmailVolunteers?: boolean;
  canEmailMembers?: boolean;
  canEmailWellbeingWalkers?: boolean;
  canViewMemberData?: boolean;
  canViewVolunteerData?: boolean;
  doNotEmail?: boolean;
  noWalkProgram?: boolean;
  noCampaigning?: boolean;
  noSurveys?: boolean;
  postConsent?: boolean;
  postConsentLastUpdated?: number;
  phoneConsent?: boolean;
  phoneConsentLastUpdated?: number;
  emailConsentWellbeingWalks?: boolean;
  membershipJoinDate?: number;
  membershipEndDate?: number;
  volunteerRoles?: string;
  ramblersVolunteerRoles?: RamblersVolunteerRole[] | null;
  membershipExpiryDate?: number;
  membershipNumber?: string;
  postcode?: string;
  userName?: string;
  mailchimpLists?: {
    walks?: MailchimpSubscription;
    socialEvents?: MailchimpSubscription;
    general?: MailchimpSubscription;
  };
  mail?: MailSettings;
  passwordResetId?: string;
  mailchimpSegmentIds?: MailchimpSegmentIds;
  profileSettingsConfirmed?: boolean;
  routePreferences?: MemberRoutePreferences | null;
  emailSignatures?: EmailSignature[] | null;
  profileSettingsConfirmedAt?: number;
  profileSettingsConfirmedBy?: string;
  jointWith?: string;
  title?: string;
  type?: string;
  memberStatus?: string;
  memberTerm?: MemberTerm;
  landlineTelephone?: string;
  emailMarketingConsent?: boolean;
  emailPermissionLastUpdated?: number;
  emailBlock?: MemberEmailBlock;
  photoVideoOptOut?: boolean;
  photoVideoOptOutLastUpdated?: number;
  photoVideoOptOutLastUpdatedBy?: string;
}

export const HEAD_OFFICE_SENDING_PERMISSION_FIELDS = [
  "canEmailMembers",
  "canEmailVolunteers",
  "canEmailWellbeingWalkers",
  "canViewMemberData",
  "canViewVolunteerData",
] as const satisfies readonly (keyof Member)[];

export const HEAD_OFFICE_SUPPORTER_FIELDS: (keyof Member)[] = [
  "salesforceTeamStatus",
  "groupCodes",
  "salesforceTeamRelationshipFrom",
  "membershipJoinDate",
  "membershipEndDate",
  "volunteerRoles",
  "ramblersVolunteerRoles",
  "wellbeingWalker",
  "walkLeader",
  ...HEAD_OFFICE_SENDING_PERMISSION_FIELDS,
  "doNotEmail",
  "noWalkProgram",
  "noCampaigning",
  "noSurveys",
  "postConsent",
  "postConsentLastUpdated",
  "phoneConsent",
  "phoneConsentLastUpdated",
  "emailConsentWellbeingWalks",
];

export interface MemberEmailBlock {
  reasonCode: string;
  reasonMessage?: string;
  senderEmail?: string;
  blockedAt: number;
  syncedAt: number;
  source?: string;
  salesforceBounceEventKey?: string;
  salesforceBounceStatus?: string;
  salesforceBounceAttempts?: number;
  salesforceBounceLastAttemptAt?: number;
  salesforceBounceError?: string;
}

export interface MemberWithLabel extends Member, HasNgSelectAttributes {
}

export const SYSTEM_MEMBER_ID = "system";
export const MIGRATION_MEMBER_ID = "migration";
export const SYSTEM_MEMBER: Member = {
  id: SYSTEM_MEMBER_ID,
  memberId: SYSTEM_MEMBER_ID,
  firstName: "System",
  lastName: "User",
  displayName: "System User"
};

export interface MemberPrivileges {
  groupMember?: boolean;
  memberAdmin?: boolean;
  viewAsMember?: boolean;
  socialAdmin?: boolean;
  socialMember?: boolean;
  userAdmin?: boolean;
  walkAdmin?: boolean;
  volunteerAdmin?: boolean;
  contentAdmin?: boolean;
  annualReviewAdmin?: boolean;
  financeAdmin?: boolean;
  treasuryAdmin?: boolean;
  fileAdmin?: boolean;
  committee?: boolean;
  walkChangeNotifications?: boolean;
}

export interface StatusMessage {
  status: string;
  message: string;
}

export interface HasEmailFirstAndLastName {
  email?: string;
  firstName: string;
  lastName: string;
}

export interface BulkLoadMemberAndMatch {
  memberMatch: MemberAction;
  memberMatchType: string;
  contact: Contact;
  ramblersMember: RamblersMember;
  member: Member;
  tentative?: boolean;
  selectedMemberIds?: string[];
}

export interface MemberMatchResult {
  member: Member | null;
  memberMatchType: string | null;
}

export interface BulkLoadMemberAndMatchToWalk {
  include: boolean;
  bulkLoadMemberAndMatch: BulkLoadMemberAndMatch;
  event: ExtendedGroupEvent;
  importedWalkLeaderName?: string;
}

export interface RamblersMemberAndContact {
  contact: Contact;
  ramblersMember: RamblersMember;
}

export interface RamblersMember extends HasEmailFirstAndLastName {
  membershipExpiryDate?: string;
  salesforceId?: string;
  salesforceMemberRef?: string;
  salesforceTeamStatus?: string;
  salesforceTeamRelationshipFrom?: string;
  groupCodes?: string[];
  wellbeingWalker?: boolean;
  walkLeader?: boolean;
  canEmailVolunteers?: boolean;
  canEmailMembers?: boolean;
  canEmailWellbeingWalkers?: boolean;
  canViewMemberData?: boolean;
  canViewVolunteerData?: boolean;
  doNotEmail?: boolean;
  noWalkProgram?: boolean;
  noCampaigning?: boolean;
  noSurveys?: boolean;
  postConsent?: boolean;
  postConsentLastUpdated?: string;
  phoneConsent?: boolean;
  phoneConsentLastUpdated?: string;
  emailConsentWellbeingWalks?: boolean;
  membershipJoinDate?: string;
  membershipEndDate?: string;
  volunteerRoles?: string;
  ramblersVolunteerRoles?: RamblersVolunteerRole[] | null;
  membershipNumber: string;
  mobileNumber: string;
  postcode: string;
  memberStatus?: string;
  memberTerm?: MemberTerm;
  jointWith: string;
  title: string;
  type: string;
  landlineTelephone: string;
  emailMarketingConsent: string;
  emailPermissionLastUpdated: string;
}

export interface MemberBulkLoadSessionRow extends MemberBulkLoadAudit {
  sourceLabel: string;
}

export interface MemberBulkLoadAudit extends Auditable {
  files: {
    archive: string;
    data: string;
  };
  source?: string;
  error?: string;
  auditLog: StatusMessage[];
  members?: RamblersMember[];
  memberCount?: number;
  applyStartedAt?: number;
  appliedAt?: number;
  applySummary?: MemberBulkLoadApplySummary;
  membersTrimmedAt?: number;
}

export interface MemberBulkLoadApplySummary {
  total: number;
  created: number;
  updated: number;
  skipped: number;
  failed: number;
}

export interface MemberBulkLoadDateMap {
  [membershipNumber: string]: number;
}

export interface MemberLifecycleStatus {
  memberStatus?: string;
  memberTerm?: string;
}

export enum WriteDataRule {
  CHANGED = "changed",
  NO_OLD_VALUE = "no-old-value",
  TRANSITION_TO_TRUE_NEW_VALUE = "true-new-value"
}

export const WRITE_DATA_RULE_DESCRIPTIONS: Record<WriteDataRule, string> = {
  [WriteDataRule.CHANGED]: "Head Office's value, unless they send nothing",
  [WriteDataRule.NO_OLD_VALUE]: "Our value, unless we don't have a value",
  [WriteDataRule.TRANSITION_TO_TRUE_NEW_VALUE]: "Head Office can only turn it on"
};

export enum WriteDataType {
  DATE = "date",
  STRING = "string",
  BOOLEAN = "boolean",
  ROLE_LIST = "role-list",
}

export enum MemberTerm {
  LIFE = "life",
  ANNUAL = "annual"
}

export enum InsightHubMemberStatus {
  ACTIVE = "active",
  PAYMENT_PENDING = "payment pending"
}

export enum InsightHubTeamStatus {
  MEMBER = "member",
  AFFILIATED = "affiliated"
}

export const VOLUNTEER_TEAM_STATUS = "volunteer";
export const TEAM_STATUS_PRECEDENCE: string[] = [InsightHubTeamStatus.MEMBER, InsightHubTeamStatus.AFFILIATED, VOLUNTEER_TEAM_STATUS];

export interface MemberBulkLoadProgress {
  completed: number;
  total: number;
  failed: number;
  auditsFailed: number;
}

export interface MemberAuditFieldChange {
  fieldName: string;
  from: string;
  to: string;
  resolution: string;
}

export enum MemberFieldResolution {
  HEAD_OFFICE_OVERRIDE = "Head Office override",
  KEPT = "Kept (admin policy)",
  UPDATED = "Updated",
  NOT_OVERWRITTEN = "Not overwritten"
}

export interface MemberAuditFieldChangeDetail {
  fieldLabel: string;
  siteLabel: string;
  siteValue: string;
  incomingLabel: string;
  incomingValue: string;
  resolution: string;
}

export const UNAPPLIED_FIELD_RESOLUTIONS: string[] = [MemberFieldResolution.KEPT, MemberFieldResolution.NOT_OVERWRITTEN];

export interface UpdateAudit {
  fieldsChanged: number;
  fieldsSkipped: number;
  fieldChanges: MemberAuditFieldChange[];
}

export interface MemberUpdateAudit extends Auditable {
  uploadSessionId: string;
  updateTime: number;
  memberMatch: MemberAction;
  memberAction: MemberAction;
  rowNumber: number;
  combinedRowNumbers?: number[];
  changes: number;
  fieldChanges?: MemberAuditFieldChange[];
  memberId?: string;
  member?: Member;
  auditErrorMessage?: object;
}

export interface MemberUpdateAuditRow extends MemberUpdateAudit {
  memberName: string;
  searchableText: string;
}

export interface MemberBulkLoadUploadedRow extends RamblersMember {
  rowNumber: number;
  memberAction: MemberAction | null;
  searchableText: string;
}

export interface MemberBulkLoadDigestMember {
  name: string;
  membershipNumber: string;
  email?: string;
  errorText: string | null;
  changedFields?: string;
  status?: string;
}

export interface MemberBulkLoadDigestEmailGroup {
  subject: string;
  members: MemberBulkLoadDigestMember[];
}

export interface MemberBulkLoadDigestEmailSends {
  emailsSent: MemberBulkLoadDigestEmailGroup[];
  removed: MemberBulkLoadDigestMember[];
}

export interface MemberBulkLoadExpiryConfigIds {
  warningIds: string[];
  expiryIds: string[];
}

export interface MemberBulkLoadDigest extends MemberBulkLoadDigestEmailSends {
  sessionId: string;
  uploadedOn: number;
  uploadedByName: string;
  dataFileName: string;
  created: MemberBulkLoadDigestMember[];
  updated: MemberBulkLoadDigestMember[];
  errors: MemberBulkLoadDigestMember[];
  skippedCount: number;
  totalAudits: number;
  problems: string[];
}

export interface MemberBulkLoadDigestPreview {
  digest: MemberBulkLoadDigest;
  subject: string;
  htmlContent: string;
  recipients: EmailAddress[];
  problem: string | null;
}

export interface MemberBulkLoadDigestSendOutcome {
  sent: boolean;
  recipients: EmailAddress[];
  problem: string | null;
}

export interface MemberBulkLoadDigestEmail {
  request: SendSmtpEmailRequest | null;
  defaultRecipients: EmailAddress[];
  problem: string | null;
}

export interface MemberBulkLoadDigestSendRequest {
  recipients: EmailAddress[];
}

export interface MemberBulkLoadDigestSendResult {
  sent: boolean;
  recipientCount: number;
  recipients: string[];
}

export enum MemberAction {
  matched = "matched",
  found = "found",
  notFound = "not-found",
  created = "created",
  complete = "complete",
  summary = "summary",
  success = "success",
  info = "info",
  updated = "updated",
  error = "error",
  skipped = "skipped"
}

export interface MemberAuthAudit extends Identifiable {
  userName: string;
  loginTime: number;
  loginResponse: LoginResponse;
  member: MemberCookie;
}

export interface Auditable extends Identifiable {
  createdDate?: number;
  createdBy?: string;
  updatedDate?: number;
  updatedBy?: string;
}

export interface LoginResponse {
  userName?: string;
  member?: MemberCookie | Member;
  alertMessage?: string;
  showResetPassword?: boolean;
  memberLoggedIn?: boolean;
  siteUnreachable?: boolean;
}

export interface MemberApiResponse extends ApiResponse {
  request: any;
  response?: Member | Member[];
  pagination?: QueryPagination;
}

export interface MemberAuthAuditApiResponse extends ApiResponse {
  request: any;
  response?: MemberAuthAudit | MemberAuthAudit[];
}

export interface MemberUpdateAuditApiResponse extends ApiResponse {
  request: any;
  response?: MemberUpdateAudit | MemberUpdateAudit[];
}

export interface MemberBulkLoadAuditApiResponse extends ApiResponse {
  request: any;
  response?: MemberBulkLoadAudit | MemberBulkLoadAudit[];
}

export interface DeleteDocumentsRequest {
  ids: string[];
}

export interface DeletedMember {
  deletedAt: number;
  deletedBy: string;
  memberId: string;
  membershipNumber: string;
  firstName?: string;
  lastName?: string;
  displayName?: string;
  email?: string;
  mobileNumber?: string;
  postcode?: string;
  userName?: string;
  contactId?: string;
  salesforceId?: string;
  salesforceMemberRef?: string;
  brevoContactId?: number | string;
  membershipExpiryDate?: number;
  createdDate?: number;
}

export interface DeletedMemberApiResponse extends ApiResponse {
  request: any;
  response?: DeletedMember | DeletedMember[];
}

export interface DisplayMember {
    memberId: string;
    name: string;
    displayName: string;
    contactId: string;
    firstName: string;
    lastName: string;
    membershipNumber: string;
}

export const SORT_BY_NAME = sortBy("order", "member.lastName", "member.firstName");

export const NONE = "(none)";

export const NO_CHANGES_OR_DIFFERENCES = "No changes or differences found";

export const WALK_LEADER_VOLUNTEER_ROLE = "Walk Leader";

export enum WalkLeaderSource {
  HEAD_OFFICE = "head-office",
  WALKS_PROGRAMME = "walks-programme"
}

export interface RamblersVolunteerRole {
  roleName: string;
  displayName?: string | null;
  startDate?: number | null;
}
