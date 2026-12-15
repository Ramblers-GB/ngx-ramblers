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
  defaultMode: MemberSyncPolicyMode;
  overrides: Record<string, MemberSyncPolicyMode>;
  rules?: Record<string, WriteDataRule>;
}

export const DEFAULT_MEMBER_SYNC_POLICY: MemberSyncPolicy = {
  defaultMode: MemberSyncPolicyMode.USE_LEGACY_RULES,
  overrides: {}
};

export const NEW_ENVIRONMENT_MEMBER_SYNC_POLICY: MemberSyncPolicy = {
  defaultMode: MemberSyncPolicyMode.ALWAYS_APPLY_HEAD_OFFICE,
  overrides: {}
};

export interface MemberSyncPolicyApiResponse extends ApiResponse {
  request: any;
  response?: MemberSyncPolicy;
}

export function normalisedMemberSyncPolicy(value: MemberSyncPolicy | null | undefined): MemberSyncPolicy {
  return {
    defaultMode: value?.defaultMode ?? DEFAULT_MEMBER_SYNC_POLICY.defaultMode,
    overrides: {...(value?.overrides ?? {})},
    rules: {...(value?.rules ?? {})}
  };
}

export function effectiveWriteDataRule(policy: MemberSyncPolicy, field: AuditField): WriteDataRule {
  return policy?.rules?.[field.fieldName] ?? field.writeDataIf;
}

export function effectiveSyncMode(policy: MemberSyncPolicy, fieldName: string): MemberSyncPolicyMode {
  return policy?.overrides?.[fieldName] ?? policy?.defaultMode ?? DEFAULT_MEMBER_SYNC_POLICY.defaultMode;
}

export interface MemberSyncFieldChoice {
  key: string;
  label: string;
  mode: MemberSyncPolicyMode;
  rule: WriteDataRule | null;
}
