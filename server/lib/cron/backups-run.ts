import debug from "debug";
import {
  ScheduledTaskId,
  BackupsTaskSettings,
  DEFAULT_BACKUPS_TASK_SETTINGS
} from "../../../projects/ngx-ramblers/src/app/models/scheduled-task.model";
import { BackupSession, BackupSessionStatus, BackupSessionTrigger, FINISHED_BACKUP_SESSION_STATUSES } from "../../../projects/ngx-ramblers/src/app/models/backup-session.model";
import { envConfig } from "../env-config/env-config";
import { BackupAndRestoreService } from "../backup/backup-and-restore-service";
import { createBackupAndRestoreService } from "../backup/backup-service-factory";
import { dateTimeNowAsValue } from "../shared/dates";
import { isNumber } from "es-toolkit/compat";
import { scheduledTaskSettings } from "./scheduled-task-registry";
import {
  holdMemoryWatchdogRestart,
  machineMemoryUsage,
  releaseMemoryWatchdogRestart,
  waitUntilMachineMemoryAllows
} from "../health/memory-watchdog";

const debugLog = debug(envConfig.logNamespace("cron:backups"));
debugLog.enabled = true;

const scheduledBackupUser = "scheduled-task";
const pollIntervalMs = 5000;
const maximumMongoDumpConcurrency = 1;
const maximumS3ObjectBackupConcurrency = 1;
const maximumRetryCount = 5;
const maximumTimeoutMinutes = 180;

const delay = (ms: number): Promise<void> => new Promise<void>(resolve => setTimeout(resolve, ms));

function boundedInteger(value: unknown, fallback: number, maximum: number): number {
  const candidate = isNumber(value) && Number.isFinite(value) ? Math.floor(value) : fallback;
  return Math.max(1, Math.min(maximum, candidate));
}

function boundedNonNegativeInteger(value: unknown, fallback: number, maximum: number): number {
  const candidate = isNumber(value) && Number.isFinite(value) ? Math.floor(value) : fallback;
  return Math.max(0, Math.min(maximum, candidate));
}

export async function scheduledBackupSettings(): Promise<BackupsTaskSettings> {
  const configured = await scheduledTaskSettings(ScheduledTaskId.BACKUPS, DEFAULT_BACKUPS_TASK_SETTINGS);
  return {
    ...DEFAULT_BACKUPS_TASK_SETTINGS,
    ...configured,
    mongoDumpConcurrency: boundedInteger(configured.mongoDumpConcurrency, DEFAULT_BACKUPS_TASK_SETTINGS.mongoDumpConcurrency, maximumMongoDumpConcurrency),
    s3ObjectBackupConcurrency: boundedInteger(configured.s3ObjectBackupConcurrency, DEFAULT_BACKUPS_TASK_SETTINGS.s3ObjectBackupConcurrency, maximumS3ObjectBackupConcurrency),
    perEnvironmentTimeoutMinutes: boundedInteger(configured.perEnvironmentTimeoutMinutes, DEFAULT_BACKUPS_TASK_SETTINGS.perEnvironmentTimeoutMinutes, maximumTimeoutMinutes),
    maxRetries: boundedNonNegativeInteger(configured.maxRetries, DEFAULT_BACKUPS_TASK_SETTINGS.maxRetries, maximumRetryCount),
    retryDelaySeconds: boundedInteger(configured.retryDelaySeconds, DEFAULT_BACKUPS_TASK_SETTINGS.retryDelaySeconds, 3600)
  };
}

async function waitForBackupCompletion(service: BackupAndRestoreService, sessionId: string, environmentName: string, taskSettings: BackupsTaskSettings, periodsWaited: number = 0): Promise<string | null> {
  const deadline = dateTimeNowAsValue() + taskSettings.perEnvironmentTimeoutMinutes * 60 * 1000;
  const poll = async (): Promise<Pick<BackupSession, "status" | "error"> | null> => {
    const session = await service.sessionStatus(sessionId);
    if (session && FINISHED_BACKUP_SESSION_STATUSES.includes(session.status)) {
      return session;
    } else if (dateTimeNowAsValue() >= deadline) {
      return null;
    } else {
      await delay(pollIntervalMs);
      return poll();
    }
  };
  const finished = await poll();
  const minutesWaited = (periodsWaited + 1) * taskSettings.perEnvironmentTimeoutMinutes;
  if (finished) {
    return finished.status === BackupSessionStatus.COMPLETED ? null : finished.error || "unknown error";
  } else if (periodsWaited < taskSettings.maxRetries) {
    debugLog(`Backup for ${environmentName} is still running after ${minutesWaited} minutes, so waiting longer for it`);
    return waitForBackupCompletion(service, sessionId, environmentName, taskSettings, periodsWaited + 1);
  } else {
    return `still running after ${minutesWaited} minutes`;
  }
}

