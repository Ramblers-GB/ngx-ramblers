import { keys } from "es-toolkit/compat";
import {
  DEFAULT_TEAM_EMAILS_MEMBER_SYNC_SETTINGS,
  DEFAULT_WITHOUT_EMAIL_ACTIONS,
  TEAM_EMAILS_MEMBER_SYNC_LIMITS,
  TeamEmailsMemberSyncSettings,
  TeamEmailsSafeguard,
  TeamEmailsSafeguardTrip,
  TeamEmailsSyncRun
} from "../models/team-emails-member-sync.model";
import { pluraliseWithCount } from "./strings";

function bounded(value: unknown, fallback: number, limits: { minimum: number; maximum: number }): number {
  const candidate = Number(value);
  const whole = Number.isFinite(candidate) ? Math.floor(candidate) : fallback;
  return Math.max(limits.minimum, Math.min(limits.maximum, whole));
}

export function normalisedTeamEmailsMemberSyncSettings(settings: Partial<TeamEmailsMemberSyncSettings> | null): TeamEmailsMemberSyncSettings {
  const merged: TeamEmailsMemberSyncSettings = {...DEFAULT_TEAM_EMAILS_MEMBER_SYNC_SETTINGS, ...(settings ?? {})};
  const defaults = DEFAULT_TEAM_EMAILS_MEMBER_SYNC_SETTINGS;
  const limits = TEAM_EMAILS_MEMBER_SYNC_LIMITS;
  return {
    welcomeNotificationConfigId: merged.welcomeNotificationConfigId || null,
    expiryNotificationConfigId: merged.expiryNotificationConfigId || null,
    maximumDropPercent: bounded(merged.maximumDropPercent, defaults.maximumDropPercent, limits.maximumDropPercent),
    maximumRemovalPercent: bounded(merged.maximumRemovalPercent, defaults.maximumRemovalPercent, limits.maximumRemovalPercent),
    maximumFailedPercent: bounded(merged.maximumFailedPercent, defaults.maximumFailedPercent, limits.maximumFailedPercent),
    allowNextLargeChange: merged.allowNextLargeChange === true,
    emailSummaryWhenChanged: merged.emailSummaryWhenChanged !== false,
    withoutEmail: merged.withoutEmail ? {...DEFAULT_WITHOUT_EMAIL_ACTIONS, ...merged.withoutEmail} : null
  };
}

export function fetchSafeguardTrip(errorCode: string | null | undefined, errorMessage: string | null | undefined): TeamEmailsSafeguardTrip | null {
  return errorCode || errorMessage
    ? {safeguard: TeamEmailsSafeguard.FETCH_FAILED, reason: `Ramblers Team Emails could not be read (${errorMessage || errorCode}).`}
    : null;
}

export function snapshotSafeguardTrip(supporterCount: number, teamCounts: Record<string, number>, previous: TeamEmailsSyncRun | null, settings: TeamEmailsMemberSyncSettings): TeamEmailsSafeguardTrip | null {
  const previousCount = previous?.supporterCount ?? 0;
  const previousTeamCounts = previous?.teamCounts ?? {};
  const emptiedTeams = keys(previousTeamCounts).filter(team => previousTeamCounts[team] > 0 && (teamCounts[team] ?? 0) === 0);
  const dropPercent = previousCount > 0 ? ((previousCount - supporterCount) / previousCount) * 100 : 0;
  if (supporterCount === 0) {
    return {safeguard: TeamEmailsSafeguard.EMPTY_SNAPSHOT, reason: "Ramblers Team Emails sent no members at all."};
  } else if (emptiedTeams.length > 0) {
    return {safeguard: TeamEmailsSafeguard.PARTIAL_SNAPSHOT, reason: `Ramblers Team Emails sent no members for ${emptiedTeams.join(", ")}, which had members at the last load.`};
  } else if (dropPercent > settings.maximumDropPercent && !settings.allowNextLargeChange) {
    return {
      safeguard: TeamEmailsSafeguard.SHARP_DROP,
      reason: `Ramblers Team Emails sent ${pluraliseWithCount(supporterCount, "member")}, down ${Math.round(dropPercent)}% from ${previousCount} at the last load, which is more than the ${settings.maximumDropPercent}% allowed.`
    };
  } else {
    return null;
  }
}

export function removalShareSafeguardTrip(removalCount: number, memberCount: number, settings: TeamEmailsMemberSyncSettings): TeamEmailsSafeguardTrip | null {
  const sharePercent = memberCount > 0 ? (removalCount / memberCount) * 100 : 0;
  if (removalCount > 0 && sharePercent > settings.maximumRemovalPercent && !settings.allowNextLargeChange) {
    return {
      safeguard: TeamEmailsSafeguard.TOO_MANY_REMOVALS,
      reason: `${pluraliseWithCount(removalCount, "member")} (${Math.round(sharePercent)}% of group members) would be removed in one go by the email configurations, which is more than the ${settings.maximumRemovalPercent}% allowed.`
    };
  } else {
    return null;
  }
}

export function failedSaveSafeguardTrip(failedCount: number, loadedCount: number, settings: TeamEmailsMemberSyncSettings): TeamEmailsSafeguardTrip | null {
  const sharePercent = loadedCount > 0 ? (failedCount / loadedCount) * 100 : 0;
  if (failedCount > 0 && sharePercent > settings.maximumFailedPercent) {
    return {
      safeguard: TeamEmailsSafeguard.TOO_MANY_FAILED_SAVES,
      reason: `${pluraliseWithCount(failedCount, "member")} (${Math.round(sharePercent)}% of this load) could not be saved, which is more than the ${settings.maximumFailedPercent}% allowed.`
    };
  } else {
    return null;
  }
}
