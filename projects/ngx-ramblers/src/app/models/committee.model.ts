import { AccessLevel } from "./member-resource.model";
import { map } from "es-toolkit/compat";
import { addressOnDomain, emailDomain, emailListed, emailLocalPart, fitEmailLocalPart, normaliseEmail, toDotCase, toKebabCase, validEmailLocalPart } from "../functions/strings";
import { DateRangeUnit } from "./search.model";
import { ApiResponse, Identifiable } from "./api-response.model";
import { FileNameData } from "./aws-object.model";
import { DateValue } from "./date.model";
import { NotificationConfig } from "./mail.model";
import { Member } from "./member.model";
import { Link } from "./page.model";
import { Media } from "./ramblers-walks-manager.model";
import { VideoMeetingInviteRecipient, VideoMeetingRsvp } from "./video-meeting.model";
import { Venue } from "./event-venue.model";
import { ProgrammeOverviewStatus, WalkProgrammeSummaryRow } from "./walk-programme.model";

export interface GroupEventType {
  eventType: string;
  area: string;
  description: string;
}
export const DEFAULT_COST_PER_MILE = 0.55;

export const uploadGroupEventType: GroupEventType = {
  area: "upload",
  eventType: "Upload Date",
  description: "Upload Date"
};

export const GroupEventTypes: { [image: string]: GroupEventType } = {
  WALK: {
    area: "walks",
    eventType: "walk",
    description: "Walk"
  },
  SOCIAL: {
    area: "social",
    eventType: "socialEvent",
    description: "Social Event"
  },
  COMMITTEE: {
    area: "committee",
    eventType: "AGM & Committee",
    description: "Committee Event"
  }
};

export function groupEventTypeFor(item: string): GroupEventType {
  return map(GroupEventTypes, (item) => item).find((eventType: GroupEventType) => eventType.description === item || eventType.area === item || eventType.eventType === item);
}

export interface CommitteeFile extends Identifiable {
  eventDate?: number;
  createdDate?: number;
  postcode?: string;
  fileType: string;
  fileNameData?: FileNameData;
  document?: CommitteeDocument;
  meeting?: CommitteeFileMeeting;
  emailedAccessVersion?: number;
}

export enum CommitteeMeetingFormat {
  IN_PERSON = "in-person",
  ONLINE = "online",
  HYBRID = "hybrid"
}

export interface CommitteeFileMeeting {
  format: CommitteeMeetingFormat;
  room?: string;
  location?: string;
  venue?: Venue;
  title?: string;
  inviteNote?: string;
  durationMinutes?: number;
  invited?: boolean;
  invitedMemberIds?: string[];
  invitedRecipients?: VideoMeetingInviteRecipient[];
  invitedListId?: number;
  useCommitteeRoleAddresses?: boolean;
  rsvps?: VideoMeetingRsvp[];
  organiserEmail?: string;
  organiserName?: string;
  createdBy?: string;
  createdByName?: string;
  minutesEmailedAt?: number;
  startedAt?: number;
  endedAt?: number;
  committeePagePath?: string;
  minutesSummaryPending?: boolean;
}

export function meetingIsOnline(format: CommitteeMeetingFormat): boolean {
  return format === CommitteeMeetingFormat.ONLINE || format === CommitteeMeetingFormat.HYBRID;
}

export function meetingHasVenue(format: CommitteeMeetingFormat): boolean {
  return format === CommitteeMeetingFormat.IN_PERSON || format === CommitteeMeetingFormat.HYBRID;
}

export interface CommitteeDocument {
  title?: string;
  markdown?: string;
  templateId?: string;
  imageHeight?: number;
  layout?: CommitteeDocumentLayout;
}

export enum CommitteeDocumentLayout {
  A4_PORTRAIT = "a4-portrait",
  A5_PORTRAIT = "a5-portrait",
  A5_BOOKLET = "a5-booklet"
}

export const COMMITTEE_DOCUMENT_LAYOUTS = [
  {value: CommitteeDocumentLayout.A4_PORTRAIT, label: "A4 pages"},
  {value: CommitteeDocumentLayout.A5_PORTRAIT, label: "A5 pages"},
  {value: CommitteeDocumentLayout.A5_BOOKLET, label: "A5 booklet (two-up on A4)"}
];

