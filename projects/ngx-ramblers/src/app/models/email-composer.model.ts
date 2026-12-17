import { Member, MemberBulkLoadDateMap, MemberFilterSelection, WalkLeaderSource } from "./member.model";
import {
  BrandingMode,
  EmailAddress,
  EmailAttachment,
  ListInfo,
  MemberMergeField,
  MemberSelection,
  MergeFieldParamsGroup,
  mergeFieldToken,
  NotificationConfig,
  NotificationConfigListing,
  SendSmtpEmailParams,
  SystemMergeField
} from "./mail.model";
import { VolunteerAudienceCriteria } from "./volunteer-management.model";
import { ApiResponse } from "./api-response.model";
import { CommitteeDocumentLayout, GroupEventSummary, GroupEventsFilter } from "./committee.model";
import { ExtendedGroupEvent } from "./group-event.model";
import { EM_DASH_WITH_SPACES } from "./content-text.model";
import { DateRangeUnit } from "./search.model";

export enum EmailComposerStepKey {
  RECIPIENTS = "recipients",
  TEMPLATE = "template",
  COMPOSE = "compose",
  EVENTS = "events",
  REVIEW = "review",
  SEND = "send"
}

export interface EmailComposerStep {
  key: EmailComposerStepKey;
  label: string;
  hint: string;
}

export enum RecipientMode {
  ENTIRE_LIST = "entire-list",
  SELECTED_MEMBERS = "selected-members"
}

export enum RecipientAddressMode {
  PERSONAL = "personal",
  COMMITTEE_ROLE = "committee-role"
}

export enum ComposerSaveAction {
  PRIVATE = "private",
  SHARE = "share"
}

export enum ComposerShowAction {
  DRAFTS = "drafts",
  SENT = "sent"
}

export enum ComposerAddSectionAction {
  INTRO = "intro",
  ARTICLE = "article",
  EVENTS = "events",
  SIGNOFF = "signoff",
  COMMITTEE_FILE = "committee-file",
  DIVIDER = "divider",
  TWO_COLUMN = "two-column",
  THREE_COLUMN = "three-column"
}

export enum ComposerSenderKind {
  CONTACT = "contact",
  COMMITTEE_ROLE = "committee-role"
}

export interface ComposerSenderIdentity {
  kind: ComposerSenderKind;
  email: string;
  name: string;
  label: string;
  roleType: string | null;
}

export enum AddresseeType {
  FIRST_NAME = "first-name",
  HI_ALL = "hi-all",
  NONE = "none"
}

export enum EventInclusionMode {
  NONE = "none",
  AUTO_INCLUDE = "auto-include",
  SINGLE_EVENT = "single-event"
}

export enum EventListingPreview {
  EMAIL = "email",
  PRINTABLE = "printable",
  DOCUMENT = "document"
}

export enum ProgrammeEventFormat {
  EMAIL = "email-layout",
  LISTING = "programme-listing",
  PRINT = "print-post",
  DETAILED = "detailed",
  COMPACT = "compact",
  CUSTOM = "custom"
}

export const EVENT_EMAIL_IMAGE_HEIGHT = 240;
export const PROGRAMME_EVENT_TEMPLATE_PATH_PREFIX = "fragments/templates/event-programme/";

export function eventEmailImageStyle(height = EVENT_EMAIL_IMAGE_HEIGHT): string {
  return `width:100%;max-width:100%;height:${height}px;object-fit:cover;object-position:center;display:block;border:0;`;
}

export const EVENT_EMAIL_IMAGE_STYLE = eventEmailImageStyle();

export enum EmailImageLayout {
  NATURAL = "natural",
  EVENT = "event"
}

export enum ProgrammeEventToken {
  TITLE = "title",
  DATE = "date",
  TIME = "time",
  END_TIME = "end-time",
  DISTANCE = "distance",
  GRADE = "grade",
  ASCENT = "ascent",
  SHAPE = "shape",
  LOCATION = "location",
  GRID_REFERENCE = "grid-reference",
  POSTCODE = "postcode",
  MAP = "map",
  CONTACT = "contact",
  CONTACT_NAME = "contact-name",
  CONTACT_PHONE = "contact-phone",
  CONTACT_EMAIL = "contact-email",
  EVENT_URL = "event-url",
  DESCRIPTION = "description",
  IMAGE = "image"
}

export enum MergeFieldAppearance {
  TEXT = "text",
  LINK = "link",
  IMAGE = "image"
}

export interface EmailComposerProgramme {
  templateId?: string | null;
  format: ProgrammeEventFormat;
  customTemplate: string;
  eventFormats: Record<string, ProgrammeEventFormat | null>;
  markdown: string | null;
  documentMarkdown?: string | null;
  layout?: CommitteeDocumentLayout;
  imageHeight?: number;
}

export interface ProgrammeEventSection {
  format: ProgrammeEventFormat;
  markdown: string;
}

export const PROGRAMME_EVENT_FORMATS = [
  {value: ProgrammeEventFormat.EMAIL, label: "Default layout"},
  {value: ProgrammeEventFormat.LISTING, label: "Programme listing (three columns)"},
  {value: ProgrammeEventFormat.PRINT, label: "Print / post"},
  {value: ProgrammeEventFormat.DETAILED, label: "Detailed"},
  {value: ProgrammeEventFormat.COMPACT, label: "Compact"},
  {value: ProgrammeEventFormat.CUSTOM, label: "Custom template"}
];

