import { ApiResponse } from "./api-response.model";
import { WriteDataRule } from "./member.model";
import { AuditField } from "./ramblers-insight-hub.model";

export enum MemberSyncPolicyMode {
  USE_LEGACY_RULES = "use-legacy-rules",
  ALWAYS_APPLY_HEAD_OFFICE = "always-apply-head-office",
  SKIP = "skip",
}

export const HEAD_OFFICE_ALWAYS_LOCKED_FIELDS = ["membershipNumber", "membershipExpiryDate"];

export function isHeadOfficeLockedField(fieldName: string, mode: MemberSyncPolicyMode): boolean {
  return HEAD_OFFICE_ALWAYS_LOCKED_FIELDS.includes(fieldName) || mode === MemberSyncPolicyMode.ALWAYS_APPLY_HEAD_OFFICE;
}

export interface MemberSyncPolicy {
  overrides: Record<string, MemberSyncPolicyMode>;
  rules?: Record<string, WriteDataRule>;
}

export const MEMBER_SYNC_STANDARD_MODE = MemberSyncPolicyMode.ALWAYS_APPLY_HEAD_OFFICE;

export const DEFAULT_MEMBER_SYNC_POLICY: MemberSyncPolicy = {
  overrides: {}
};

export interface MemberSyncPolicyApiResponse extends ApiResponse {
  request: any;
  response?: MemberSyncPolicy;
}

export function normalisedMemberSyncPolicy(value: MemberSyncPolicy | null | undefined): MemberSyncPolicy {
  return {
    overrides: {...(value?.overrides ?? {})},
    rules: {...(value?.rules ?? {})}
  };
}

export function effectiveWriteDataRule(policy: MemberSyncPolicy, field: AuditField): WriteDataRule {
  return policy?.rules?.[field.fieldName] ?? field.writeDataIf;
}

export function effectiveSyncMode(policy: MemberSyncPolicy, fieldName: string): MemberSyncPolicyMode {
  return policy?.overrides?.[fieldName] ?? MEMBER_SYNC_STANDARD_MODE;
}

export interface MemberSyncFieldChoice {
  key: string;
  label: string;
  mode: MemberSyncPolicyMode;
  rule: WriteDataRule | null;
}
