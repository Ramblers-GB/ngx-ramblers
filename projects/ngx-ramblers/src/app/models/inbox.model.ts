import { keys } from "es-toolkit/compat";
import { Identifiable } from "./api-response.model";
import { CommitteeAssignedMailboxGroup, CommitteeMember, InboxRoleRecipient } from "./committee.model";

export interface ProfileAssignedRoleMailbox {
  role: CommitteeMember;
  alias: InboxAliasConfigView | null;
  group: CommitteeAssignedMailboxGroup;
}

export interface InboxNotifyBaseline {
  notify: boolean;
  notificationEmail: string | null;
}

export enum InboxMessageDirection {
  INBOUND = "inbound",
  OUTBOUND = "outbound"
}

export enum InboxReaderProvider {
  NONE = "none",
  EMAIL_COMPOSER = "email-composer",
  GMAIL_API = "gmail-api",
  BREVO_INBOUND_PARSE = "brevo-inbound-parse",
  CLOUDFLARE_INGRESS = "cloudflare-ingress",
  MAIL_CLIENT = "mail-client"
}

export enum InboxProviderSwitchStep {
  PROVIDER = "provider",
  CLOUDFLARE_CONNECTION = "cloudflare-connection",
  CATCH_ALL = "catch-all",
  GMAIL_POLLING = "gmail-polling"
}

export enum InboxProviderSwitchChange {
  ALREADY = "already",
  CHANGED = "changed"
}

export interface InboxProviderSwitchStepResult {
  step: InboxProviderSwitchStep;
  change: InboxProviderSwitchChange;
  detail: string;
}

export interface InboxProviderSwitchResult {
  provider: InboxReaderProvider;
  gmailPollingEnabled: boolean;
  gmailConnectionsWithToken: number;
  cloudflareConnectionReady: boolean;
  steps: InboxProviderSwitchStepResult[];
}

export enum InboxCatchAllMode {
  INBOX = "inbox",
  FORWARD = "forward",
  DROP = "drop"
}

export interface InboxCatchAllPolicy {
  mode: InboxCatchAllMode;
  forwardTo?: string;
}

export enum InboxSyncMode {
  POLL = "poll",
  WATCH = "watch"
}

export enum InboxAliasConnectionStatus {
  NOT_CONNECTED = "not-connected",
  CONNECTED = "connected",
  TOKEN_REVOKED = "token-revoked",
  ERROR = "error"
}

export enum InboxAccessMode {
  ASSIGNED_ROLES = "assigned-roles",
  ALL_COMMITTEE_ROLES = "all-committee-roles"
}

export enum InboxViewScope {
  ALL_ACCESSIBLE = "all-accessible",
  ASSIGNED_ROLES = "assigned-roles",
  FOLDERS = "folders"
}

export enum InboxKeyboardRegion {
  FOLDERS = "folders",
  MESSAGES = "messages"
}

export enum InboxUserFolderQuery {
  ALL = "all"
}

export enum InboxPrivacyMode {
  CONFIGURABLE = "configurable",
  PRIVATE = "private"
}

export enum InboxReadFilter {
  ALL = "all",
  UNREAD = "unread",
  READ = "read"
}

export enum InboxNotifyMode {
  NONE = "none",
  MEMBER = "member",
  OVERRIDE = "override"
}

export enum InboxNotifySource {
  NONE = "none",
  OWN = "own",
  ANOTHER_ROLE = "another-role"
}

export enum InboxThreadFolder {
  INBOX = "inbox",
  SENT = "sent",
  DRAFTS = "drafts",
  JUNK = "junk",
  DELETED = "deleted"
}

export enum InboxTrashMailboxParent {
  DELETED = "deleted",
  DELETED_ITEMS = "deleted items",
  TRASH = "trash"
}

export enum InboxMailboxStateField {
  AUTO_REPLY = "autoReply",
  DIRECTION = "direction",
  FOLDER = "folder",
  READ_BY_MEMBER_IDS = "readByMemberIds",
  ROLE_TYPE = "roleType",
  TENANT_SLUG = "tenantSlug",
  THREAD_ID = "threadId",
  UNREAD = "unread",
  USER_FOLDER_ID = "userFolderId"
}