export const PROGRAMME_EVENT_TEMPLATES: Record<ProgrammeEventFormat, string> = {
  [ProgrammeEventFormat.EMAIL]: "{{image}}\n\n**{{title}}**\n\n{{date}} · {{time}} · {{distance}} · {{grade}}\n\n{{location}}\n\n{{grid-reference}} {{postcode}}\n\n{{contact-name}} · {{contact-phone}} · {{contact-email}}\n\n{{description}}\n\n{{event-url}}",
  [ProgrammeEventFormat.LISTING]: "| Date, start and distance | Walk and leader | Description |\n| --- | --- | --- |\n| {{date}}<br>{{time}}<br>{{grid-reference}}<br>{{distance}} | **{{title}}**<br>{{contact-name}} · {{contact-phone}} · {{contact-email}} | {{description}} |",
  [ProgrammeEventFormat.PRINT]: "<table role=\"presentation\" width=\"100%\" cellspacing=\"0\" cellpadding=\"0\" style=\"border-collapse:collapse;table-layout:fixed;width:100%\"><tr><td width=\"50%\" style=\"width:50%;padding:0 12px 4px 0;vertical-align:top\"><strong>{{date}} {{time}}</strong><br>{{grid-reference}} {{distance}}</td><td width=\"50%\" style=\"width:50%;padding:0 0 4px 12px;text-align:right;vertical-align:top\"><strong>{{title}}</strong><br>{{contact-name}} {{contact-phone}}</td></tr><tr><td colspan=\"2\"><hr></td></tr><tr><td colspan=\"2\" style=\"padding-top:8px;text-align:justify\">{{description}}</td></tr></table>",
  [ProgrammeEventFormat.DETAILED]: "## {{title}}\n\n**{{date}} · {{time}} · {{distance}}**\n\n{{location}}\n\n{{grid-reference}} {{postcode}}\n\n{{contact-name}} · {{contact-phone}} · {{contact-email}}\n\n{{description}}\n\n{{image}}",
  [ProgrammeEventFormat.COMPACT]: "### {{title}}\n\n{{date}} · {{time}} · {{distance}}\n\n{{grid-reference}} {{postcode}} · {{contact-name}} · {{contact-phone}} · {{contact-email}}",
  [ProgrammeEventFormat.CUSTOM]: "## {{title}}\n\n{{date}} · {{time}} · {{distance}}\n\n{{location}}\n\n{{grid-reference}} {{postcode}}\n\n{{contact-name}} · {{contact-phone}} · {{contact-email}}\n\n{{description}}"
};

export enum EmailCompositionKind {
  STANDARD = "standard",
  NEWSLETTER = "newsletter",
  RELEASE_NOTE_UPDATE = "release-note-update"
}

export enum NewsletterCadence {
  WEEKLY = "weekly",
  FORTNIGHTLY = "fortnightly",
  THREE_WEEKS = "three-weeks",
  MONTHLY = "monthly",
  QUARTERLY = "quarterly",
  PROGRAMME = "programme",
  CUSTOM = "custom"
}

export interface NewsletterCadenceOption {
  key: NewsletterCadence;
  label: string;
  periodLabel: string;
  days: number | null;
}

export const NEWSLETTER_CADENCE_OPTIONS: NewsletterCadenceOption[] = [
  { key: NewsletterCadence.WEEKLY, label: "Weekly", periodLabel: "the next week", days: 7 },
  { key: NewsletterCadence.FORTNIGHTLY, label: "Fortnightly", periodLabel: "the next fortnight", days: 14 },
  { key: NewsletterCadence.THREE_WEEKS, label: "Every three weeks", periodLabel: "the next three weeks", days: 21 },
  { key: NewsletterCadence.MONTHLY, label: "Monthly", periodLabel: "the next month", days: 30 },
  { key: NewsletterCadence.QUARTERLY, label: "Quarterly", periodLabel: "the next quarter", days: 91 },
  { key: NewsletterCadence.PROGRAMME, label: "Whole programme", periodLabel: "all future walks on the programme", days: null },
  { key: NewsletterCadence.CUSTOM, label: "Custom dates", periodLabel: "dates I choose", days: null }
];

export const DEFAULT_NEWSLETTER_CADENCE = NewsletterCadence.MONTHLY;

export const DEFAULT_RELEASE_NOTE_UPDATE_PERIOD_AMOUNT = 1;
export const DEFAULT_RELEASE_NOTE_UPDATE_PERIOD_UNIT = DateRangeUnit.MONTHS;

export enum NewsletterStartMode {
  PERIOD = "period",
  FREE_TEXT = "free-text",
  UPDATE = "update"
}

export interface NewsletterSettings {
  cadence: NewsletterCadence;
  previousNewsletterId: string | null;
  previousSentAt: number | null;
  previousWindowEnd: number | null;
  previouslyAnnouncedEventIds: string[];
  markNewEvents: boolean;
  guidance: string | null;
}

export interface PreviousNewsletter {
  id: string;
  title: string;
  sentAt: number | null;
  windowEnd: number | null;
  announcedEventIds: string[];
  selectedListId: number | null;
  cadence: NewsletterCadence | null;
}

export interface NewsletterWindow {
  fromMillis: number;
  toMillis: number;
  continuesPreviousWindow: boolean;
}

export interface ReleaseNoteUpdateSettings {
  profileId: string | null;
  periodAmount: number;
  periodUnit: DateRangeUnit;
  previousDigestId: string | null;
  previousSentAt: number | null;
  previousWindowEnd: number | null;
  previouslyIncludedPaths: string[];
  excludePreviouslyIncluded: boolean;
  includedPaths: string[];
  fromMillis: number | null;
  toMillis: number | null;
  guidance: string | null;
  indexPath: string | null;
  categories: ReleaseNoteUpdateCategory[];
  coverage: ReleaseNoteUpdateCoverage;
  maximumThemes: number;
  maximumSourcesPerTheme: number;
  writingRules: string;
  includeTechnicalChanges: boolean;
  includeImages: boolean;
}

export enum ReleaseNoteUpdateScope {
  BOTH = "both",
  EMAIL_ONLY = "email-only",
  NON_EMAIL_ONLY = "non-email-only"
}

export enum ReleaseNoteUpdateCoverage {
  COMPREHENSIVE = "comprehensive",
  HIGHLIGHTS = "highlights"
}

export enum ReleaseNoteUpdateCategory {
  EMAIL = "email",
  NON_EMAIL = "non-email",
  PLATFORM_MANAGEMENT = "platform-management"
}

export interface ReleaseNoteUpdateDefaults {
  categories: ReleaseNoteUpdateCategory[];
  coverage: ReleaseNoteUpdateCoverage;
  maximumThemes: number;
  maximumSourcesPerTheme: number;
  writingRules: string;
  includeTechnicalChanges: boolean;
  includeImages: boolean;
}

export interface ReleaseNoteUpdateProfile {
  id: string;
  name: string;
  periodAmount: number;
  periodUnit: DateRangeUnit;
  defaults: ReleaseNoteUpdateDefaults;
  recipientMode: RecipientMode;
  selectedListId: number | null;
}

export interface ReleaseNoteUpdateConfiguration {
  defaultProfileId: string;
  profiles: ReleaseNoteUpdateProfile[];
}

export interface ReleaseNoteUpdateOption<T> {
  value: T;
  label: string;
  hint: string;
}

