import Bottleneck from "bottleneck";
import { friendlyDuration } from "../../../../projects/ngx-ramblers/src/app/functions/durations";
import debug from "debug";
import { envConfig } from "../../env-config/env-config";
import { dateTimeNowAsValue } from "../../shared/dates";

const debugLog = debug(envConfig.logNamespace("brevo:rate-limiting"));
debugLog.enabled = true;

const MAX_RETRIES = 8;
const BASE_RETRY_DELAY_MS = 1000;
const MAX_RETRY_DELAY_MS = 30000;
const MIN_RETRY_DELAY_MS = 500;
const ONE_SECOND_MS = 1000;
const MIN_RATE_PER_SECOND = 5;
const RATE_RECOVERY_QUIET_PERIOD_MS = 3000;
const THROTTLE_COOLDOWN_MS = 2000;

const EVENTS_MIN_TIME_MS = 500;
const EVENTS_MAX_RETRIES = 3;
const EVENTS_MAX_WAIT_MS = 60000;
const EVENTS_RESET_MARGIN_MS = 500;

const BREVO_CONTACTS_DOCUMENTED_RPS = 10;
const BREVO_RATE_PER_SECOND = BREVO_CONTACTS_DOCUMENTED_RPS;

function statusCodeOf(error: any): number {
  return error?.statusCode ?? error?.rawResponse?.status;
}

function retryAfterMsOf(error: any): number | null {
  const header = error?.rawResponse?.headers?.get?.("retry-after");
  const seconds = Number(header);
  return Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : null;
}

function retryDelayMs(retryCount: number, error: any): number {
  const retryAfter = retryAfterMsOf(error);
  if (retryAfter) {
    return retryAfter;
  }
  const ceiling = Math.min(BASE_RETRY_DELAY_MS * 2 ** retryCount, MAX_RETRY_DELAY_MS);
  return Math.max(MIN_RETRY_DELAY_MS, Math.floor(Math.random() * ceiling));
}

function settingsForRate(ratePerSecond: number): Bottleneck.ConstructorOptions {
  return {
    maxConcurrent: ratePerSecond,
    minTime: Math.ceil(ONE_SECOND_MS / ratePerSecond)
  };
}

export function createBottleneckWithRatePerSecond(ratePerSecond: number): Bottleneck {
  const limiter = new Bottleneck(settingsForRate(ratePerSecond));
  const rateState = {current: ratePerSecond, lastThrottledAt: 0, lastRecoveredAt: 0};

  function applyRate(rate: number, reason: string): void {
    rateState.current = rate;
    limiter.updateSettings(settingsForRate(rate));
    debugLog("Brevo request rate now", rate, "per second", reason);
  }

  function throttleBack(): void {
    const now = dateTimeNowAsValue();
    if (now - rateState.lastThrottledAt < THROTTLE_COOLDOWN_MS) {
      rateState.lastThrottledAt = now;
      return;
    }
    rateState.lastThrottledAt = now;
    const reduced = Math.max(MIN_RATE_PER_SECOND, rateState.current - 1);
    if (reduced < rateState.current) {
      applyRate(reduced, "(backing off after 429)");
    }
  }

  function recoverIfSettled(): void {
    const now = dateTimeNowAsValue();
    const settled = now - rateState.lastThrottledAt > RATE_RECOVERY_QUIET_PERIOD_MS;
    const dueToRecover = now - rateState.lastRecoveredAt > RATE_RECOVERY_QUIET_PERIOD_MS;
    if (settled && dueToRecover && rateState.current < ratePerSecond) {
      rateState.lastRecoveredAt = now;
      applyRate(Math.min(ratePerSecond, rateState.current + 1), "(recovering after quiet period)");
    }
  }

  limiter.on("failed", async (error: any, jobInfo: { retryCount: number }) => {
    if (statusCodeOf(error) !== 429) {
      return undefined;
    }
    throttleBack();
    if (jobInfo.retryCount >= MAX_RETRIES) {
      debugLog("Brevo rate limit (429); giving up after", MAX_RETRIES, "retries");
      return undefined;
    }
    const delay = retryDelayMs(jobInfo.retryCount, error);
    debugLog("Brevo rate limit (429); retry", jobInfo.retryCount + 1, "of", MAX_RETRIES, "in", friendlyDuration(delay));
    return delay;
  });

  limiter.on("done", () => recoverIfSettled());
  return limiter;
}

function temporaryFailure(statusCode: number): boolean {
  return statusCode === 429 || statusCode === 408 || statusCode >= 500;
}

function rateLimitResetMsOf(error: any): number | null {
  const header = error?.rawResponse?.headers?.get?.("x-sib-ratelimit-reset");
  const seconds = Number(header);
  return Number.isFinite(seconds) && seconds > 0 ? seconds * ONE_SECOND_MS + EVENTS_RESET_MARGIN_MS : null;
}

export function createEventsBottleneck(): Bottleneck {
  const limiter = new Bottleneck({maxConcurrent: 1, minTime: EVENTS_MIN_TIME_MS});
  limiter.on("failed", async (error: any, jobInfo: { retryCount: number }) => {
    const statusCode = statusCodeOf(error);
    const resetDelay = statusCode === 429 ? rateLimitResetMsOf(error) : null;
    const delay = resetDelay ?? retryDelayMs(jobInfo.retryCount, error);
    const willRetry = temporaryFailure(statusCode) && jobInfo.retryCount < EVENTS_MAX_RETRIES && delay <= EVENTS_MAX_WAIT_MS + EVENTS_RESET_MARGIN_MS;
    if (willRetry) {
      debugLog("Brevo events request failed with", statusCode, "- retry", jobInfo.retryCount + 1, "of", EVENTS_MAX_RETRIES, "in", friendlyDuration(delay));
      return delay;
    } else {
      return undefined;
    }
  });
  return limiter;
}

const brevoEventsLimiter = createEventsBottleneck();

export function scheduleBrevoEvents<T>(task: () => Promise<T>): Promise<T> {
  return brevoEventsLimiter.schedule(task);
}

const brevoLimiter = createBottleneckWithRatePerSecond(BREVO_RATE_PER_SECOND);

export function scheduleBrevo<T>(task: () => Promise<T>, endpoint?: string): Promise<T> {
  return brevoLimiter.schedule(async () => {
    try {
      return await task();
    } catch (error: any) {
      if (endpoint && statusCodeOf(error) === 429) {
        debugLog("Brevo rate limit (429) from endpoint:", endpoint);
      }
      throw error;
    }
  });
}