export enum InboxMailboxLabelMode {
  ROLE = "role",
  PERSON = "person"
}

export enum InboxGroupingMode {
  MESSAGES = "messages",
  CONVERSATIONS = "conversations"
}

export interface InboxColumnShare {
  from: number;
  to: number;
  location: number;
  subject: number;
  date: number;
}

export enum InboxColumnResizeEdge {
  FROM = "from",
  TO = "to",
  LOCATION = "location",
  SUBJECT = "subject"
}

export const INBOX_DELETED_RETENTION_DAYS = 30;

export function hiddenInboxFolders(): InboxThreadFolder[] {
  return [InboxThreadFolder.JUNK, InboxThreadFolder.DELETED];
}

export function foldersExcludedFromLiveMatch(): InboxThreadFolder[] {
  return [...hiddenInboxFolders(), InboxThreadFolder.DRAFTS];
}

export function foldersExcludedFromInboxList(): InboxThreadFolder[] {
  return [InboxThreadFolder.JUNK, InboxThreadFolder.DELETED, InboxThreadFolder.SENT, InboxThreadFolder.DRAFTS];
}

export const INBOX_USER_FOLDER_VIEW_PREFIX = "folder:";
export const INBOX_FOLDER_SLUG_DELIMITER = "-";

export interface InboxFolderAccess {
  roleType?: string | null;
  sharedRoleTypes?: string[];
}

export interface InboxUserFolder extends Identifiable, InboxFolderAccess {
  tenantSlug: string;
  name: string;
  slug: string;
  sortIndex: number;
  createdByMemberId: string | null;
  parentId?: string | null;
  importId?: string | null;
}

export interface InboxUserFolderView extends InboxFolderAccess {
  id: string;
  name: string;
  slug: string;
  sortIndex: number;
  unreadCount: number;
  parentId?: string | null;
  holdsHiddenFolders?: boolean;
  holdsUnreadableMail?: boolean;
}

export const INBOX_MAILBOX_NAME_ALIASES: Record<string, string> = {
  "deleted items": "Deleted",
  "junk email": "Junk",
  "sent items": "Sent",
  "sent messages": "Sent",
  "sent mail": "Sent",
  inbox: "INBOX"
};

export const INBOX_RESERVED_MAILBOX_NAMES: string[] = ["inbox", "sent", "drafts", "junk", "deleted", ...keys(INBOX_MAILBOX_NAME_ALIASES)];

export interface InboxFolderRequester {
  folderRoleTypes: string[];
  readableRoleTypes: string[];
  sharedFolderIds: string[];
}

export interface InboxFolderTreeNode {
  id: string;
  name: string;
  sortIndex: number;
  parentId?: string | null;
}

export interface InboxFolderAccessNode extends InboxFolderTreeNode, InboxFolderAccess {}

export interface InboxVisibilityRow {
  key: string;
  label: string;
  ownRoleType: string | null;
  visibleToAll: boolean;
  roleTypes: string[];
  folder: InboxUserFolderView | null;
}

export const SPECIAL_INBOX_TYPES = ["junk", "other"];

export interface InboxVisibilitySection {
  heading: string | null;
  rows: InboxVisibilityRow[];
}

export interface InboxFolderVisibilityDraft {
  folder: InboxUserFolderView;
  visibleToAll: boolean;
  roleTypes: string[];
}

export interface CopiedInboxVisibility {
  key: string;
  all: boolean;
  roleTypes: string[];
}

export interface InboxFolderTreeRow<T extends InboxFolderTreeNode = InboxUserFolderView> {
  folder: T;
  depth: number;
  hasChildren: boolean;
  expanded: boolean;
}

export const INBOX_FOLDER_PATH_DELIMITER = "/";

export interface InboxFolderPathOptions {
  roleType: string | null;
  visibleToRoleType?: string | null;
  importId: string | null;
  createdByMemberId: string | null;
}

export interface InboxUserFoldersResponse {
  folders: InboxUserFolderView[];
}