export interface PreviousReleaseNoteUpdate {
  id: string;
  title: string;
  sentAt: number | null;
  windowEnd: number | null;
  includedPaths: string[];
  selectedListId: number | null;
  selectedMemberIds: string[];
  periodAmount: number | null;
  periodUnit: DateRangeUnit | null;
}

export interface ReleaseNoteUpdateWindow {
  fromMillis: number;
  toMillis: number;
  continuesPreviousWindow: boolean;
}

export enum SendingChannel {
  CAMPAIGN = "campaign",
  TRANSACTIONAL_BATCH = "transactional-batch"
}

export { BrandingMode };

export const BRANDING_MODE_OPTIONS: { key: BrandingMode; label: string; hint: string }[] = [
  { key: BrandingMode.BRANDED, label: "Branded", hint: `Full Ramblers template${EM_DASH_WITH_SPACES}banner, events, social links and footer` },
  { key: BrandingMode.UNBRANDED, label: "Unbranded", hint: `Plain rich-text${EM_DASH_WITH_SPACES}reads like a personal note, good for committee replies and one-to-few correspondence` }
];

export const UNBRANDED_HARD_CAP_RECIPIENTS = 50;
export const UNBRANDED_RECIPIENT_LIST_ERROR = "Unbranded emails can only use whole mailing lists whose members are all on the committee. Remove the list and select individual recipients, or switch to Branded.";
export const UNBRANDED_LONG_BODY_CHAR_THRESHOLD = 800;
export const REPLY_OR_FORWARD_SUBJECT_PATTERN = /^\s*(re|fwd?):/i;
export const PROMOTIONAL_LANGUAGE_PATTERN = /\b(donat\w*|fundrais\w*|charity|charities|appeal|raise[sd]?\s+(?:money|funds)|raising\s+(?:money|funds)|sponsor\w*|volunteer\w*|register\s+now|sign\s+up|register\s+(?:here|today)|join\s+us|support\s+(?:our|the)|in\s+aid\s+of|proceeds)\b/i;

export enum BatchSendStatus {
  IDLE = "idle",
  RUNNING = "running",
  COMPLETED = "completed",
  COMPLETED_WITH_ERRORS = "completed-with-errors",
  CANCELLED = "cancelled",
  FAILED = "failed"
}

export const BATCH_SEND_JOB_LOST_MESSAGE = "This send can no longer be tracked. Refresh the composer and try again. Recipients already sent cannot be recalled.";

export interface RecipientPreFilter {
  key: MemberSelection | null;
  label: string;
  hint?: string;
}

export const RECIPIENT_PRE_FILTERS: RecipientPreFilter[] = [
  { key: null, label: "Everyone with an email address" },
  { key: MemberSelection.RECENTLY_ADDED, label: "Recently added" },
  { key: MemberSelection.ADDED_IN_LAST_BULK_LOAD_MEMBERS, label: "Added in last bulk load" },
  { key: MemberSelection.MISSING_FROM_BULK_LOAD_MEMBERS, label: "Missing from bulk load" },
  { key: MemberSelection.EXPIRED_MEMBERS, label: "Expired members" },
  { key: MemberSelection.OPTED_OUT_ON_MAILING_LIST, label: "Opted out but on a mailing list" },
  { key: MemberSelection.NOT_ON_ANY_MAILING_LIST, label: "Not on any mailing list" },
  { key: MemberSelection.NEVER_LOGGED_IN, label: "Never logged in" },
  { key: MemberSelection.NOT_LOGGED_IN_RECENTLY, label: "Not logged in recently" },
  { key: MemberSelection.PROFILE_NOT_CONFIRMED, label: "Profile not confirmed" },
  { key: MemberSelection.WALK_LEADERS, label: "Walk leaders" },
  { key: MemberSelection.NO_HEAD_OFFICE_EMAIL, label: "No email address from Head office" }
];

export interface ArticleBlockImage {
  src: string;
  alt: string;
  width?: number;
  alignment: ArticleBlockImageAlignment;
  cropperPosition?: any;
}

export enum ArticleBlockImageAlignment {
  LEFT = "left",
  RIGHT = "right",
  CENTER = "center",
  FULL = "full"
}

export enum ArticleBlockPosition {
  ABOVE_EVENTS = "above-events",
  BELOW_EVENTS = "below-events"
}

export interface ValidationErrorWithLink {
  before: string;
  linkText: string;
  linkRouterLink: string;
  linkQueryParams: Record<string, string>;
  linkTarget?: string;
  after?: string;
}

export type ValidationError = string | ValidationErrorWithLink;

export interface ArticleBlock {
  id: string;
  position: ArticleBlockPosition;
  order: number;
  title?: string;
  markdown: string;
  image?: ArticleBlockImage;
  buttonText?: string;
  buttonUrl?: string;
  dividerAfter?: SectionDividerStyle;
  sourcePagePaths?: string[];
}

export enum SectionDividerStyle {
  NONE = "none",
  THIN_YELLOW = "thin-yellow",
  THICK_YELLOW = "thick-yellow",
  THIN_MINTCAKE = "thin-mintcake",
  THICK_MINTCAKE = "thick-mintcake",
  THIN_ROSYCHEEKS = "thin-rosycheeks",
  THICK_ROSYCHEEKS = "thick-rosycheeks",
  THIN_GRANITE = "thin-granite",
  DASHED_GREY = "dashed-grey"
}

export interface SectionDividerOption {
  key: SectionDividerStyle;
  label: string;
  cssBorder: string;
}

export const SECTION_DIVIDER_OPTIONS: SectionDividerOption[] = [
  { key: SectionDividerStyle.NONE, label: "None", cssBorder: "none" },
  { key: SectionDividerStyle.THIN_YELLOW, label: "Thin yellow", cssBorder: "1px solid #F9B104" },
  { key: SectionDividerStyle.THICK_YELLOW, label: "Thick yellow", cssBorder: "3px solid #F9B104" },
  { key: SectionDividerStyle.THIN_MINTCAKE, label: "Thin mintcake", cssBorder: "1px solid #9BC8AB" },
  { key: SectionDividerStyle.THICK_MINTCAKE, label: "Thick mintcake", cssBorder: "3px solid #9BC8AB" },
  { key: SectionDividerStyle.THIN_ROSYCHEEKS, label: "Thin rosycheeks", cssBorder: "1px solid #F6B09D" },
  { key: SectionDividerStyle.THICK_ROSYCHEEKS, label: "Thick rosycheeks", cssBorder: "3px solid #F6B09D" },
  { key: SectionDividerStyle.THIN_GRANITE, label: "Thin granite", cssBorder: "1px solid #1f2933" },
  { key: SectionDividerStyle.DASHED_GREY, label: "Dashed grey", cssBorder: "1px dashed #9ca3af" }
];