export function committeeDocumentPageSize(layout: CommitteeDocumentLayout | string | null): string {
  if (layout === CommitteeDocumentLayout.A5_PORTRAIT) {
    return "A5";
  } else if (layout === CommitteeDocumentLayout.A5_BOOKLET) {
    return "A4 landscape";
  } else {
    return "A4";
  }
}

export interface DocumentExportRequest {
  title: string;
  markdown: string;
  imageHeight?: number;
  layout?: CommitteeDocumentLayout | null;
}

export enum CommitteeFileKind {
  ATTACHMENT = "attachment",
  COMPOSED = "composed"
}

export enum CommitteeDocumentEditMode {
  EDIT = "edit",
  PREVIEW = "preview"
}

export enum CommitteeFileEmailAction {
  MEETING_INVITE = "meeting-invite",
  WRITE_EMAIL = "write-email"
}

export enum CommitteeMemberTab {
  ROLE_DETAILS = "Role Details",
  OUTBOUND_EMAIL = "Outbound Email",
  INBOUND_FORWARDING = "Inbound Forwarding",
  CONTACT_US = "Contact Us",
  EMAIL_LOGS = "Email Logs"
}

export enum CommitteeSettingsTab {
  COMMITTEE_MEMBERS = "committee-members",
  EMAIL_LOGS = "email-logs",
  FILE_TYPES = "file-types",
  DOCUMENTS_PAGE = "documents-page",
  MEETING_FREQUENCY = "meeting-frequency",
  EXPENSES = "expenses"
}

export const LEGACY_COMMITTEE_CONFIGURATION_TAB = "configuration";


export interface DocumentConversionResponse {
  markdown: string;
  suggestedTitle?: string;
}

export interface DocumentConversionApiResponse extends ApiResponse {
  request: any;
  response?: DocumentConversionResponse;
}

export interface CommitteeFileApiResponse extends ApiResponse {
  request: any;
  response?: CommitteeFile[] | CommitteeFile;
}

export interface GroupEventSummary extends Identifiable {
  gridReference?: string;
  mapUrl?: string;
  ramblersEventType?: string;
  image?: string;
  media?: Media[];
  selectedMediaIndex?: number;
  slug: string;
  selected: boolean;
  eventType: GroupEventType;
  eventDate: number;
  eventTime?: string;
  eventEndTime?: string;
  distance?: string;
  grade?: string;
  ascent?: string;
  shape?: string;
  eventUrl?: string;
  location: string;
  postcode: string;
  title: string;
  description: string;
  contactName: string;
  contactPhone?: string;
  contactEmail: string;
  contactHref?: string;
  newSinceLastNewsletter?: boolean;
  programmeStatus?: ProgrammeOverviewStatus;
  programmeRow?: WalkProgrammeSummaryRow;
  deleted?: boolean;
}

interface NotificationImage {
  src: string;
  alt: string;
  link: Link;
}

export interface NotificationItem extends Identifiable {
  callToAction: Link;
  text: string;
  subject: string;
  image: NotificationImage;
}

export enum RoleType {
  COMMITTEE_MEMBER = "COMMITTEE_MEMBER",
  GROUP_MEMBER = "GROUP_MEMBER",
  SYSTEM_ROLE = "SYSTEM_ROLE"
}

export const ROLE_TYPE_LABEL: Record<RoleType, string> = {
  [RoleType.COMMITTEE_MEMBER]: "Committee Member",
  [RoleType.GROUP_MEMBER]: "Group Member",
  [RoleType.SYSTEM_ROLE]: "System Role"
};

export function roleTypeLabel(roleType: RoleType | string | null | undefined): string {
  if (!roleType) {
    return "";
  } else {
    return ROLE_TYPE_LABEL[roleType as RoleType] || String(roleType);
  }
}

export enum BuiltInRole {
  WALKS_CO_ORDINATOR = "WALKS_CO_ORDINATOR",
  SOCIAL_CO_ORDINATOR = "SOCIAL_CO_ORDINATOR",
  TREASURER = "TREASURER",
  CONTACT_US = "CONTACT_US"
}

export const BUILT_IN_ROLE_LABEL: Record<BuiltInRole, string> = {
  [BuiltInRole.WALKS_CO_ORDINATOR]: "Walks Co-ordinator",
  [BuiltInRole.SOCIAL_CO_ORDINATOR]: "Social Co-ordinator",
  [BuiltInRole.TREASURER]: "Treasurer",
  [BuiltInRole.CONTACT_US]: "Contact Us"
};

