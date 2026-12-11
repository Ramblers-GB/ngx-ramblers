import { Identifiable } from "./api-response.model";
import { InboxAddress, InboxAttachment, InboxMessageDirection } from "./inbox.model";

export enum InboxImportStatus {
  REHEARSING = "rehearsing",
  REHEARSED = "rehearsed",
  RUNNING = "running",
  STOPPING = "stopping",
  STOPPED = "stopped",
  COMPLETED = "completed",
  FAILED = "failed",
  REMOVING = "removing",
  REMOVED = "removed"
}

export enum InboxImportFolderAction {
  INBOX = "inbox",
  SENT = "sent",
  DRAFTS = "drafts",
  FOLDER = "folder",
  SKIP = "skip"
}

export enum FolderCopyState {
  DONE = "done",
  CURRENT = "current",
  WAITING = "waiting"
}

export enum InboxImportFolderSortField {
  ACTIVITY = "activityRank",
  PATH = "path",
  MESSAGES = "messageCount",
  SIZE = "sizeBytes",
  ALREADY_HERE = "alreadyInNgx",
  ACTION = "action",
  COPIED = "copied"
}

export enum InboxImportSpecialUse {
  INBOX = "\\Inbox",
  SENT = "\\Sent",
  DRAFTS = "\\Drafts",
  TRASH = "\\Trash",
  JUNK = "\\Junk",
  ALL = "\\All",
  ARCHIVE = "\\Archive",
  FLAGGED = "\\Flagged"
}

export interface InboxImportSource {
  host: string;
  port: number;
  secure: boolean;
  username: string;
}

export interface InboxImportSourceFolder {
  path: string;
  delimiter: string;
  specialUse: string | null;
  noSelect: boolean;
  messageCount: number;
  uidValidity: string | null;
  sizeBytes: number | null;
}

export interface InboxImportFolderPlan extends InboxImportSourceFolder {
  action: InboxImportFolderAction;
  destinationPath: string | null;
  alreadyInNgx: number;
  copied: number;
  skipped: number;
  failed: number;
  lastUid: number;
  failedUids?: number[];
}

export interface InboxImportFolderRow extends InboxImportFolderPlan {
  activityRank: number;
}

export interface InboxImportTotals {
  messages: number;
  toCopy: number;
  alreadyInNgx: number;
  copied: number;
  skipped: number;
  failed: number;
  sizeBytes: number;
}

export interface InboxImport extends Identifiable {
  tenantSlug: string;
  roleType: string;
  source: InboxImportSource;
  passwordEncrypted?: string | null;
  status: InboxImportStatus;
  folders: InboxImportFolderPlan[];
  destinationFolderId?: string | null;
  totals: InboxImportTotals;
  currentFolderPath: string | null;
  createdAt: number;
  createdByMemberId: string | null;
  updatedAt: number;
  rehearsedAt: number | null;
  startedAt: number | null;
  finishedAt: number | null;
  error: string | null;
  lastErrors: string[];
  hasPassword?: boolean;
}

export interface InboxImportRequest {
  roleType: string;
  host: string;
  port: number;
  secure: boolean;
  username: string;
  password: string;
}

export interface InboxImportFolderActionChange {
  path: string;
  action: InboxImportFolderAction;
}

export interface InboxImportStartRequest {
  folders: InboxImportFolderActionChange[];
  destinationFolderId?: string | null;
  password?: string | null;
}

export interface InboxImportsResponse {
  imports: InboxImport[];
}

export const INBOX_IMPORT_DEFAULT_PORT = 993;
export const INBOX_IMPORT_MAX_ERRORS = 20;
export const INBOX_IMPORT_ACTIVE_STATUSES: InboxImportStatus[] = [InboxImportStatus.REHEARSING, InboxImportStatus.RUNNING, InboxImportStatus.STOPPING, InboxImportStatus.REMOVING];

export enum InboxImportOutcome {
  COPIED = "copied",
  SKIPPED = "skipped",
  FAILED = "failed"
}

export interface InboxImportMessageOutcome {
  outcome: InboxImportOutcome;
  error: string | null;
}

export enum InboxImportSignIn {
  PASSWORD = "password",
  APP_PASSWORD = "app-password",
  PASSWORD_REFUSED = "password-refused"
}

export enum InboxImportDetectionSource {
  KNOWN_ADDRESS = "known-address",
  MAIL_SERVERS = "mail-servers",
  SERVICE_RECORD = "service-record",
  MAIL_DIRECTORY = "mail-directory"
}

export interface InboxImportMailProvider {
  label: string;
  host: string;
  domains: string[];
  mailServerSuffixes: string[];
  signIn: InboxImportSignIn;
}

export interface InboxImportHostDetection {
  domain: string;
  host: string | null;
  port: number;
  provider: string | null;
  signIn: InboxImportSignIn;
  source: InboxImportDetectionSource | null;
}

