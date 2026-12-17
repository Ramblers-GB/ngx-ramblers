import { isNumber } from "es-toolkit/compat";
import {
  DEFAULT_MEMBER_LOAD_HISTORY_SETTINGS,
  MEMBER_LOAD_HISTORY_LIMITS,
  MemberLoadHistorySettings,
  MemberLoadSessionSummary
} from "../models/member-load-history.model";
import {
  MemberAction,
  MemberAuditFieldChange,
  MemberBulkLoadApplySummary,
  MemberUpdateAudit,
  UNAPPLIED_FIELD_RESOLUTIONS
} from "../models/member.model";
import { MemberBulkApplyResult } from "../models/member-bulk-apply.model";

function bounded(value: number, fallback: number, minimum: number, maximum: number): number {
  const candidate = isNumber(value) && Number.isFinite(value) ? Math.floor(value) : fallback;
  return Math.max(minimum, Math.min(maximum, candidate));
}

export function normalisedMemberLoadHistorySettings(settings: Partial<MemberLoadHistorySettings> | null | undefined): MemberLoadHistorySettings {
  const merged = {...DEFAULT_MEMBER_LOAD_HISTORY_SETTINGS, ...(settings || {})};
  return {
    keepMemberRecordsDays: bounded(merged.keepMemberRecordsDays, DEFAULT_MEMBER_LOAD_HISTORY_SETTINGS.keepMemberRecordsDays, MEMBER_LOAD_HISTORY_LIMITS.keepMemberRecordsDays.minimum, MEMBER_LOAD_HISTORY_LIMITS.keepMemberRecordsDays.maximum),
    keepLoadsDays: bounded(merged.keepLoadsDays, DEFAULT_MEMBER_LOAD_HISTORY_SETTINGS.keepLoadsDays, MEMBER_LOAD_HISTORY_LIMITS.keepLoadsDays.minimum, MEMBER_LOAD_HISTORY_LIMITS.keepLoadsDays.maximum)
  };
}

export function memberUpdateAuditWorthKeeping(audit: MemberUpdateAudit): boolean {
  return audit.memberAction !== MemberAction.skipped || (audit.fieldChanges?.length ?? 0) > 0 || !!audit.auditErrorMessage;
}

export function differenceKey(memberId: string, fieldName: string): string {
  return `${memberId}|${fieldName}`;
}

function sameDifference(previous: MemberAuditFieldChange | undefined, change: MemberAuditFieldChange): boolean {
  return !!previous && previous.from === change.from && previous.to === change.to && previous.resolution === change.resolution;
}

export function withoutRepeatedDifferences(audit: MemberUpdateAudit, previous: Map<string, MemberAuditFieldChange>): MemberUpdateAudit {
  if (!audit.memberId || !audit.fieldChanges?.length) {
    return audit;
  } else {
    const fieldChanges = audit.fieldChanges.filter(change => !UNAPPLIED_FIELD_RESOLUTIONS.includes(change.resolution)
      || !sameDifference(previous.get(differenceKey(audit.memberId, change.fieldName)), change));
    return {...audit, fieldChanges};
  }
}

export function memberBulkLoadApplySummary(result: MemberBulkApplyResult): MemberBulkLoadApplySummary {
  return {total: result.total, created: result.created, updated: result.updated, skipped: result.skipped, failed: result.failed};
}

export function lastLoadOfEachMonth(sessions: MemberLoadSessionSummary[], monthOf: (createdDate: number) => string): Set<string> {
  const latestByMonth = sessions
    .filter(session => session.memberCount > 0)
    .reduce((latest, session) => {
      const month = monthOf(session.createdDate);
      const current = latest.get(month);
      return !current || session.createdDate > current.createdDate ? new Map(latest).set(month, session) : latest;
    }, new Map<string, MemberLoadSessionSummary>());
  return new Set([...latestByMonth.values()].map(session => session.id));
}