export interface InboxThreadMoveRequest {
  threadIds: string[];
  userFolderId: string | null;
}

export interface InboxThreadPlacement {
  threadId: string;
  userFolderId: string | null;
}

export interface InboxThreadMove {
  title: string;
  destination: string;
  folder: InboxUserFolderView | null;
  previous: InboxThreadPlacement[];
}

export interface InboxFolderFailure {
  folderId: string;
  title: string;
  message: string;
}

export enum InboxFolderAction {
  READ_ONLY_HEADER = "read-only-header",
  RETURN_TO_PROFILE = "return-to-profile",
  RENAME = "rename",
  NEW_INSIDE = "new-inside",
  MOVE = "move",
  CHANGE_ROLE = "change-role",
  DELETE_DIVIDER = "delete-divider",
  DELETE = "delete"
}

export enum InboxFolderDeleteContents {
  INBOX = "inbox",
  DELETED = "deleted"
}

export interface InboxMailboxConnection extends Identifiable {
  tenantSlug: string;
  provider: InboxReaderProvider;
  gmailAccountEmail: string | null;
  oauthRefreshTokenEncrypted: string | null;
  syncMode: InboxSyncMode;
  pubsubTopicName: string | null;
  pubsubSubscriptionName: string | null;
  watchExpiresAt: number | null;
  lastHistoryId: string | null;
  lastPolledAt: number | null;
  lastHealthCheckAt: number | null;
  connectionStatus: InboxAliasConnectionStatus;
  accessMode: InboxAccessMode;
  importAllMessages: boolean;
  lastErrorMessage: string | null;
  enabled: boolean;
  createdAt: number;
  createdBy: string;
  updatedAt: number;
  updatedBy: string;
}

export interface InboxMailboxConnectionView extends Omit<InboxMailboxConnection, "oauthRefreshTokenEncrypted"> {
  hasRefreshToken: boolean;
}

export interface InboxInboundStoreOptions {
  notify: boolean;
}

export interface InboxAliasConfig extends Identifiable {
  tenantSlug: string;
  roleType: string;
  roleEmail: string;
  additionalEmails: string[];
  mailboxConnectionId: string | null;
  enabled: boolean;
  inboxMessageNotifications: boolean;
  inboxNotificationEmail: string | null;
  memberId: string | null;
  recipients: InboxRoleRecipient[];
  recipientsFromRoleType: string | null;
}

export interface InboxMemberAccess {
  assignedRoleTypes: string[];
  roleTypes: string[];
  sharedFolderIds: string[];
  junkAllowed: boolean;
  junkHiddenRoleTypes: string[];
}

export interface InboxJunkAccess {
  canReadJunk: boolean;
  junkUnreadCount: number;
}

export interface InboxAliasRecipientView extends InboxRoleRecipient {
  memberName: string | null;
  memberEmail: string | null;
}

export interface InboxAliasConfigView extends Omit<InboxAliasConfig, "recipients"> {
  mailboxConnection: InboxMailboxConnectionView | null;
  assignedMemberName: string | null;
  assignedMemberEmail: string | null;
  recipients: InboxAliasRecipientView[];
}

export interface InboxAliasSummary {
  aliases: InboxAliasConfigView[];
  configuredAliasCount: number;
}

export interface InboxRoleNotificationSetting {
  roleType: string;
  roleEmail?: string | null;
  memberId: string | null;
  email: string | null;
  notify: boolean;
  notificationEmail: string | null;
  remove?: boolean;
  recipientsFromRoleType?: string | null;
}

export function inboxNotifyModeFor(recipient: Pick<InboxRoleRecipient, "notify" | "email"> | null, memberOptionAvailable = true): InboxNotifyMode {
  if (!recipient?.notify) {
    return InboxNotifyMode.NONE;
  } else if (recipient.email) {
    return InboxNotifyMode.OVERRIDE;
  } else if (!memberOptionAvailable) {
    return InboxNotifyMode.NONE;
  } else {
    return InboxNotifyMode.MEMBER;
  }
}