export interface RecipientFilterDecision {
  member: Member;
  reason?: string;
  filteredOut: boolean;
}

export interface PriorSendExclusion {
  memberId: string;
  name: string;
  sentAt: number;
}

export enum EmailComposerContextSource {
  COMMITTEE = "committee",
  GROUP_EVENT = "group-event",
  ADMIN = "admin",
  VOLUNTEER = "volunteer"
}

export interface EmailComposerContext {
  source?: EmailComposerContextSource;
  committeeFileSlug?: string;
  sourcePagePath?: string;
  sourcePageTitle?: string;
  groupEventId?: string;
  prefilledTitle?: string;
  prefilledBody?: string;
  volunteerAudience?: VolunteerAudienceCriteria;
}

export interface EmailComposerState {
  context: EmailComposerContext;
  compositionKind: EmailCompositionKind;
  newsletter: NewsletterSettings | null;
  releaseNoteUpdate: ReleaseNoteUpdateSettings | null;
  brandingMode: BrandingMode;
  unbrandedSenderRoleType: string | null;
  unbrandedSenderEmail: string | null;
  brandedSenderEmail: string | null;
  recipientMode: RecipientMode;
  recipientAddressMode: RecipientAddressMode;
  selectedListId: number | null;
  narrowListId: number | null;
  selectedMemberIds: string[];
  externalRecipients: ComposerExternalRecipient[];
  ccRecipients: ComposerExternalRecipient[];
  bccRecipients: ComposerExternalRecipient[];
  preFilterKey: MemberSelection | null;
  notificationConfig: NotificationConfig | null;
  notificationConfigListing: NotificationConfigListing | null;
  bannerId: string | null;
  subject: string;
  showTitle: boolean;
  addresseeType: AddresseeType;
  introMarkdown: string;
  signoffTextMarkdown: string;
  signoffRoles: string[];
  articleBlocks: ArticleBlock[];
  attachmentUrl: string | null;
  attachmentFilename: string | null;
  attachments: EmailAttachment[];
  sendingChannel: SendingChannel;
  eventInclusion: EventInclusionMode;
  groupEventsFilter: GroupEventsFilter | null;
  groupEvents: GroupEventSummary[];
  programme?: EmailComposerProgramme | null;
  singleEvent: ExtendedGroupEvent | null;
  introDividerAfter: SectionDividerStyle;
  eventsDividerAfter: SectionDividerStyle;
  signoffDividerAfter: SectionDividerStyle;
  betweenArticlesDivider: SectionDividerStyle;
  betweenEventsDivider: SectionDividerStyle;
  fragmentOrder: ComposerFragment[];
  inboxReplyContext: InboxReplyOutboundContextLike | null;
}

export enum EmailComposerFragmentOrderField {
  ARTICLE_BLOCKS = "articleBlocks",
  INTRO_DIVIDER_AFTER = "introDividerAfter",
  EVENTS_DIVIDER_AFTER = "eventsDividerAfter",
  SIGNOFF_DIVIDER_AFTER = "signoffDividerAfter",
  BETWEEN_ARTICLES_DIVIDER = "betweenArticlesDivider"
}

export type EmailComposerFragmentOrderState = Pick<EmailComposerState, EmailComposerFragmentOrderField>;

export enum ComposerFragmentKind {
  INTRO = "intro",
  ARTICLE = "article",
  EVENTS = "events",
  SIGNOFF = "signoff",
  TEMPLATE_CONTENT = "template-content",
  MULTI_COLUMN = "multi-column",
  DIVIDER = "divider",
  COMMITTEE_FILE = "committee-file"
}

export const EXPANDABLE_FRAGMENT_KINDS: ReadonlySet<ComposerFragmentKind> = new Set([
  ComposerFragmentKind.INTRO,
  ComposerFragmentKind.SIGNOFF,
  ComposerFragmentKind.ARTICLE,
  ComposerFragmentKind.MULTI_COLUMN,
  ComposerFragmentKind.EVENTS,
  ComposerFragmentKind.TEMPLATE_CONTENT,
  ComposerFragmentKind.COMMITTEE_FILE
]);

export enum CommitteeFileEmailInclude {
  LINK = "link",
  CONTENT = "content",
  BOTH = "both"
}

export interface ComposerFragment {
  kind: ComposerFragmentKind;
  id: string;
  dividerAfter: SectionDividerStyle;
  columns?: ComposerFragment[][];
  columnGapPx?: number;
  committeeFileIds?: string[];
  committeeFileInclude?: CommitteeFileEmailInclude;
}

export const DEFAULT_COLUMN_GAP_PX = 16;

export interface ComposerExternalRecipient {
  email: string;
  name?: string;
  existingId?: string;
  memberId?: string;
  committeeRoleType?: string;
  committeeRoleLabel?: string;
  exactAddress?: boolean;
  saveForReuse?: boolean;
  listId?: number;
  listCount?: number;
  filterKey?: MemberSelection;
  fromBulkAudience?: boolean;
  searchText?: string;
}

export interface ParsedMailbox {
  name: string;
  email: string;
}

export enum RecipientDraftOutcomeKind {
  EMPTY = "empty",
  INVALID = "invalid",
  PENDING_NAME = "pending-name",
  ADD = "add"
}

export type RecipientDraftOutcome =
  | {kind: RecipientDraftOutcomeKind.EMPTY}
  | {kind: RecipientDraftOutcomeKind.INVALID}
  | {kind: RecipientDraftOutcomeKind.PENDING_NAME; name: string; email: string}
  | {kind: RecipientDraftOutcomeKind.ADD; mailboxes: ParsedMailbox[]};

export enum RecipientField {
  TO = "to",
  CC = "cc",
  BCC = "bcc"
}

export interface RecipientFieldConfig {
  key: RecipientField;
  label: string;
  hint: string;
}

export interface ResolvedSenderAddresses {
  sender: EmailAddress;
  replyTo: EmailAddress | null;
  bcc: EmailAddress[];
  senderRoleType: string | null;
}

export interface BatchRecipientAudiences {
  to: ComposerAudienceDefinition[];
  cc: ComposerAudienceDefinition[];
  bcc: ComposerAudienceDefinition[];
}

