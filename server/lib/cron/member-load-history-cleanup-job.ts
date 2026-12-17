import debug from "debug";
import { envConfig } from "../env-config/env-config";
import { registerScheduledTask, scheduledTaskSettings } from "./scheduled-task-registry";
import { ScheduledTaskId } from "../../../projects/ngx-ramblers/src/app/models/scheduled-task.model";
import { DEFAULT_MEMBER_LOAD_HISTORY_SETTINGS } from "../../../projects/ngx-ramblers/src/app/models/member-load-history.model";
import { normalisedMemberLoadHistorySettings } from "../../../projects/ngx-ramblers/src/app/functions/member-load-history";

const debugLog = debug(envConfig.logNamespace("cron:member-load-history-cleanup"));
debugLog.enabled = true;

export async function runMemberLoadHistoryCleanup(): Promise<void> {
  const settings = normalisedMemberLoadHistorySettings(await scheduledTaskSettings(ScheduledTaskId.MEMBER_LOAD_HISTORY_CLEANUP, DEFAULT_MEMBER_LOAD_HISTORY_SETTINGS));
  const {cleanUpMemberLoadHistory} = await import("../mongo/controllers/member-load-history");
  const result = await cleanUpMemberLoadHistory(settings);
  debugLog(`member load history cleanup: ${result.trimmedLoads} loads trimmed to membership numbers, ${result.deletedLoads} loads and ${result.deletedAudits} unchanged member audits removed`);
}

export async function scheduleMemberLoadHistoryCleanup(): Promise<void> {
  try {
    const cronExpression = "45 4 * * *";
    await registerScheduledTask({
      id: ScheduledTaskId.MEMBER_LOAD_HISTORY_CLEANUP,
      name: "Member load history clean-up",
      description: "Every night, keeps only the membership numbers from older member loads, and removes older automatic loads except the last one of each month, which the AGM membership figures use.",
      cronExpression,
      enabled: true,
      settings: DEFAULT_MEMBER_LOAD_HISTORY_SETTINGS,
      run: runMemberLoadHistoryCleanup
    });
    debugLog(`member load history cleanup cron scheduled: ${cronExpression}`);
  } catch (error: any) {
    debugLog("failed to schedule member load history cleanup:", error?.message || error);
  }
}