export function memberNotificationSetting(roleType: string, recipient: InboxRoleRecipient): InboxRoleNotificationSetting {
  return {
    roleType,
    memberId: recipient.memberId,
    email: null,
    notify: recipient.notify,
    notificationEmail: recipient.notify ? recipient.email?.trim() || null : null
  };
}

export enum GoogleCloudSetupStatusValue {
  RUNNING = "running",
  COMPLETED = "completed",
  FAILED = "failed"
}

export enum GoogleCloudProvisioningStepStatus {
  OK = "ok",
  SKIPPED = "skipped",
  FAILED = "failed"
}

export interface GoogleCloudProvisioningStepView {
  step: string;
  status: GoogleCloudProvisioningStepStatus;
  detail: string;
}

export interface GoogleCloudSetupStatusView {
  status: GoogleCloudSetupStatusValue;
  projectId: string;
  topicName: string;
  topicFullName: string | null;
  subscriptionFullName: string | null;
  steps: GoogleCloudProvisioningStepView[];
  errorMessage: string | null;
  startedAt: number;
  updatedAt: number;
}

export interface InboxAddress {
  name: string | null;
  email: string;
}

export interface InboxAttachment {
  filename: string;
  contentType: string;
  sizeBytes: number;
  s3Key: string;
  contentId?: string | null;
}

export enum AttachmentPreviewKind {
  IMAGE = "image",
  PDF = "pdf",
  ICS = "ics",
  CSV = "csv",
  TEXT = "text",
  OFFICE = "office",
  NONE = "none"
}

export interface AttachmentPreview {
  filename: string;
  url: string;
  contentType?: string;
}

export enum CalendarMethod {
  REQUEST = "REQUEST",
  PUBLISH = "PUBLISH",
  REPLY = "REPLY",
  CANCEL = "CANCEL",
  COUNTER = "COUNTER"
}

export enum CalendarRsvpStatus {
  NEEDS_ACTION = "NEEDS-ACTION",
  ACCEPTED = "ACCEPTED",
  TENTATIVE = "TENTATIVE",
  DECLINED = "DECLINED"
}

export interface CalendarAttendee {
  email: string;
  name: string | null;
  rsvp: boolean;
  partStat: CalendarRsvpStatus | null;
}

export interface CalendarPreviewEvent {
  title: string | null;
  startsAt: number | null;
  endsAt: number | null;
  allDay: boolean;
  location: string | null;
  description: string | null;
  url: string | null;
  status: string | null;
  organiser: string | null;
  organiserLabel: OrganiserLabel;
  organiserEmail: string | null;
  organiserPhone: string | null;
  uid: string | null;
  sequence: number;
  attendees: CalendarAttendee[];
}

export interface CalendarInvite {
  method: CalendarMethod | null;
  events: CalendarPreviewEvent[];
}

export interface InboxCalendarReplyRequest {
  messageId: string;
  status: CalendarRsvpStatus;
}

export interface InboxCalendarReplyResponse {
  status: CalendarRsvpStatus;
  attendeeEmail: string;
}

export enum OrganiserLabel {
  WALK_LEADER = "Walk leader",
  ORGANISER = "Organiser"
}

export enum DeviceKind {
  APPLE = "apple",
  WINDOWS = "windows",
  ANDROID = "android",
  OTHER = "other"
}

export enum CalendarApp {
  LOCAL = "local",
  GOOGLE = "google",
  OUTLOOK = "outlook"
}

export interface CalendarClientHints {
  userAgent: string;
  origin: string | null;
}

export interface InboxThread extends Identifiable {
  tenantSlug: string;
  roleType: string;
  externalAddress: InboxAddress;
  subject: string;
  normalisedSubject: string;
  slug?: string;
  folder?: InboxThreadFolder;
  userFolderId?: string | null;
  deletedAt?: number | null;
  messageIds: string[];
  firstSeenAt: number;
  lastSeenAt: number;
  lastDirection: InboxMessageDirection;
  unread: boolean;
  readByMemberIds?: string[];
  conversationKey?: string | null;
  receivedFrom?: InboxAddress | null;
  receivedTo?: InboxAddress[] | null;
  sentFrom?: InboxAddress | null;
  deliveredTo?: InboxAddress | null;
  lastOutboundAt?: number;
  sentMessageId?: string;
  junkSweep?: InboxJunkSweepRecord | null;
  movedFrom?: InboxThreadMovedFrom | null;
}