export interface BuiltInRoleOption {
  value: BuiltInRole;
  label: string;
}

export function roleHasBuiltInRole(role: Pick<CommitteeMember, "builtInRoleMappings"> | null | undefined, builtInRole: BuiltInRole): boolean {
  return (role?.builtInRoleMappings ?? []).includes(builtInRole);
}

export function builtInRoleLabel(role: BuiltInRole | string | null | undefined): string {
  if (!role) {
    return "";
  } else {
    return BUILT_IN_ROLE_LABEL[role as BuiltInRole] || String(role);
  }
}

export const CONTACT_US_TYPE = "contact-us";
export const WEBPAGE_EDITOR_TYPE = "webpage-editor";
export const WEBPAGE_EDITOR_DESCRIPTION = "Webpage Editor";
export const CONTACT_US_LABEL = "Contact Us";

export enum ForwardEmailTarget {
  MEMBER_EMAIL = "MEMBER_EMAIL",
  ROLE_EMAIL = "ROLE_EMAIL",
  CUSTOM = "CUSTOM",
  MULTIPLE = "MULTIPLE",
  CATCHALL = "CATCHALL",
  NONE = "NONE"
}

export enum EmailDerivation {
  ROLE = "ROLE",
  FULL_NAME = "FULL_NAME"
}

export interface InboxRoleRecipient {
  memberId: string | null;
  email: string | null;
  notify: boolean;
}

export interface ContactUsRouting {
  customAddressConnected: boolean;
  roleEmailOnSiteDomain: boolean;
}

export interface CommitteeMember {
  description: string;
  email: string;
  fullName: string;
  memberId?: string;
  nameAndDescription?: string;
  type: string;
  vacant?: boolean;
  roleType: RoleType;
  builtInRoleMappings?: BuiltInRole[];
  emailDerivation?: EmailDerivation;
  additionalEmails?: string[];
  removedEmails?: string[];
  forwardEmailTarget?: ForwardEmailTarget;
  forwardEmailCustom?: string;
  forwardEmailRecipients?: string[];
  contactUsLabel?: string;
  contactUsTarget?: ForwardEmailTarget;
  contactUsCustom?: string;
  contactUsRecipients?: string[];
  inboxMessageNotifications?: boolean;
  inboxNotificationEmail?: string;
  inboxRecipients?: InboxRoleRecipient[];
  inboxRecipientsFromRoleType?: string;
  inboxVisibleToAllRoles?: boolean;
  inboxVisibleToRoleTypes?: string[];
  ramblersRoleNames?: string[];
  customDescription?: boolean;
  combinedRoleTypes?: string[];
}

export enum CommitteeRoleChangeKind {
  ASSIGN = "assign",
  LINK = "link",
  UNLINK = "unlink",
  CREATE = "create",
  VACATE = "vacate"
}

export interface CommitteeRoleChange {
  kind: CommitteeRoleChangeKind;
  ramblersRole: string;
  ramblersRoleNames: string[];
  roleType: string | null;
  description: string;
  memberId: string | null;
  memberName: string | null;
  previousHolder: string | null;
}

export interface CommitteeRoleRow {
  role: CommitteeMember | null;
  memberWithoutRole: Member | null;
  roleToAdd: CommitteeRoleChange | null;
}

export interface PersonChanges {
  changes: CommitteeRoleChange[];
  claimedRoleTypes: string[];
}

export function roleAddressDomain(role: CommitteeMember, domain?: string | null): string {
  return (domain || emailDomain(role.email) || "").toLowerCase();
}

const ROLE_DESCRIPTION_CLAUSE_SEPARATORS = [",", ";", ":", " & ", " / "];

export function firstRoleDescriptionClause(description: string): string {
  const text = (description || "").trim();
  const cut = ROLE_DESCRIPTION_CLAUSE_SEPARATORS.reduce((earliest, separator) => {
    const index = text.indexOf(separator);
    if (index >= 0 && (earliest < 0 || index < earliest)) {
      return index;
    } else {
      return earliest;
    }
  }, -1);
  if (cut >= 0) {
    return text.slice(0, cut).trim();
  } else {
    return text;
  }
}