export async function backupEnvironment(service: BackupAndRestoreService, environmentName: string, taskSettings: BackupsTaskSettings, attempt: number = 0): Promise<string | null> {
  try {
    const memoryReady = await waitUntilMachineMemoryAllows(70, `backup ${environmentName}`);
    const machine = machineMemoryUsage();
    if (!memoryReady && machine && machine.percent >= 85) {
      return `machine memory ${machine.percent.toFixed(0)}% is too high to start a backup`;
    } else {
      const session = await service.startBackup({
        environment: environmentName,
        upload: taskSettings.uploadMongoDumpToS3ByDefault,
        includeS3: taskSettings.includeS3ObjectsByDefault,
        s3ObjectBackupConcurrency: taskSettings.s3ObjectBackupConcurrency,
        user: scheduledBackupUser,
        triggeredBy: BackupSessionTrigger.SCHEDULED
      });
      return await waitForBackupCompletion(service, session._id!.toString(), environmentName, taskSettings);
    }
  } catch (error: any) {
    const reason = error?.message || `${error}`;
    if (attempt < taskSettings.maxRetries) {
      debugLog(`Backup errored for ${environmentName}: ${reason}. Retrying in ${taskSettings.retryDelaySeconds} seconds`);
      await delay(taskSettings.retryDelaySeconds * 1000);
      return backupEnvironment(service, environmentName, taskSettings, attempt + 1);
    } else {
      return reason;
    }
  }
}

async function runBackupPool(service: BackupAndRestoreService, environments: { name: string }[], taskSettings: BackupsTaskSettings): Promise<string[]> {
  const failures: string[] = [];
  const state = { nextIndex: 0 };
  const worker = async (): Promise<void> => {
    const index = state.nextIndex++;
    const environment = environments[index];
    if (!environment) {
      return;
    } else {
      const failure = await backupEnvironment(service, environment.name, taskSettings);
      if (failure) {
        failures.push(`${environment.name}: ${failure}`);
        debugLog(`Backup failed for ${environment.name}: ${failure}`);
      } else {
        debugLog(`Backup completed for ${environment.name}`);
      }
      return worker();
    }
  };
  const workerCount = Math.min(taskSettings.mongoDumpConcurrency, environments.length);
  await Promise.all(Array.from({ length: workerCount }, () => worker()));
  return failures;
}

export async function backupAllEnvironments(options: {holdWatchdog: boolean} = {holdWatchdog: true}): Promise<void> {
  if (options.holdWatchdog) {
    holdMemoryWatchdogRestart("scheduled all-environments backup");
  }
  try {
    const service = await createBackupAndRestoreService();
    const taskSettings = await scheduledBackupSettings();
    const environments = (await service.listEnvironments()).filter(environment => environment.hasMongoConfig);
    if (environments.length === 0) {
      debugLog("No environments with a mongo config found - nothing to back up");
    } else {
      debugLog(`Starting scheduled backup for ${environments.length} environments with concurrency ${taskSettings.mongoDumpConcurrency}: ${environments.map(environment => environment.name).join(", ")}`);
      const failures = await runBackupPool(service, environments, taskSettings);
      debugLog(`Scheduled backup finished: ${environments.length - failures.length} of ${environments.length} environments succeeded`);
      if (failures.length > 0) {
        throw new Error(`Backup failed for ${failures.length} of ${environments.length} environments: ${failures.join("; ")}`);
      }
    }
  } finally {
    if (options.holdWatchdog) {
      await waitUntilMachineMemoryAllows(80, "post-backup watchdog release");
      releaseMemoryWatchdogRestart();
    }
  }
}