export interface InboxThreadMovedFrom {
  memberId: string;
  userFolderId: string | null;
  movedAt: number;
}

export interface InboxJunkSweepRecord {
  id: string;
  sweptAt: number;
  sweptByMemberId: string | null;
  previousFolder: InboxThreadFolder;
  previousUserFolderId: string | null;
  previousUnread: boolean;
}

export interface InboxDeletedIdentity extends Identifiable {
  tenantSlug: string;
  threadId: string;
  messageIds: string[];
  externalIds: string[];
  conversationKeys: string[];
  deletedAt: number;
}

export interface InboxPendingDelete {
  threadIds: string[];
  removedThreads: InboxThread[];
  insertionIndex: number;
  selectedThread: InboxThread | null;
  timer: ReturnType<typeof setTimeout>;
}

export interface InboxMessage extends Identifiable {
  threadId: string;
  mailboxConnectionId: string | null;
  direction: InboxMessageDirection;
  messageId: string;
  inReplyTo: string | null;
  references: string[];
  from: InboxAddress;
  replyTo?: InboxAddress | null;
  deliveryRecipients?: InboxAddress[];
  autoReply?: boolean;
  to: InboxAddress[];
  cc: InboxAddress[];
  subject: string;
  bodyHtml: string | null;
  bodyHtmlDeferred?: boolean;
  bodyText: string | null;
  receivedAt: number | null;
  sentAt: number | null;
  externalSource: InboxReaderProvider;
  externalId: string | null;
  attachments: InboxAttachment[];
  notifiedAt?: number | null;
  conversationKey?: string | null;
  calendarRsvp?: CalendarRsvpStatus | null;
  junkReasons?: InboxJunkReason[];
  importId?: string | null;
}

export enum InboxJunkReason {
  DENIED_SENDER = "denied-sender",
  DENIED_DOMAIN = "denied-domain",
  BLIND_COPY = "blind-copy",
  AUTHENTICATION_FAILED = "authentication-failed",
  DOMAIN_LISTED = "domain-listed",
  CATCH_ALL_RECIPIENT = "catch-all-recipient"
}

export enum InboxSenderRuleScope {
  ADDRESS = "address",
  DOMAIN = "domain"
}

export enum InboxSenderDecision {
  JUNK = "junk",
  NOT_JUNK = "not-junk"
}

export interface InboxSenderRule extends Identifiable {
  tenantSlug: string;
  scope: InboxSenderRuleScope;
  value: string;
  decision: InboxSenderDecision;
  updatedAt: number;
  updatedByMemberId: string | null;
}

export interface InboxJunkSignals {
  addressDecision: InboxSenderDecision | null;
  domainDenied: boolean;
  trustedSender: boolean;
  blindCopy: boolean;
  catchAllRecipient: boolean;
  authenticationFailed: boolean;
  domainListed: boolean;
}

export interface InboxJunkVerdict {
  junk: boolean;
  reasons: InboxJunkReason[];
}

export enum InboxSelectionAction {
  MARK_READ = "mark-read",
  MARK_UNREAD = "mark-unread",
  NOT_JUNK = "not-junk",
  JUNK_SENDER = "junk-sender",
  JUNK_DOMAIN = "junk-domain",
  RESTORE = "restore",
  MOVE_TO_INBOX = "move-to-inbox",
  MOVE_TO_FOLDER_HEADER = "move-to-folder-header",
  DELETE_DIVIDER = "delete-divider",
  FOLDER_DIVIDER = "folder-divider",
  CHANGE_ROLE = "change-role",
  DELETE = "delete"
}

export const INBOX_SELECTION_FOLDER_PREFIX = "folder:";

export interface InboxMarkJunkRequest {
  threadIds: string[];
  scope: InboxSenderRuleScope;
}

export interface InboxMarkJunkResult {
  moved: number;
  remembered: string[];
  refused: string[];
}