export function committeeRoleTypeFromDescription(description: string): string {
  return fitEmailLocalPart(toKebabCase(firstRoleDescriptionClause(description)));
}

export function preferredCommitteeRoleType(role: CommitteeMember): string {
  const existing = (role.type || "").trim();
  const fromDescription = committeeRoleTypeFromDescription(role.description || "");
  if (validEmailLocalPart(existing)) {
    return existing;
  } else if (fromDescription) {
    return fromDescription;
  } else {
    return fitEmailLocalPart(existing);
  }
}

export function derivedRoleTypeAddress(role: CommitteeMember, domain?: string | null): string | null {
  return addressOnDomain(preferredCommitteeRoleType(role), roleAddressDomain(role, domain));
}

export function derivedFullNameAddress(role: CommitteeMember, domain?: string | null): string | null {
  const localPart = role.vacant ? "" : toDotCase(role.fullName || "");
  return addressOnDomain(localPart, roleAddressDomain(role, domain));
}

export function roleEmailAddresses(role: CommitteeMember, domain?: string | null): string[] {
  const addresses = [role.email, ...generatedRoleMailboxAddresses(role, domain), ...(role.additionalEmails ?? [])]
    .map(address => (address ?? "").trim())
    .filter(address => address.length > 0 && validEmailLocalPart(emailLocalPart(address)));
  return addresses.reduce<string[]>((unique, address) => unique.some(existing => existing.toLowerCase() === address.toLowerCase()) ? unique : unique.concat(address), []);
}

export function roleMatchesEmail(role: CommitteeMember, email: string, domain?: string | null): boolean {
  const wanted = normaliseEmail(email);
  return Boolean(wanted) && roleEmailAddresses(role, domain).some(address => normaliseEmail(address) === wanted);
}

export function committeeRoleMatchingEmail(roles: CommitteeMember[], email: string, domain?: string | null): CommitteeMember | null {
  return (roles ?? []).find(role => roleMatchesEmail(role, email, domain)) ?? null;
}

export function additionalEmailsFromMailboxList(addresses: string[], defaultEmail: string | null, excludedEmails: string[] = []): string[] {
  const excluded = [defaultEmail, ...(excludedEmails ?? [])]
    .map(address => normaliseEmail(address ?? ""))
    .filter(Boolean);
  return addresses.filter(address => {
    const normalised = normaliseEmail(address);
    return Boolean(normalised) && !excluded.includes(normalised);
  });
}

export enum CommitteeMailboxKind {
  DEFAULT_SENDER = "default-sender",
  ROLE_NAME = "role-name",
  MEMBER_NAME = "member-name",
  EXTRA = "extra"
}

export interface CommitteeMailboxAddress {
  email: string;
  kind: CommitteeMailboxKind;
  generated: boolean;
}

export interface CommitteeAssignedMailboxGroup {
  roleType: string;
  roleDescription: string;
  fullName: string;
  addresses: CommitteeMailboxAddress[];
}

export interface CommitteeAssignedEmail {
  email: string;
  roleDescription: string;
  roleType: string;
}

export interface CommitteeMailboxDefaultChange {
  roleType: string;
  email: string;
}

export interface CommitteeMailboxMove {
  email: string;
  toRoleType: string;
}

export interface CommitteeMailboxMoveTarget {
  roleType: string;
  label: string;
}

export interface CommitteeMailboxRename {
  from: string;
  to: string;
}

export function committeeMailboxKind(role: CommitteeMember, email: string, domain?: string | null): CommitteeMailboxKind {
  const wanted = normaliseEmail(email);
  const roleName = normaliseEmail(derivedRoleTypeAddress(role, domain) || "");
  const memberName = normaliseEmail(derivedFullNameAddress(role, domain) || "");
  if (wanted && wanted === normaliseEmail(role.email)) {
    return CommitteeMailboxKind.DEFAULT_SENDER;
  } else if (wanted && wanted === roleName) {
    return CommitteeMailboxKind.ROLE_NAME;
  } else if (wanted && wanted === memberName) {
    return CommitteeMailboxKind.MEMBER_NAME;
  } else {
    return CommitteeMailboxKind.EXTRA;
  }
}