export interface BatchRecipientSelection {
  audiences: BatchRecipientAudiences;
  memberIds: string[];
  externalRecipients: ComposerExternalRecipient[];
  ccRecipients: ComposerExternalRecipient[];
  bccRecipients: ComposerExternalRecipient[];
}

export interface BatchTransactionalSendRequest {
  audiences?: BatchRecipientAudiences;
  recipientListIds?: number[];
  preFilterKey?: MemberSelection | null;
  notificationConfigId?: string;
  bannerId: string | null;
  subject: string;
  showTitle?: boolean;
  addresseeType: AddresseeType;
  signoffRoles: string[];
  htmlBody: string;
  htmlBodyTop?: string;
  htmlBodyBottom?: string;
  attachmentUrl?: string;
  attachments?: EmailAttachment[];
  memberIds: string[];
  narrowListId?: number | null;
  externalRecipients?: ComposerExternalRecipient[];
  ccRecipients?: ComposerExternalRecipient[];
  bccRecipients?: ComposerExternalRecipient[];
  senderRoleOverride?: string;
  replyToRoleOverride?: string;
  bccRolesOverride?: string[];
  brandingMode?: BrandingMode;
  recipientMode?: RecipientMode;
  compositionKind?: EmailCompositionKind;
  unbrandedSenderRoleType?: string;
  unbrandedSenderEmail?: string;
  senderEmailOverride?: string;
  senderNameOverride?: string;
  useCommitteeRoleAddresses?: boolean;
  sharedToRecipients?: boolean;
  sharedMemberRecipientsAsBcc?: boolean;
  inboxReplyContext?: InboxReplyOutboundContextLike;
}

export interface SharedRecipientHeaderOptions {
  memberRecipients: EmailAddress[];
  externalToRecipients: EmailAddress[];
  existingBccRecipients: EmailAddress[];
  memberRecipientsAsBcc: boolean;
}

export interface SharedRecipientHeaders {
  to: EmailAddress[];
  bcc: EmailAddress[];
}

export interface InboxReplyOutboundContextLike {
  threadId: string;
  aliasId: string;
  senderRoleType: string;
  mailboxConnectionId: string;
  inboxMessageId: string;
  inReplyTo: string;
  references: string[];
}

export enum BatchSendEntryStatus {
  Pending = "pending",
  Sent = "sent",
  Failed = "failed",
  Skipped = "skipped",
}

export interface BatchSendProgressEntry {
  memberId: string;
  email: string;
  fullName: string;
  status: BatchSendEntryStatus;
  errorMessage?: string;
  note?: string;
  sentAt?: number;
  notEmailable?: boolean;
}

export interface BatchSendProgressWatch {
  jobId: string;
  unsubscribe?: boolean;
}

export interface BatchSendProgressEvent {
  jobId: string;
  progress?: BatchSendProgress;
  snapshot: boolean;
  error?: {status: number; message: string};
}

export interface BatchSendDetailRow {
  id: string;
  fullName: string;
  email: string;
  status: string;
  notes: string;
}

export interface BatchSendProgress {
  ccRecipients?: ComposerExternalRecipient[];
  bccRecipients?: ComposerExternalRecipient[];
  requestedBy?: string | null;
  currentEntry?: BatchSendProgressEntry | null;
  jobId: string;
  status: BatchSendStatus;
  totalRecipients: number;
  sentCount: number;
  failedCount: number;
  skippedCount: number;
  startedAt: number;
  completedAt?: number;
  entries: BatchSendProgressEntry[];
  errorMessage?: string;
}

export interface BatchSendStartResponse {
  jobId: string;
  totalRecipients: number;
}

export interface BatchSendStatusResponse extends BatchSendProgress {}

export interface BatchSendApiResponse extends ApiResponse {
  request: any;
  response: BatchSendProgress | BatchSendStartResponse;
}

export interface RenderedMemberSelections {
  selections: MemberFilterSelection[];
  filteredOut: RecipientFilterDecision[];
}

export interface RenderedListPreview {
  list: ListInfo;
  total: number;
}

export const ADDRESSEE_OPTIONS: { key: AddresseeType; label: string; placeholder: string }[] = [
  { key: AddresseeType.FIRST_NAME, label: "Hi {{firstName}},", placeholder: "Hi {{params.memberMergeFields.FNAME}}," },
  { key: AddresseeType.HI_ALL, label: "Hi all,", placeholder: "Hi all," },
  { key: AddresseeType.NONE, label: "No greeting", placeholder: "" }
];

export interface ComposerPreviewRequest {
  templateId?: number;
  bannerId: string | null;
  subject: string;
  addresseeType: AddresseeType;
  signoffRoles: string[];
  bodyContentHtml: string;
}

export interface MemberMergeFieldHint {
  token: string;
  label: string;
  example?: string;
  appearance?: MergeFieldAppearance;
}

export const PROGRAMME_EVENT_MERGE_FIELDS: MemberMergeFieldHint[] = [
  {token: `{{${ProgrammeEventToken.TITLE}}}`, label: "Title", example: "Hillside Park"},
  {token: `{{${ProgrammeEventToken.DATE}}}`, label: "Date", example: "Sunday, 8 November 2026"},
  {token: `{{${ProgrammeEventToken.TIME}}}`, label: "Time", example: "10:00 am"},
  {token: `{{${ProgrammeEventToken.END_TIME}}}`, label: "End time", example: "4:00 pm"},
  {token: `{{${ProgrammeEventToken.DISTANCE}}}`, label: "Distance", example: "11.5 mi / 18.51 km"},
  {token: `{{${ProgrammeEventToken.GRADE}}}`, label: "Grade", example: "Moderate"},
  {token: `{{${ProgrammeEventToken.ASCENT}}}`, label: "Ascent", example: "450 ft / 137 m"},
  {token: `{{${ProgrammeEventToken.SHAPE}}}`, label: "Shape", example: "Circular"},
  {token: `{{${ProgrammeEventToken.LOCATION}}}`, label: "Location", example: "Hillside Park car park"},
  {token: `{{${ProgrammeEventToken.GRID_REFERENCE}}}`, label: "Grid reference", example: "TQ123456", appearance: MergeFieldAppearance.LINK},
  {token: `{{${ProgrammeEventToken.POSTCODE}}}`, label: "Postcode", example: "TN30 6LA", appearance: MergeFieldAppearance.LINK},
  {token: `{{${ProgrammeEventToken.MAP}}}`, label: "Map", example: "Map", appearance: MergeFieldAppearance.LINK},
  {token: `{{${ProgrammeEventToken.CONTACT_NAME}}}`, label: "Contact name", example: "Alex Reed"},
  {token: `{{${ProgrammeEventToken.CONTACT_PHONE}}}`, label: "Contact phone", example: "01234 567890"},
  {token: `{{${ProgrammeEventToken.CONTACT_EMAIL}}}`, label: "Contact email", example: "alex.reed@example.com", appearance: MergeFieldAppearance.LINK},
  {token: `{{${ProgrammeEventToken.EVENT_URL}}}`, label: "Event page", example: "Event page", appearance: MergeFieldAppearance.LINK},
  {token: `{{${ProgrammeEventToken.DESCRIPTION}}}`, label: "Description", example: "A circular walk through woodland and farmland."},
  {token: `{{${ProgrammeEventToken.IMAGE}}}`, label: "Image", appearance: MergeFieldAppearance.IMAGE}
];