export interface InboxSenderRuleTarget {
  scope: InboxSenderRuleScope;
  value: string;
}

export enum InboxAddressSearchField {
  FROM = "from",
  TO = "to",
  ANY = "any"
}

export enum InboxAddressSearchScope {
  ADDRESS = "address",
  DOMAIN = "domain",
  NAME = "name"
}

export interface InboxAddressSearch {
  field: InboxAddressSearchField;
  scope: InboxAddressSearchScope;
  value: string;
}

export interface InboxAddressSearchConditions {
  messages: Record<string, unknown>[];
  external: Record<string, unknown>[];
}

export interface InboxSenderContextMenu {
  x: number;
  y: number;
  address: InboxAddress;
  domain: string;
}

export interface InboxJunkSweepRequest {
  targets?: InboxSenderRuleTarget[];
}

export interface InboxJunkSweepSenderCount extends InboxSenderRuleTarget {
  count: number;
}

export interface InboxJunkSweepPreview {
  total: number;
  senders: InboxJunkSweepSenderCount[];
}

export interface InboxJunkSweepResult extends InboxJunkSweepPreview {
  sweepId: string | null;
  sweptAt: number;
}

export interface InboxJunkSweepUndoResult {
  restored: number;
}

export interface InboxJunkSweepCandidate {
  threadId: string;
  roleType: string;
  email: string;
  folder: InboxThreadFolder;
  userFolderId: string | null;
  unread: boolean;
}

export interface InboxJunkSweepMatch extends InboxJunkSweepCandidate {
  rule: InboxSenderRuleTarget;
}

export interface InboxThreadListRequest {
  tenantSlug: string;
  roleType?: string;
  unreadOnly?: boolean;
  limit?: number;
}

export interface InboxThreadListResponse {
  threads: InboxThread[];
  unreadCount: number;
  totalCount: number;
}

export interface InboxThreadMessagesResponse {
  thread: InboxThread;
  messages: InboxMessage[];
}

export interface InboxRemapCandidate {
  roleType: string;
  roleEmail: string;
}

export interface OrphanedInboxThread {
  thread: InboxThread;
  proposedRoleType: string | null;
  proposedRoleEmail: string | null;
}

export interface OrphanedInboxThreadsResponse {
  orphanedThreads: OrphanedInboxThread[];
  totalCount: number;
  affectedRoleTypes: string[];
  roleTypesWithoutAddress: string[];
  remapCandidates: InboxRemapCandidate[];
  folderlessThreadIds: string[];
}

export interface InboxRoleTypeRenameRequest {
  fromRoleType: string;
  toRoleType: string;
}

export interface InboxRoleTypeRenamesRequest {
  renames: InboxRoleTypeRenameRequest[];
}

export interface InboxRoleTypeRenamesResponse {
  renames: InboxRoleTypeRenameResponse[];
}

export interface InboxRoleTypeRenameResponse {
  fromRoleType: string;
  toRoleType: string;
  conversations: number;
  folders: number;
  imports: number;
  emailSettings: number;
}

export interface InboxThreadCountsByRoleResponse {
  countsByRoleType: Record<string, number>;
}

export interface InboxThreadIdsRequest {
  threadIds: string[];
}

export interface InboxThreadUpdateResult {
  matched: number;
  modified: number;
}

export interface InboxOrphanedThreadGroup {
  roleType: string;
  count: number;
  threadIds: string[];
  suggestedRoleType: string | null;
  targetRoleType: string | null;
}

export interface InboxRoleCount {
  roleType: string;
  count: number;
}

export interface InboxFolderRoleCount extends InboxRoleCount {
  folderId: string;
}

export interface InboxFolderRoleCountsResponse {
  counts: InboxFolderRoleCount[];
}

export interface InboxPerson {
  memberId: string;
  name: string;
}

export interface InboxUnreadableMail {
  names: string[];
  count: number;
  ownerRoleTypes: string[];
}

export interface InboxLabelledRoleCount extends InboxRoleCount {
  label: string;
}

export interface InboxThreadRoleSelection {
  threadIds?: string[];
  folderId?: string;
}