export function committeeMailboxAddresses(role: CommitteeMember, emails?: string[], domain?: string | null): CommitteeMailboxAddress[] {
  const generated = generatedRoleMailboxAddresses(role, domain).map(address => normaliseEmail(address));
  return (emails ?? roleEmailAddresses(role, domain)).map(email => ({
    email,
    kind: committeeMailboxKind(role, email, domain),
    generated: generated.includes(normaliseEmail(email))
  }));
}

export function unlessRemovedFromRole(role: CommitteeMember, address: string | null): string | null {
  return emailListed(role.removedEmails ?? [], address) ? null : address;
}

export function generatedRoleMailboxAddresses(role: CommitteeMember, domain?: string | null): string[] {
  return [derivedRoleTypeAddress(role, domain), derivedFullNameAddress(role, domain)]
    .map(address => unlessRemovedFromRole(role, address))
    .filter((address): address is string => Boolean(address))
    .reduce<string[]>((unique, address) => unique.some(existing => existing.toLowerCase() === address.toLowerCase()) ? unique : unique.concat(address), []);
}

export function isObsoleteGeneratedRoleLocalPart(local: string, role: CommitteeMember): boolean {
  const wanted = (local || "").trim().toLowerCase();
  const current = preferredCommitteeRoleType(role);
  if (!wanted || wanted === current) {
    return false;
  } else {
    const descriptionKebab = toKebabCase(role.description || "");
    const first = committeeRoleTypeFromDescription(role.description || "");
    return Boolean(first && wanted.startsWith(`${first}-`) && (descriptionKebab === wanted || descriptionKebab.startsWith(`${wanted}-`)));
  }
}

export function roleMailboxExtras(role: CommitteeMember, domain?: string | null): string[] {
  const generated = generatedRoleMailboxAddresses(role, domain);
  const obsolete = (role.additionalEmails ?? []).filter(address => isObsoleteGeneratedRoleLocalPart(emailLocalPart(address), role));
  return additionalEmailsFromMailboxList(roleEmailAddresses(role, domain), role.email, generated.concat(obsolete));
}

export function roleWithoutMailboxAddress(role: CommitteeMember, address: string, domain?: string | null): CommitteeMember {
  const wanted = normaliseEmail(address);
  const additionalEmails = (role.additionalEmails ?? []).filter(email => normaliseEmail(email) !== wanted);
  const removingDefault = normaliseEmail(role.email ?? "") === wanted;
  const removedEmails = emailListed(generatedRoleMailboxAddresses(role, domain), address) ? {removedEmails: [...(role.removedEmails ?? []), wanted]} : {};
  const without = {...role, ...removedEmails, additionalEmails, email: removingDefault ? null : role.email};
  const promoted = removingDefault
    ? [...additionalEmails, ...roleEmailAddresses({...without, email: null}, domain || emailDomain(address))].find(email => normaliseEmail(email) !== wanted) ?? null
    : role.email;
  const updated = {...without, email: promoted};
  return {...updated, additionalEmails: roleMailboxExtras(updated, domain)};
}

export function rolesWithMailboxMoved(roles: CommitteeMember[], fromRoleType: string, toRoleType: string, address: string, domain?: string | null): CommitteeMember[] {
  return (roles ?? []).map(role => {
    if (role.type === fromRoleType) {
      return roleWithoutMailboxAddress(role, address, domain);
    } else if (role.type === toRoleType && !roleMatchesEmail(role, address, domain)) {
      const receiving = {...role, email: role.email || address, additionalEmails: [...(role.additionalEmails ?? []), address]};
      return {...receiving, additionalEmails: roleMailboxExtras(receiving, domain)};
    } else {
      return role;
    }
  });
}

export function applyCommitteeRoleDefaultSender(role: CommitteeMember, address: string, domain?: string | null): CommitteeMember {
  const local = emailLocalPart(address).toLowerCase();
  const roleLocal = (role.type || "").toLowerCase();
  const nameLocal = toDotCase(role.fullName || "").toLowerCase();
  const emailDerivation = local && roleLocal && local === roleLocal
    ? EmailDerivation.ROLE
    : local && nameLocal && local === nameLocal
      ? EmailDerivation.FULL_NAME
      : role.emailDerivation;
  const updated = {
    ...role,
    email: address,
    emailDerivation,
    additionalEmails: roleEmailAddresses(role, domain)
  };
  return {...updated, additionalEmails: roleMailboxExtras(updated, domain)};
}