export const MERGE_FIELD_HINTS: MemberMergeFieldHint[] = [
  { token: mergeFieldToken(MergeFieldParamsGroup.MEMBER, MemberMergeField.FNAME), label: "First name" },
  { token: mergeFieldToken(MergeFieldParamsGroup.MEMBER, MemberMergeField.LNAME), label: "Last name" },
  { token: mergeFieldToken(MergeFieldParamsGroup.MEMBER, MemberMergeField.FULL_NAME), label: "Full name" },
  { token: mergeFieldToken(MergeFieldParamsGroup.MEMBER, MemberMergeField.EMAIL), label: "Email" },
  { token: mergeFieldToken(MergeFieldParamsGroup.MEMBER, MemberMergeField.MEMBER_NUM), label: "Membership number" },
  { token: mergeFieldToken(MergeFieldParamsGroup.SYSTEM, SystemMergeField.APP_SHORTNAME), label: "Group short name" },
  { token: mergeFieldToken(MergeFieldParamsGroup.SYSTEM, SystemMergeField.APP_LONGNAME), label: "Group long name" }
];

export interface MergeFieldGroup {
  group: string;
  fields: MemberMergeFieldHint[];
}

export const LINK_DESTINATIONS: MemberMergeFieldHint[] = [
  { token: mergeFieldToken(MergeFieldParamsGroup.SYSTEM, SystemMergeField.APP_URL), label: "Website home" },
  { token: mergeFieldToken(MergeFieldParamsGroup.SYSTEM, SystemMergeField.WALKS_URL), label: "Walks programme" },
  { token: mergeFieldToken(MergeFieldParamsGroup.SYSTEM, SystemMergeField.SOCIAL_EVENTS_URL), label: "Social events" },
  { token: mergeFieldToken(MergeFieldParamsGroup.SYSTEM, SystemMergeField.PW_RESET_LINK), label: "Account activation link" },
  { token: mergeFieldToken(MergeFieldParamsGroup.SYSTEM, SystemMergeField.FACEBOOK_URL), label: "Facebook page" },
  { token: mergeFieldToken(MergeFieldParamsGroup.SYSTEM, SystemMergeField.TWITTER_URL), label: "Twitter / X page" },
  { token: mergeFieldToken(MergeFieldParamsGroup.SYSTEM, SystemMergeField.INSTAGRAM_URL), label: "Instagram page" }
];

export const MERGE_FIELD_CATALOGUE: MergeFieldGroup[] = [
  {
    group: "Member details",
    fields: [
      { token: mergeFieldToken(MergeFieldParamsGroup.MEMBER, MemberMergeField.FNAME), label: "First name" },
      { token: mergeFieldToken(MergeFieldParamsGroup.MEMBER, MemberMergeField.LNAME), label: "Last name" },
      { token: mergeFieldToken(MergeFieldParamsGroup.MEMBER, MemberMergeField.FULL_NAME), label: "Full name" },
      { token: mergeFieldToken(MergeFieldParamsGroup.MEMBER, MemberMergeField.EMAIL), label: "Email address" },
      { token: mergeFieldToken(MergeFieldParamsGroup.MEMBER, MemberMergeField.MEMBER_NUM), label: "Membership number" },
      { token: mergeFieldToken(MergeFieldParamsGroup.MEMBER, MemberMergeField.USERNAME), label: "Username" },
      { token: mergeFieldToken(MergeFieldParamsGroup.MEMBER, MemberMergeField.MEMBER_EXP), label: "Membership expiry date" }
    ]
  },
  {
    group: "Registered office",
    fields: [
      { token: "{{params.accountMergeFields.REGISTERED_OFFICE}}", label: "Full registered office" },
      { token: "{{params.accountMergeFields.STREET}}", label: "Street" },
      { token: "{{params.accountMergeFields.TOWN}}", label: "Town" },
      { token: "{{params.accountMergeFields.POSTCODE}}", label: "Postcode" }
    ]
  },
  {
    group: "Group & website",
    fields: [
      { token: mergeFieldToken(MergeFieldParamsGroup.SYSTEM, SystemMergeField.APP_SHORTNAME), label: "Group short name" },
      { token: mergeFieldToken(MergeFieldParamsGroup.SYSTEM, SystemMergeField.APP_LONGNAME), label: "Group long name" },
      { token: mergeFieldToken(MergeFieldParamsGroup.SYSTEM, SystemMergeField.APP_URL), label: "Website address" },
      { token: mergeFieldToken(MergeFieldParamsGroup.SYSTEM, SystemMergeField.WALKS_URL), label: "Walks programme address" },
      { token: mergeFieldToken(MergeFieldParamsGroup.SYSTEM, SystemMergeField.SOCIAL_EVENTS_URL), label: "Social events address" },
      { token: mergeFieldToken(MergeFieldParamsGroup.SYSTEM, SystemMergeField.PW_RESET_LINK), label: "Account activation link" },
      { token: mergeFieldToken(MergeFieldParamsGroup.SYSTEM, SystemMergeField.FACEBOOK_URL), label: "Facebook page" },
      { token: mergeFieldToken(MergeFieldParamsGroup.SYSTEM, SystemMergeField.TWITTER_URL), label: "Twitter / X page" },
      { token: mergeFieldToken(MergeFieldParamsGroup.SYSTEM, SystemMergeField.INSTAGRAM_URL), label: "Instagram page" }
    ]
  }
];

