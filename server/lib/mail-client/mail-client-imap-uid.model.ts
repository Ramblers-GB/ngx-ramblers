import { AnyBulkWriteOperation, Document } from "mongodb";
import { InboxThreadFolder } from "../../../projects/ngx-ramblers/src/app/models/inbox.model";

export enum ImapUidQueryMutation {
  DELETE_MANY = "deleteMany",
  DELETE_ONE = "deleteOne",
  FIND_ONE_AND_DELETE = "findOneAndDelete",
  FIND_ONE_AND_REPLACE = "findOneAndReplace",
  FIND_ONE_AND_UPDATE = "findOneAndUpdate",
  REPLACE_ONE = "replaceOne",
  UPDATE_MANY = "updateMany",
  UPDATE_ONE = "updateOne"
}

export enum ImapUidStructuralQueryMutation {
  DELETE_MANY = "deleteMany",
  DELETE_ONE = "deleteOne",
  FIND_ONE_AND_DELETE = "findOneAndDelete",
  FIND_ONE_AND_REPLACE = "findOneAndReplace",
  REPLACE_ONE = "replaceOne"
}

export interface MailClientUidState {
  uidValidity: number;
  uidNext: number;
}

export const IMAP_SHARED_FOLDER_ROLE = "";

export interface MailClientUidMailbox {
  tenantSlug: string;
  roleType: string;
  folder: InboxThreadFolder | null;
  userFolderId: string | null;
}

export interface MailClientUidMailboxRecord extends MailClientUidMailbox, MailClientUidState {
  _id: string;
  revision: number;
}

export interface MailClientUidMembership {
  _id: string;
  mailboxKey: string;
  threadId: string;
  messageId: string;
  uid: number;
  active: boolean;
  expunged?: boolean;
}

export interface ImapUidSyncOptions {
  bumpUnchangedMailboxes: boolean;
}

export interface MailClientUidCounter {
  _id: string;
  value: number;
}

export interface MailClientUidDocument {
  _id?: {toString(): string} | string;
  threadId?: string;
}

export interface MailClientUidWriteContext {
  threadIds: string[];
  documentIds: string[];
  filters: Record<string, unknown>[];
  operations: AnyBulkWriteOperation<Document>[];
}

export interface MailClientUidLocatedMessage {
  mailbox: MailClientUidMailbox;
  mailboxKey: string;
  threadId: string;
  messageId: string;
}

export interface MailClientUidThreadPlan {
  leftMailboxIds: string[];
  previous: MailClientUidMembership[];
  desired: MailClientUidLocatedMessage[];
}

export interface MailClientUidMailboxChange {
  mailboxKey: string;
  mailbox: MailClientUidMailbox | null;
  removedIds: string[];
  additions: MailClientUidLocatedMessage[];
  touched: boolean;
}
