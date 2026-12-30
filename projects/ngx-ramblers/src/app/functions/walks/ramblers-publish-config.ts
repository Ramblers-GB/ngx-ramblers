import { isFinite } from "es-toolkit/compat";
import { DEFAULT_RAMBLERS_PUBLISH_CONFIG, RamblersPublishConfig, RamblersPublishMode } from "../../models/ramblers-publish-queue.model";
import { WalksConfig } from "../../models/walks-config.model";

function wholeNumberWithin(value: number, minimum: number, maximum: number, fallback: number): number {
  return isFinite(value) ? Math.min(Math.max(Math.round(value), minimum), maximum) : fallback;
}

export function ramblersPublishConfigFrom(walksConfig: Partial<WalksConfig> | null): RamblersPublishConfig {
  const configured = walksConfig?.ramblersPublish;
  return {
    mode: configured?.mode === RamblersPublishMode.AUTOMATIC ? RamblersPublishMode.AUTOMATIC : RamblersPublishMode.MANUAL,
    waitMinutes: wholeNumberWithin(configured?.waitMinutes, 0, 1440, DEFAULT_RAMBLERS_PUBLISH_CONFIG.waitMinutes),
    retries: wholeNumberWithin(configured?.retries, 0, 10, DEFAULT_RAMBLERS_PUBLISH_CONFIG.retries),
    emailOnFailure: configured?.emailOnFailure ?? DEFAULT_RAMBLERS_PUBLISH_CONFIG.emailOnFailure
  };
}