export function roleNotificationRecipients(role: CommitteeMember): InboxRoleRecipient[] {
  const configured = role.inboxRecipients ?? [];
  const primaryConfigured = Boolean(role.memberId) && configured.some(recipient => recipient.memberId === role.memberId);
  const primary: InboxRoleRecipient[] = role.memberId && !primaryConfigured
    ? [{memberId: role.memberId, email: role.inboxNotificationEmail?.trim() || null, notify: role.inboxMessageNotifications === true}]
    : [];
  return primary.concat(configured);
}

export function roleRecipientMemberIds(role: CommitteeMember): string[] {
  return roleNotificationRecipients(role)
    .map(recipient => recipient.memberId)
    .filter((memberId): memberId is string => Boolean(memberId));
}

export interface CommitteeRoleMissingMember {
  memberId: string;
  primary: boolean;
  deletedAt: number | null;
  deletedBy: string | null;
  fullName: string | null;
}

export interface UnassignedCommitteeRole {
  role: CommitteeMember;
  missingMembers: CommitteeRoleMissingMember[];
}

export interface UnassignedCommitteeRolesResponse {
  unassignedRoles: UnassignedCommitteeRole[];
  totalCount: number;
}

export function reassignCommitteeRoleMember(role: CommitteeMember, fromMemberId: string, toMemberId: string, toFullName: string): CommitteeMember {
  const primary = role.memberId === fromMemberId;
  const inboxRecipients = role.inboxRecipients?.map(recipient => recipient.memberId === fromMemberId ? {...recipient, memberId: toMemberId} : recipient);
  return {
    ...role,
    memberId: primary ? toMemberId : role.memberId,
    fullName: primary ? toFullName : role.fullName,
    ...(inboxRecipients ? {inboxRecipients} : {})
  };
}

export function reusableNotificationRecipients(role: CommitteeMember): InboxRoleRecipient[] {
  return roleNotificationRecipients(role)
    .filter(recipient => recipient.notify)
    .filter(recipient => !(role.memberId && recipient.memberId === role.memberId));
}

export function committeeRoleForType(roles: CommitteeMember[], roleType: string | null | undefined): CommitteeMember | null {
  if (!roleType) {
    return null;
  } else {
    return (roles ?? []).find(role => role.type === roleType)
      ?? (roles ?? []).find(role => role.combinedRoleTypes?.includes(roleType))
      ?? null;
  }
}

export function committeeRolesByType(roles: CommitteeMember[]): Map<string, CommitteeMember> {
  return (roles ?? []).reduce<Map<string, CommitteeMember>>((map, role) => {
    map.set(role.type, role);
    return map;
  }, new Map());
}

export function uniqueCommitteeRoleType(preferred: string, takenTypes: string[], email?: string | null): string {
  const taken = (takenTypes || []).filter(Boolean);
  if (!preferred || !taken.includes(preferred)) {
    return preferred;
  } else {
    const localPart = (email || "").split("@")[0];
    const fromEmail = localPart ? toKebabCase(localPart) : "";
    const withEmail = fromEmail ? `${preferred}-${fromEmail}` : "";
    if (withEmail && !taken.includes(withEmail)) {
      return withEmail;
    } else {
      const numbered = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]
        .map(n => `${preferred}-${n}`)
        .find(candidate => !taken.includes(candidate));
      return numbered ?? `${preferred}-${taken.length + 1}`;
    }
  }
}

export function newCommitteeRoleType(role: CommitteeMember, takenTypes: string[]): string {
  const emailFollowsRole = emailLocalPart(role.email || "").toLowerCase() === (role.type || "").toLowerCase();
  return uniqueCommitteeRoleType(committeeRoleTypeFromDescription(role.description), takenTypes, emailFollowsRole ? null : role.email);
}

export function newRoleFollowingDescription(role: CommitteeMember, takenTypes: string[], domain?: string | null): CommitteeMember {
  const emailFollowsRole = Boolean(role.email) && normaliseEmail(role.email) === normaliseEmail(derivedRoleTypeAddress(role, domain) ?? "");
  const renamed = {...role, type: newCommitteeRoleType(role, takenTypes)};
  return emailFollowsRole ? {...renamed, email: derivedRoleTypeAddress(renamed, domain)} : renamed;
}

