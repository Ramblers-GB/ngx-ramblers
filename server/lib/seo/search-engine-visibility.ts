import debug from "debug";
import { NextFunction, Request, Response } from "express";
import { envConfig } from "../env-config/env-config";
import { systemConfig } from "../config/system-config";
import { dateTimeNowAsValue } from "../shared/dates";

const debugLog = debug(envConfig.logNamespace("search-engine-visibility"));
debugLog.enabled = true;

const CACHE_TTL_MS = 5 * 60 * 1000;
const RETRY_AFTER_FAILURE_MS = 5 * 1000;
const cache = {known: false, hidden: false, expiry: 0, reading: null as Promise<void> | null};

async function readVisibility(): Promise<void> {
  try {
    cache.hidden = !!(await systemConfig())?.searchEngines?.hidden;
    cache.known = true;
    cache.expiry = dateTimeNowAsValue() + CACHE_TTL_MS;
  } catch (error: any) {
    cache.expiry = dateTimeNowAsValue() + RETRY_AFTER_FAILURE_MS;
    debugLog("could not read whether this site is hidden from search engines:", error?.message || error);
  }
}

export async function hiddenFromSearchEngines(): Promise<boolean> {
  if (!cache.reading && dateTimeNowAsValue() >= cache.expiry) {
    cache.reading = readVisibility().finally(() => {
      cache.reading = null;
    });
  }
  if (!cache.known) {
    await cache.reading;
  }
  return cache.hidden;
}

export function forgetSearchEngineVisibility(): void {
  cache.known = false;
  cache.hidden = false;
  cache.expiry = 0;
  cache.reading = null;
}

export function noIndexWhenHidden(req: Request, res: Response, next: NextFunction): void {
  if (req.path.startsWith("/api/health")) {
    next();
  } else {
    hiddenFromSearchEngines().then(hidden => {
      if (hidden) {
        res.setHeader("X-Robots-Tag", "noindex");
      }
      next();
    }).catch(next);
  }
}