export const INBOX_IMPORT_MAIL_PROVIDERS: InboxImportMailProvider[] = [
  {label: "Gmail", host: "imap.gmail.com", domains: ["gmail.com", "googlemail.com"], mailServerSuffixes: ["google.com", "googlemail.com"], signIn: InboxImportSignIn.APP_PASSWORD},
  {label: "Microsoft 365 / Outlook.com", host: "outlook.office365.com", domains: ["outlook.com", "outlook.co.uk", "hotmail.com", "hotmail.co.uk", "live.com", "live.co.uk", "msn.com"], mailServerSuffixes: ["outlook.com"], signIn: InboxImportSignIn.PASSWORD_REFUSED},
  {label: "Yahoo", host: "imap.mail.yahoo.com", domains: ["yahoo.com", "yahoo.co.uk", "ymail.com", "rocketmail.com"], mailServerSuffixes: ["yahoodns.net"], signIn: InboxImportSignIn.APP_PASSWORD},
  {label: "AOL", host: "imap.aol.com", domains: ["aol.com", "aol.co.uk", "aim.com"], mailServerSuffixes: [], signIn: InboxImportSignIn.APP_PASSWORD},
  {label: "iCloud", host: "imap.mail.me.com", domains: ["icloud.com", "me.com", "mac.com"], mailServerSuffixes: ["icloud.com"], signIn: InboxImportSignIn.APP_PASSWORD},
  {label: "BT Mail", host: "mail.btinternet.com", domains: ["btinternet.com", "btopenworld.com", "talk21.com"], mailServerSuffixes: [], signIn: InboxImportSignIn.PASSWORD},
  {label: "Sky", host: "imap.tools.sky.com", domains: ["sky.com"], mailServerSuffixes: [], signIn: InboxImportSignIn.PASSWORD},
  {label: "TalkTalk", host: "imap.talktalk.net", domains: ["talktalk.net", "tiscali.co.uk"], mailServerSuffixes: [], signIn: InboxImportSignIn.PASSWORD},
  {label: "Virgin Media", host: "imap.virginmedia.com", domains: ["virginmedia.com", "virgin.net", "blueyonder.co.uk", "ntlworld.com"], mailServerSuffixes: [], signIn: InboxImportSignIn.PASSWORD},
  {label: "IONOS", host: "imap.ionos.co.uk", domains: [], mailServerSuffixes: ["ionos.co.uk", "1and1.co.uk"], signIn: InboxImportSignIn.PASSWORD},
  {label: "Stackmail", host: "mail.stackmail.com", domains: [], mailServerSuffixes: ["stackmail.com"], signIn: InboxImportSignIn.PASSWORD},
  {label: "123 Reg", host: "imap.123-reg.co.uk", domains: [], mailServerSuffixes: ["123-reg.co.uk"], signIn: InboxImportSignIn.PASSWORD},
  {label: "Fasthosts", host: "imap.livemail.co.uk", domains: [], mailServerSuffixes: ["livemail.co.uk"], signIn: InboxImportSignIn.PASSWORD},
  {label: "Zoho Mail", host: "imap.zoho.eu", domains: [], mailServerSuffixes: ["zoho.eu"], signIn: InboxImportSignIn.APP_PASSWORD},
  {label: "Zoho Mail", host: "imap.zoho.com", domains: ["zohomail.com"], mailServerSuffixes: ["zoho.com"], signIn: InboxImportSignIn.APP_PASSWORD},
  {label: "Hostinger", host: "imap.hostinger.com", domains: [], mailServerSuffixes: ["hostinger.com"], signIn: InboxImportSignIn.PASSWORD},
  {label: "GoDaddy", host: "imap.secureserver.net", domains: [], mailServerSuffixes: ["secureserver.net"], signIn: InboxImportSignIn.PASSWORD}
];

export interface InboxImportSourceSummary {
  messageIds: string[];
  sizeBytes: number;
}

export interface ParsedMailMessage {
  messageId: string | null;
  inReplyTo: string | null;
  references: string[];
  from: InboxAddress | null;
  to: InboxAddress[];
  cc: InboxAddress[];
  bcc: InboxAddress[];
  subject: string | null;
  html: string | null;
  text: string | null;
  date: number | null;
  attachmentCount: number;
}

export interface InboxImportPageQuery {
  folderPath: string;
  afterUid: number;
  retryUids: number[];
  maxMessages: number;
  maxSourceBytes: number;
}

export interface InboxImportPageMessage {
  uid: number;
  flags: string[];
  message: ParsedMailMessage | null;
  attachments: InboxAttachment[];
  error: string | null;
}

export interface InboxImportPage {
  messages: InboxImportPageMessage[];
  complete: boolean;
}

export interface InboxImportConnection {
  source: InboxImportSource;
  password: string;
}

export interface InboxImportPageWorkerRequest {
  encryptedConnection: string;
  encryptedAwsCredentials: string;
  awsConfig: {bucket: string; region: string};
  query: InboxImportPageQuery;
}

export const INBOX_IMPORT_PAGE_MAX_MESSAGES = 20;
export const INBOX_IMPORT_PAGE_MAX_SOURCE_BYTES = 30 * 1024 * 1024;
export const INBOX_IMPORT_MAX_MESSAGE_BYTES = 60 * 1024 * 1024;

export interface ImportedThreadSummary {
  messageIds: string[];
  firstSeenAt: number;
  lastSeenAt: number;
  lastDirection: InboxMessageDirection;
}