export function uniqueCommitteeRoleTypes(roles: CommitteeMember[]): CommitteeMember[] {
  return (roles ?? []).reduce<CommitteeMember[]>((assigned, role) => {
    const preferred = preferredCommitteeRoleType(role);
    const taken = assigned.map(existing => existing.type);
    return assigned.concat({...role, type: uniqueCommitteeRoleType(preferred, taken, role.email)});
  }, []);
}

export function notifiedRecipientsForRole(role: CommitteeMember, rolesByType: Map<string, CommitteeMember>): InboxRoleRecipient[] {
  const referencedRoleType = role.inboxRecipientsFromRoleType?.trim();
  const referencedRole = referencedRoleType ? rolesByType.get(referencedRoleType) : null;
  if (referencedRole) {
    return reusableNotificationRecipients(referencedRole);
  } else {
    return roleNotificationRecipients(role).filter(recipient => recipient.notify);
  }
}

export interface CommitteeRecipientOption {
  label: string;
  email: string;
}

export interface CommitteeRolesChangeEvent {
  committeeMember: CommitteeMember;
  roles: string[];
}

export enum CommitteeFileMeetingRole {
  AGENDA = "agenda",
  MINUTES = "minutes"
}

export const OTHER_MEETING_CATEGORY = "Other";

export interface CommitteeFileType {
  accessLevel?: AccessLevel;
  description: string;
  public?: boolean;
  meetingRole?: CommitteeFileMeetingRole;
  meetingCategory?: string;
}

export interface CommitteeMeetingType {
  description: string;
  agendaFileType?: string;
  minutesFileType?: string;
}

export function committeeMeetingTypesFromFileTypes(fileTypes: CommitteeFileType[]): CommitteeMeetingType[] {
  const byCategory = new Map<string, CommitteeMeetingType>();
  (fileTypes || []).forEach(fileType => {
    if (fileType.meetingRole && fileType.meetingCategory) {
      const meetingType = byCategory.get(fileType.meetingCategory)
        || {description: fileType.meetingCategory, agendaFileType: null, minutesFileType: null};
      if (fileType.meetingRole === CommitteeFileMeetingRole.AGENDA) {
        meetingType.agendaFileType = fileType.description;
      } else if (fileType.meetingRole === CommitteeFileMeetingRole.MINUTES) {
        meetingType.minutesFileType = fileType.description;
      }
      byCategory.set(fileType.meetingCategory, meetingType);
    }
  });
  return [...byCategory.values(), {description: OTHER_MEETING_CATEGORY, agendaFileType: null, minutesFileType: null}];
}

export function meetingFileTypes(fileTypes: CommitteeFileType[]): CommitteeFileType[] {
  return (fileTypes || []).filter(fileType => !!fileType.meetingRole);
}

export function isMeetingFileType(fileType: string, fileTypes: CommitteeFileType[]): boolean {
  return (fileTypes || []).some(candidate => candidate.description === fileType && !!candidate.meetingRole);
}

export function isAgendaFileType(fileType: string, fileTypes: CommitteeFileType[]): boolean {
  return (fileTypes || []).some(candidate => candidate.description === fileType && candidate.meetingRole === CommitteeFileMeetingRole.AGENDA);
}

export function isBookedMeetingFile(file: Pick<CommitteeFile, "fileType" | "meeting">, fileTypes: CommitteeFileType[]): boolean {
  if (isAgendaFileType(file?.fileType, fileTypes)) {
    return true;
  } else if (file?.fileType === OTHER_MEETING_CATEGORY && !!file?.meeting) {
    return true;
  } else {
    return false;
  }
}

export function isAdHocVideoCall(file: Pick<CommitteeFile, "fileType" | "meeting">): boolean {
  return !file?.fileType && !!file?.meeting?.room;
}

export interface ExpensesConfig {
  costPerMile: number;
}

export interface CommitteeConfig {
  roles: CommitteeMember[],
  contactUs?: Record<string, CommitteeMember>;
  fileTypes: CommitteeFileType [];
  meetingTypes?: CommitteeMeetingType[];
  documentsPagePath?: string | null;
  expenses: ExpensesConfig;
  meetingFrequencyAmount?: number;
  meetingFrequencyUnit?: DateRangeUnit;
  rejectedRamblersRoles?: RejectedRamblersRole[];
}

export interface RejectedRamblersRole {
  ramblersRole: string;
  memberId: string | null;
  rejectedAt: number;
}