export interface InboxThreadRoleChangeTarget {
  selection: InboxThreadRoleSelection;
  folderName: string | null;
}

export interface InboxThreadRoleChangeRequest extends InboxThreadRoleSelection {
  version: string;
  targetRoleType: string;
}

export interface InboxThreadRoleOption {
  roleType: string;
  label: string;
  readers: string[];
  readableByYou: boolean;
}

export interface InboxThreadRoleMatches {
  matches: {id: string; roleType: string}[];
  version: string;
}

export interface InboxThreadRolePreview {
  version: string;
  total: number;
  current: InboxLabelledRoleCount[];
  options: InboxThreadRoleOption[];
}

export interface InboxThreadRemapRequest {
  threadIds: string[];
  targetRoleType: string;
}

export interface InboxThreadRemapResponse {
  matched: number;
  modified: number;
  targetRoleType: string;
}

export interface InboxReplyComposeRequest {
  threadId: string;
  messageId: string;
  forward?: boolean;
}

export interface InboxReplyComposeResponse {
  to: InboxAddress;
  cc: InboxAddress[];
  subject: string;
  inReplyTo: string;
  references: string[];
  quotedHtml: string;
  senderRoleType: string;
  senderRoleEmail?: string;
  threadId: string;
  aliasId: string;
  mailboxConnectionId: string;
  inboxMessageId: string;
  replyAll?: boolean;
  forward?: boolean;
  attachments?: InboxAttachment[];
}

export interface InboxReplyOutboundContext {
  threadId: string;
  aliasId: string;
  senderRoleType: string;
  mailboxConnectionId: string;
  inboxMessageId: string;
  inReplyTo: string;
  references: string[];
}

export interface InboxNewMessageEvent {
  threadId: string;
  messageId: string;
  roleType: string;
  unreadCountForRole: number;
}

export interface InboxUnreadCountByRole {
  roleType: string;
  unreadCount: number;
}

export interface InboxUnreadCountsResponse {
  total: number;
  byRole: InboxUnreadCountByRole[];
}

export interface InboxUnreadRole {
  roleType: string;
  label: string;
  unreadCount: number;
}

export interface InboxPushSubscription extends Identifiable {
  tenantSlug: string;
  memberId: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  userAgent: string | null;
  createdAt: number;
  lastSeenAt: number;
}

export interface InboxPushSubscribeRequest {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
  userAgent?: string;
}

export interface InboxPushVapidPublicKeyResponse {
  vapidPublicKey: string;
}

export interface InboxImportAllResponse {
  connection: InboxMailboxConnectionView;
  importedCount: number;
  pollError: string | null;
}

export interface InboxRescanGeneralResponse {
  connection: InboxMailboxConnectionView;
  deletedThreads: number;
  deletedMessages: number;
  importedCount: number;
  pollError: string | null;
}

export interface InboxPushSubscriptionStatus {
  supported: boolean;
  permission: NotificationPermission | "unsupported";
  subscribed: boolean;
}

export interface InboxPollResult {
  mailboxConnectionId: string;
  importedCount: number;
  error: string | null;
}

export interface InboxConnectionHealthResult {
  mailboxConnectionId: string;
  gmailAccountEmail: string | null;
  healthy: boolean;
  connectionStatus: InboxAliasConnectionStatus;
  error: string | null;
}

export interface InboxSyncModeRequest {
  syncMode: InboxSyncMode;
  pubsubTopicName?: string | null;
}

export interface InboxPushConfigResponse {
  pushUrl: string | null;
  configured: boolean;
  configuredTopicName: string | null;
}

export const INBOX_GENERAL_ROLE_TYPE_PREFIX = "_general_";

export function inboxGeneralRoleTypeFor(mailboxConnectionId: string): string {
  return `${INBOX_GENERAL_ROLE_TYPE_PREFIX}${mailboxConnectionId}`;
}

export function isInboxGeneralRoleType(roleType: string): boolean {
  return roleType.startsWith(INBOX_GENERAL_ROLE_TYPE_PREFIX);
}

export interface InboxPubsubNotification {
  emailAddress?: string;
  historyId?: string;
}
