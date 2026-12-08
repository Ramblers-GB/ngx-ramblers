import expect from "expect";
import { describe, it } from "mocha";
import {
  failedSaveSafeguardTrip,
  fetchSafeguardTrip,
  normalisedTeamEmailsMemberSyncSettings,
  removalShareSafeguardTrip,
  snapshotSafeguardTrip
} from "../../../projects/ngx-ramblers/src/app/functions/team-emails-member-sync";
import {
  DEFAULT_TEAM_EMAILS_MEMBER_SYNC_SETTINGS,
  TeamEmailsMemberSyncSettings,
  TeamEmailsSafeguard,
  TeamEmailsSyncRun,
  TeamEmailsSyncRunOutcome
} from "../../../projects/ngx-ramblers/src/app/models/team-emails-member-sync.model";

const NOW = 1_800_000_000_000;
const DAY = 24 * 60 * 60 * 1000;

function settings(overrides: Partial<TeamEmailsMemberSyncSettings> = {}): TeamEmailsMemberSyncSettings {
  return normalisedTeamEmailsMemberSyncSettings({...DEFAULT_TEAM_EMAILS_MEMBER_SYNC_SETTINGS, ...overrides});
}

function previousRun(supporterCount: number, teamCounts: Record<string, number> = {}): TeamEmailsSyncRun {
  return {startedAt: NOW - DAY, completedAt: NOW - DAY, outcome: TeamEmailsSyncRunOutcome.LOADED, uploadSessionId: "session-1", supporterCount, teamCounts, emailed: 0, removed: 0};
}

describe("team emails member sync policy", () => {

  describe("normalisedTeamEmailsMemberSyncSettings", () => {
    it("starts with no emails chosen and the large change allowance off", () => {
      const defaults = normalisedTeamEmailsMemberSyncSettings(null);
      expect(defaults.welcomeNotificationConfigId).toBeNull();
      expect(defaults.expiryNotificationConfigId).toBeNull();
      expect(defaults.allowNextLargeChange).toBe(false);
    });

    it("keeps percentages inside their limits", () => {
      const clamped = settings({maximumDropPercent: 500, maximumRemovalPercent: 0});
      expect(clamped.maximumDropPercent).toBe(50);
      expect(clamped.maximumRemovalPercent).toBe(1);
    });

    it("treats an empty email choice as none", () => {
      expect(settings({welcomeNotificationConfigId: ""}).welcomeNotificationConfigId).toBeNull();
    });
  });

  describe("fetchSafeguardTrip", () => {
    it("stops the load when Ramblers Team Emails returns an error", () => {
      const trip = fetchSafeguardTrip("HTTP_503", "Service unavailable");
      expect(trip?.safeguard).toBe(TeamEmailsSafeguard.FETCH_FAILED);
      expect(trip?.reason).toContain("Service unavailable");
    });

    it("stops the load when Team Emails is switched off or not set up", () => {
      expect(fetchSafeguardTrip("DISABLED", null)?.safeguard).toBe(TeamEmailsSafeguard.FETCH_FAILED);
    });

    it("lets a successful fetch through", () => {
      expect(fetchSafeguardTrip(undefined, undefined)).toBeNull();
    });
  });

  describe("snapshotSafeguardTrip", () => {
    it("stops an empty snapshot", () => {
      expect(snapshotSafeguardTrip(0, {}, previousRun(200), settings())?.safeguard).toBe(TeamEmailsSafeguard.EMPTY_SNAPSHOT);
    });

    it("stops an empty snapshot even on the first load", () => {
      expect(snapshotSafeguardTrip(0, {}, null, settings())?.safeguard).toBe(TeamEmailsSafeguard.EMPTY_SNAPSHOT);
    });

    it("stops a partial snapshot where a team that had members returns none", () => {
      const trip = snapshotSafeguardTrip(150, {AB01: 150, AB02: 0}, previousRun(160, {AB01: 140, AB02: 20}), settings());
      expect(trip?.safeguard).toBe(TeamEmailsSafeguard.PARTIAL_SNAPSHOT);
      expect(trip?.reason).toContain("AB02");
    });

    it("stops a sharp drop beyond the allowed percentage", () => {
      expect(snapshotSafeguardTrip(85, {}, previousRun(100), settings({maximumDropPercent: 10}))?.safeguard).toBe(TeamEmailsSafeguard.SHARP_DROP);
    });

    it("lets a small drop through", () => {
      expect(snapshotSafeguardTrip(95, {}, previousRun(100), settings({maximumDropPercent: 10}))).toBeNull();
    });

    it("lets a sharp drop through once an administrator allows the next large change", () => {
      expect(snapshotSafeguardTrip(50, {}, previousRun(100), settings({allowNextLargeChange: true}))).toBeNull();
    });

    it("never lets an empty or partial snapshot through, even when a large change is allowed", () => {
      expect(snapshotSafeguardTrip(0, {}, previousRun(100), settings({allowNextLargeChange: true}))?.safeguard).toBe(TeamEmailsSafeguard.EMPTY_SNAPSHOT);
      expect(snapshotSafeguardTrip(90, {AB01: 90, AB02: 0}, previousRun(100, {AB01: 80, AB02: 20}), settings({allowNextLargeChange: true}))?.safeguard).toBe(TeamEmailsSafeguard.PARTIAL_SNAPSHOT);
    });

    it("has nothing to compare a growing snapshot with", () => {
      expect(snapshotSafeguardTrip(120, {}, previousRun(100), settings())).toBeNull();
    });
  });

  describe("failedSaveSafeguardTrip", () => {
    it("lets a load carry on when only a few members failed to save", () => {
      expect(failedSaveSafeguardTrip(11, 4558, settings({maximumFailedPercent: 1}))).toBeNull();
    });

    it("stops a load when too large a share of members failed to save", () => {
      expect(failedSaveSafeguardTrip(60, 4558, settings({maximumFailedPercent: 1}))?.safeguard).toBe(TeamEmailsSafeguard.TOO_MANY_FAILED_SAVES);
    });

    it("never stops a load where nothing failed", () => {
      expect(failedSaveSafeguardTrip(0, 0, settings({}))).toBeNull();
    });
  });

  describe("removalShareSafeguardTrip", () => {
    it("stops a load whose emails would remove too large a share of members", () => {
      expect(removalShareSafeguardTrip(6, 100, settings({maximumRemovalPercent: 5}))?.safeguard).toBe(TeamEmailsSafeguard.TOO_MANY_REMOVALS);
    });

    it("allows a small number of removals", () => {
      expect(removalShareSafeguardTrip(5, 100, settings({maximumRemovalPercent: 5}))).toBeNull();
    });

    it("allows a large number once an administrator allows the next large change", () => {
      expect(removalShareSafeguardTrip(50, 100, settings({allowNextLargeChange: true}))).toBeNull();
    });

    it("has nothing to stop when no email removes members", () => {
      expect(removalShareSafeguardTrip(0, 0, settings())).toBeNull();
    });
  });
});