export enum HiddenMailboxReason {
  DELETED = "deleted",
  VACANT = "vacant",
  NO_ADDRESS = "no-address"
}

export interface HiddenCommitteeMailbox {
  roleType: string;
  description: string;
  conversations: number;
  reason: HiddenMailboxReason;
}

export interface GroupEventsFilter {
  includeImage: boolean;
  selectAll: boolean;
  eventIds?: string[];
  search: string;
  fromDate: DateValue;
  toDate: DateValue;
  includeContact: boolean;
  includeDescription: boolean;
  includeLocation: boolean;
  includeWalks: boolean;
  includeSocialEvents: boolean;
  includeCommitteeEvents: boolean;
  sortBy?: string;
  limit?: number;
  select?: Record<string, number>;
}

export interface IncludedStringValue {
  include?: boolean;
  value?: string;
}

export interface IncludedStringValues {
  include?: boolean;
  value?: string[];
}

export interface NotificationContent {
  notificationConfig: NotificationConfig;
  addresseeType?: string;
  attachment?: IncludedStringValue;
  customCampaignType?: string;
  description?: IncludedStringValue;
  listId?: number;
  includeDownloadInformation?: boolean;
  attendees?: { include?: boolean };
  eventDetails?: IncludedStringValue;
  replyTo?: IncludedStringValue;
  selectedMemberIds?: string[];
  signoffAs?: IncludedStringValue;
  signoffText?: IncludedStringValue;
  text?: IncludedStringValue;
  title?: IncludedStringValue;
}

export interface Notification {
  cancelled?: boolean;
  content?: NotificationContent;
  groupEventsFilter?: GroupEventsFilter;
  groupEvents?: GroupEventSummary[];
}

export interface CommitteeYear {
  year: number;
  latestYear: boolean;
}

export interface ContactFormDetails {
  timestamp: number;
  name: string;
  email: string;
  subject: string;
  message: string;
  sendCopy: boolean;
  anonymous?: boolean;
}

export interface ValidateTokenRequest {
  captchaToken: string;
}

export interface ValidateTokenResponse {
  message: string;
}

export interface ValidateTokenApiResponse extends ApiResponse {
  response?: ValidateTokenResponse;
}

export enum CommitteeFileAction {
  HEADING = "heading",
  HEADING_DIVIDER = "heading-divider",
  CONVERT_DIVIDER = "convert-divider",
  ADMIN_DIVIDER = "admin-divider",
  NEW_TAB = "new-tab",
  PRINT = "print",
  PREVIEW = "preview",
  DOWNLOAD = "download",
  CONVERT = "convert",
  EDIT = "edit",
  SEND_EMAIL = "send-email",
  SEND_INVITE = "send-invite",
  REVOKE_EMAILED_ACCESS = "revoke-emailed-access",
  DELETE = "delete"
}

export enum CommitteeRoleField {
  FULL_NAME = "fullName",
  EMAIL = "email",
  ROLE_TYPE = "roleType",
  DESCRIPTION = "description",
  VACANT = "vacant",
  EMAIL_FORWARD = "emailForward",
  ACTIONS = "actions"
}

export enum CommitteeFileTypeField {
  DESCRIPTION = "description",
  MEETING_ROLE = "meetingRole",
  MEETING_CATEGORY = "meetingCategory",
  ACCESS_LEVEL = "accessLevel",
  ACTIONS = "actions"
}

export enum CommitteeAttachmentPurpose {
  PREVIEW = "committee-attachment-preview",
  EMAILED_ACCESS = "committee-emailed-access"
}

export const EMAILED_ACCESS_COOKIE = "ngx-emailed-access";
export const EMAILED_ACCESS_KEY_SEPARATOR = "~";
export const EMAILED_ACCESS_MAX_KEYS = 10;
export const EMAILED_ACCESS_KEY_EXPIRY_SECONDS = 365 * 24 * 60 * 60;

export interface EmailedAccessKeyPayload {
  purpose: CommitteeAttachmentPurpose;
  committeeFileId: string;
  version: number;
  exp?: number;
}

export interface EmailedAccessKey {
  key: string;
  payload: EmailedAccessKeyPayload;
}

export interface CommitteeEmailedAccessKeyResponse extends ApiResponse {
  response: {key: string};
}

export interface CommitteeAttachmentLinkResponse extends ApiResponse {
  response: {url: string};
}
