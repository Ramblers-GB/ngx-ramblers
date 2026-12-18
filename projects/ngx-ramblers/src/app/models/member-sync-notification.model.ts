import { ApiResponse, Identifiable } from "./api-response.model";
import { SendSmtpEmailRequest } from "./mail.model";

export enum MemberSyncNotificationStatus {
  PENDING = "pending",
  SENT = "sent",
  SUPERSEDED = "superseded",
}

export enum MemberSyncNotificationResolution {
  APPLIED_FROM_HEAD_OFFICE = "applied-from-head-office",
  KEPT_LOCAL_DIVERGENCE = "kept-local-divergence",
}

export interface MemberSyncNotification extends Identifiable {
  memberId: string;
  fieldName: string;
  localValue: string | null;
  headOfficeValue: string | null;
  resolution: MemberSyncNotificationResolution;
  status: MemberSyncNotificationStatus;
  firstSeenAt: number;
  lastSeenInSyncRunAt: number;
  sentAt?: number;
  sentBy?: string;
}

export interface MemberSyncNotificationCandidate {
  memberId: string;
  fieldName: string;
  localValue: string | null;
  headOfficeValue: string | null;
  resolution: MemberSyncNotificationResolution;
}

export interface MemberSyncNotificationContext {
  candidates: MemberSyncNotificationCandidate[];
  processedMemberIds: string[];
}

export interface MemberSyncNotificationReconcileRequest {
  syncRunAt: number;
  candidates: MemberSyncNotificationCandidate[];
  processedMemberIds: string[];
}

export interface MemberSyncNotificationReconcileResult {
  inserted: number;
  updated: number;
  superseded: number;
}

export interface MemberSyncNotificationSendRequest {
  memberIds: string[];
  resend?: boolean;
}

export interface MemberSyncNotificationSendResult {
  sent: number;
  skippedNoEmail: number;
  failed: number;
}

export interface MemberSyncNotificationGroup {
  memberId: string;
  fullName: string;
  nameSort: string;
  email: string | null;
  hasEmail: boolean;
  pendingCount: number;
  notifications: MemberSyncNotification[];
}

export interface MemberSyncNotificationApiResponse extends ApiResponse {
  request: any;
  response?: MemberSyncNotification | MemberSyncNotification[];
}

export enum ReconcileOutcome {
  INSERTED = "inserted",
  UPDATED = "updated",
  SUPERSEDED_AND_INSERTED = "superseded-and-inserted"
}

export interface MemberSyncNotificationEmailOutcome {
  request: SendSmtpEmailRequest | null;
  problem: string | null;
}

export interface MemberSyncNotificationEmailPreview {
  memberId: string | null;
  subject: string | null;
  toEmail: string | null;
  toName: string | null;
  senderEmail: string | null;
  replyToEmail: string | null;
  htmlContent: string | null;
  problem: string | null;
  fieldCount: number;
}

export interface MemberSyncNotificationEmailPreviewApiResponse extends ApiResponse {
  request: any;
  response?: MemberSyncNotificationEmailPreview;
}

export enum MemberSyncNotificationSendAction {
  SEND_SELECTED = "send-selected",
  SEND_ALL_PENDING = "send-all-pending",
  RESEND_SELECTED = "resend-selected"
}