export const VOLUNTEER_MERGE_FIELD_CATALOGUE: MergeFieldGroup[] = [
  {
    group: "Volunteer assignments",
    fields: [
      { token: "{{params.volunteerMergeFields.ROLES}}", label: "Roles held" },
      { token: "{{params.volunteerMergeFields.PARISH_COUNT}}", label: "Number of parishes" },
      { token: "{{params.volunteerMergeFields.PARISH_NAMES}}", label: "Parish names" },
      { token: "{{params.volunteerMergeFields.PARISH_TABLE}}", label: "Assigned parishes table" },
      { token: "{{params.volunteerMergeFields.COUNTERPART_TABLE}}", label: "Counterpart officers table" },
      { token: "{{params.volunteerMergeFields.AUTHORITIES}}", label: "Local authorities" },
      { token: "{{params.volunteerMergeFields.SECTORS}}", label: "Sectors" },
      { token: "{{params.volunteerMergeFields.ROW_GROUPS}}", label: "Rights-of-way groups" },
      { token: "{{params.volunteerMergeFields.COVER}}", label: "Cover type" },
      { token: "{{params.volunteerMergeFields.EARLIEST_START}}", label: "Earliest assignment start date" }
    ]
  }
];

export const BOOKING_MERGE_FIELD_CATALOGUE: MergeFieldGroup[] = [
  {
    group: "Booking",
    fields: [
      { token: "{{params.bookingMergeFields.ATTENDEE_NAME}}", label: "Attendee name" },
      { token: "{{params.bookingMergeFields.EVENT_TITLE}}", label: "Event title" },
      { token: "{{params.bookingMergeFields.EVENT_DATE}}", label: "Event date" },
      { token: "{{params.bookingMergeFields.EVENT_LINK}}", label: "Event page link" },
      { token: "{{params.bookingMergeFields.ATTENDEE_LIST}}", label: "Attendee list" },
      { token: "{{params.bookingMergeFields.PLACES_COUNT}}", label: "Places count" }
    ]
  }
];

export interface ComposerEmailRequestBuild {
  subject: string;
  htmlBody: string;
  signoffRoles: string[];
  params?: SendSmtpEmailParams;
}

export const EMAIL_COMPOSER_STEPS: EmailComposerStep[] = [
  { key: EmailComposerStepKey.TEMPLATE, label: "Sender & Template", hint: "Choose who it's from and the visual template" },
  { key: EmailComposerStepKey.RECIPIENTS, label: "Recipients", hint: "Choose who receives this email" },
  { key: EmailComposerStepKey.COMPOSE, label: "Compose", hint: "Write the message and add article blocks" },
  { key: EmailComposerStepKey.EVENTS, label: "Events", hint: "Attach upcoming events or a single event" },
  { key: EmailComposerStepKey.REVIEW, label: "Preview & Review", hint: "Check the email or printable PDF before sending" },
  { key: EmailComposerStepKey.SEND, label: "Send", hint: "Send and track delivery progress" }
];

export enum EmailCompositionStatus {
  Draft = "draft",
  Sent = "sent",
}

export interface EmailCompositionDocument {
  id?: string;
  ownerMemberId: string;
  status: EmailCompositionStatus;
  kind: EmailCompositionKind;
  shared: boolean;
  title: string;
  state: any;
  createdAt: number;
  updatedAt: number;
  updatedBy: string;
  sentAt?: number;
  sentRecipientCount?: number;
}

export interface EmailCompositionSummary {
  id: string;
  ownerMemberId: string;
  status: EmailCompositionStatus;
  kind: EmailCompositionKind;
  shared: boolean;
  title: string;
  savedAt: number;
  sentAt?: number;
  sentRecipientCount?: number;
}

export interface EmailComposition extends EmailCompositionSummary {
  state: EmailComposerState;
}

export interface EmailCompositionDocumentDto {
  id: string;
  ownerMemberId: string;
  status: EmailCompositionStatus;
  kind: EmailCompositionKind;
  shared: boolean;
  title: string;
  state: EmailComposerState;
  createdAt: number;
  updatedAt: number;
  sentAt?: number;
  sentRecipientCount?: number;
}

export interface EmailCompositionSummaryDto {
  id: string;
  ownerMemberId: string;
  status: EmailCompositionStatus;
  kind: EmailCompositionKind;
  shared: boolean;
  title: string;
  createdAt: number;
  updatedAt: number;
  sentAt?: number;
  sentRecipientCount?: number;
}

export interface EmailCompositionListResponse extends ApiResponse {
  response: EmailCompositionDocumentDto[];
}

export interface EmailCompositionSingleResponse extends ApiResponse {
  response: EmailCompositionDocumentDto;
}

export interface EmailCompositionSummaryListResponse extends ApiResponse {
  response: EmailCompositionSummaryDto[];
}

export enum DateInputMode {
  Slider = "slider",
  Pickers = "pickers"
}

export enum DragHoverPosition {
  Before = "before",
  After = "after"
}

export enum PreviewStepDirection {
  First = "first",
  Prev = "prev",
  Next = "next",
  Last = "last"
}

export enum SideImagePlacement {
  Left = "left",
  Right = "right"
}

export interface EmailComposerFragmentBodyContext {
  $implicit: ComposerFragment;
}

export enum EmailComposerUpdateSettingsMode {
  SETUP = "setup",
  COMPOSE = "compose",
  PREVIOUS = "previous"
}

export interface EmailComposerRecipientEntry {
  name: string;
  member?: Member;
  external?: ComposerExternalRecipient;
}

export interface UnavailableRecipient {
  member: Member;
  email?: string;
  reason: string;
}

export interface UnavailableRecipientsSnapshot {
  entries: EmailComposerRecipientEntry[];
  key: string;
  unavailable: UnavailableRecipient[];
  reasons: Record<string, string>;
}

export const NO_UNAVAILABLE_RECIPIENTS: UnavailableRecipientsSnapshot = {entries: [], key: "", unavailable: [], reasons: {}};

export enum EmailComposerDraftingMode {
  INTRO = "intro",
  EVENT_SETTINGS = "event-settings"
}

export interface ParsedEmailPaste {
  to: ParsedMailbox[];
  cc: ParsedMailbox[];
  subject: string | null;
  body: string;
  forwardedHeaderLines: string[];
}

export enum MemberSendBlockReason {
  BLOCKED = "blocked",
  UNSUBSCRIBED_FROM_LIST = "unsubscribed-from-list",
  UNSUBSCRIBED_FROM_ALL = "unsubscribed-from-all",
  DO_NOT_EMAIL = "do-not-email",
  NO_MARKETING_CONSENT = "no-marketing-consent",
  NOT_CURRENT_MEMBER = "not-current-member"
}

