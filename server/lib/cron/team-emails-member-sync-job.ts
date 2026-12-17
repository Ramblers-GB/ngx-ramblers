import debug from "debug";
import { envConfig } from "../env-config/env-config";
import { registerScheduledTask, scheduledTaskSettings, setScheduledTaskSettings } from "./scheduled-task-registry";
import { ScheduledTaskId } from "../../../projects/ngx-ramblers/src/app/models/scheduled-task.model";
import { DEFAULT_TEAM_EMAILS_MEMBER_SYNC_SETTINGS } from "../../../projects/ngx-ramblers/src/app/models/team-emails-member-sync.model";
import { withMemoryWatchdogRestartHeld } from "../health/memory-watchdog";
import { normalisedTeamEmailsMemberSyncSettings } from "../../../projects/ngx-ramblers/src/app/functions/team-emails-member-sync";

const debugLog = debug(envConfig.logNamespace("cron:team-emails-member-sync"));
debugLog.enabled = true;

export async function runScheduledTeamEmailsMemberSync(): Promise<void> {
  const settings = normalisedTeamEmailsMemberSyncSettings(await scheduledTaskSettings(ScheduledTaskId.TEAM_EMAILS_MEMBER_SYNC, DEFAULT_TEAM_EMAILS_MEMBER_SYNC_SETTINGS));
  const {runTeamEmailsMemberSync} = await import("../salesforce/team-emails-member-sync");
  const result = await withMemoryWatchdogRestartHeld("Ramblers Team Emails member sync", () => runTeamEmailsMemberSync(settings));
  if (result.loaded && settings.allowNextLargeChange) {
    await setScheduledTaskSettings(ScheduledTaskId.TEAM_EMAILS_MEMBER_SYNC, {...settings, allowNextLargeChange: false});
  }
  debugLog("team emails member sync finished:", result.messages.join(" "));
  if (result.trip) {
    throw new Error(`${result.trip.reason} Nothing was removed or emailed; see Member Bulk Load → Upload History for details.`);
  } else if (result.errors.length > 0) {
    throw new Error(`Member sync had problems: ${result.errors.join(" ")} See Member Bulk Load → Upload History for details.`);
  }
}

export async function scheduleTeamEmailsMemberSync(): Promise<void> {
  try {
    const cronExpression = "30 5 * * *";
    await registerScheduledTask({
      id: ScheduledTaskId.TEAM_EMAILS_MEMBER_SYNC,
      name: "Ramblers Team Emails member sync",
      description: "Loads members from Ramblers Team Emails, then sends the welcome and membership expiry emails chosen below, including the emails they call and their post-send actions. Safeguards stop the run if the data looks wrong.",
      cronExpression,
      enabled: false,
      settings: DEFAULT_TEAM_EMAILS_MEMBER_SYNC_SETTINGS,
      run: runScheduledTeamEmailsMemberSync
    });
    debugLog(`team emails member sync cron scheduled: ${cronExpression}`);
  } catch (error: any) {
    debugLog("failed to schedule team emails member sync:", error?.message || error);
  }
}
