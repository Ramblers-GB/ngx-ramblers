import debug from "debug";
import { envConfig } from "../env-config/env-config";
import { IntegrationWorkerQueueStatus } from "../../../projects/ngx-ramblers/src/app/models/integration-worker.model";
import { dateTimeNowAsValue } from "../shared/dates";

const debugLog = debug(envConfig.logNamespace("integration-worker-job-watch"));
debugLog.enabled = true;

const MISSES_BEFORE_LOST = 2;

export function workerHoldsJob(status: IntegrationWorkerQueueStatus, jobId: string): boolean {
  return status.activeJob?.jobId === jobId || status.queuedJobs.some(job => job.jobId === jobId);
}

export function lostWorkerJobCheck(jobId: string, queueStatus: () => Promise<IntegrationWorkerQueueStatus>): () => Promise<number | null> {
  const state: {misses: number; firstMissedAt: number | null} = {misses: 0, firstMissedAt: null};
  return async () => {
    const held = await queueStatus()
      .then(status => workerHoldsJob(status, jobId))
      .catch(error => {
        debugLog("could not ask the worker about jobId:", jobId, "error:", (error as Error).message);
        return null;
      });
    if (held) {
      state.misses = 0;
      state.firstMissedAt = null;
    } else if (held === false) {
      state.misses++;
      state.firstMissedAt = state.firstMissedAt ?? dateTimeNowAsValue();
      debugLog("worker no longer has jobId:", jobId, "misses:", state.misses);
    }
    return state.misses >= MISSES_BEFORE_LOST ? state.firstMissedAt : null;
  };
}