export interface MemberSendRules {
  respectEmailBlocks: boolean;
  respectDoNotEmail: boolean;
  respectHeadOfficeConsent: boolean;
  referenceListId: number | null;
}

export const MEMBER_SEND_BLOCK_REASON_DESCRIPTIONS: Record<MemberSendBlockReason, string> = {
  [MemberSendBlockReason.BLOCKED]: "Blocked from email",
  [MemberSendBlockReason.UNSUBSCRIBED_FROM_LIST]: "Already unsubscribed from this mailing list",
  [MemberSendBlockReason.UNSUBSCRIBED_FROM_ALL]: "Already unsubscribed from all mailing lists",
  [MemberSendBlockReason.DO_NOT_EMAIL]: "Marked Do Not Email by Head office",
  [MemberSendBlockReason.NO_MARKETING_CONSENT]: "No Head office marketing consent",
  [MemberSendBlockReason.NOT_CURRENT_MEMBER]: "Suspended, lapsed or not a member of this group"
};

export const MEMBER_SEND_BLOCK_REASON_LABELS: Record<MemberSendBlockReason, string> = {
  [MemberSendBlockReason.BLOCKED]: "is blocked from email",
  [MemberSendBlockReason.UNSUBSCRIBED_FROM_LIST]: "has unsubscribed from email",
  [MemberSendBlockReason.UNSUBSCRIBED_FROM_ALL]: "has unsubscribed from email",
  [MemberSendBlockReason.DO_NOT_EMAIL]: "is marked Do Not Email by Head office",
  [MemberSendBlockReason.NO_MARKETING_CONSENT]: "has not given Head office marketing consent",
  [MemberSendBlockReason.NOT_CURRENT_MEMBER]: "is suspended, lapsed or not a member of this group"
};

export interface MemberSelectionWindow {
  noDateFilter: boolean;
  windowStart: number;
  today: number;
}

export interface WalkLeaderSelection {
  source: WalkLeaderSource;
  ids: string[];
}

export interface MemberSelectionContext {
  bulkLoadDateMap: MemberBulkLoadDateMap | null;
  lastLoginTimes: Record<string, number> | null;
  walkLeaders: WalkLeaderSelection | null;
  noHeadOfficeEmailMembershipNumbers: string[] | null;
}

export enum ComposerAudienceScope {
  EVERYONE = "everyone",
  MAILING_LIST = "mailing-list",
  MEMBER_FILTER = "member-filter",
  NAMED_MEMBERS = "named-members"
}

export interface ComposerAudienceDefinition {
  scope: ComposerAudienceScope;
  recipientMode: RecipientMode;
  notificationConfigId?: string | null;
  listId?: number | null;
  preFilterKey?: MemberSelection | null;
  narrowListId?: number | null;
  memberIds?: string[];
  excludedMemberIds?: string[];
}

export interface ComposerAudienceUnavailableCount {
  reason: MemberSendBlockReason;
  count: number;
}

export interface ComposerAudienceSummary {
  total: number;
  sendable: number;
  unavailable: ComposerAudienceUnavailableCount[];
}

export enum ComposerAudienceSortField {
  NAME = "name",
  EMAIL = "email"
}

export interface ComposerAudiencePageRequest {
  definition: ComposerAudienceDefinition;
  page: number;
  pageSize: number;
  search?: string;
  sortField?: ComposerAudienceSortField;
  sortDescending?: boolean;
}

export interface ComposerAudienceRow {
  memberId: string;
  name: string;
  email: string;
  unavailableReason: MemberSendBlockReason | null;
}

export interface ComposerAudiencePage {
  rows: ComposerAudienceRow[];
  total: number;
  page: number;
  pageSize: number;
}

export interface ComposerMemberSearchResult {
  memberId: string;
  name: string;
  email: string;
}

export interface ComposerListCount {
  listId: number;
  subscriberCount: number;
  committeeOnly: boolean;
}

export const COMPOSER_AUDIENCE_MAX_PAGE_SIZE = 200;
export const COMPOSER_MEMBER_SEARCH_LIMIT = 20;

export interface ComposerMemberSearchResponse extends ApiResponse {
  response: ComposerMemberSearchResult[];
}

export interface ComposerFilterSelectionRequest {
  notificationConfigId?: string | null;
  recipientMode: RecipientMode;
  preFilterKey?: MemberSelection | null;
  narrowListId?: number | null;
  includeAlreadySent?: boolean;
  keepMemberIds?: string[];
}

export type ComposerFilterSelectionSettings = Partial<Pick<NotificationConfig, "defaultMemberSelection" | "postSendActions">>;

export interface ComposerFilterSelection {
  candidateCount: number;
  memberIds: string[];
  keptMemberIds: string[];
  priorSendExclusions: PriorSendExclusion[];
}

export interface ComposerFilterSelectionResponse extends ApiResponse {
  response: ComposerFilterSelection;
}

export interface ComposerListCountsResponse extends ApiResponse {
  response: ComposerListCount[];
}

export const COMPOSER_MEMBER_FIELDS: Record<string, 1> = {
  firstName: 1,
  lastName: 1,
  displayName: 1,
  nameAlias: 1,
  userName: 1,
  email: 1,
  groupMember: 1,
  committee: 1,
  contactId: 1,
  emailBlock: 1,
  emailMarketingConsent: 1,
  doNotEmail: 1,
  teamEmailsIgnoredReason: 1,
  "mail.subscriptions": 1,
  createdDate: 1,
  updatedDate: 1,
  membershipExpiryDate: 1,
  membershipNumber: 1,
  memberStatus: 1,
  memberTerm: 1
};

export const COMPOSER_MEMBER_LOOKUP_LIMIT = 1000;

export interface ComposerMemberLookupRequest {
  memberIds?: string[];
  emails?: string[];
  committee?: boolean;
}

export interface ComposerMembersResponse extends ApiResponse {
  response: Member[];
}

export interface ComposerMemberIdsResponse extends ApiResponse {
  response: string[];
}

export interface ComposerAudienceSummaryResponse extends ApiResponse {
  response: ComposerAudienceSummary;
}

export interface ComposerAudiencePageResponse extends ApiResponse {
  response: ComposerAudiencePage;
}

export interface ComposerHeaderExpansion {
  recipients: ComposerExternalRecipient[];
  unresolvedMemberIds: string[];
  pendingSets: boolean;
}

export interface MergeFieldLink {
  raw: string;
  label: string;
  href: string;
}
