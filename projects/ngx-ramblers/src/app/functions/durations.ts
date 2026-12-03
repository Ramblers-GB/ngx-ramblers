import { pluraliseWithCount } from "./strings";

const MILLIS_PER_SECOND = 1000;
const SECONDS_PER_MINUTE = 60;
const MINUTES_PER_HOUR = 60;
const MINUTES_PER_DAY = 1440;

function rounded(value: number, decimals: number): number {
  const factor = Math.pow(10, decimals);
  return Math.round(value * factor) / factor;
}

function durationInWholeMinutes(totalMinutes: number): string {
  const days = Math.floor(totalMinutes / MINUTES_PER_DAY);
  const hours = Math.floor((totalMinutes % MINUTES_PER_DAY) / MINUTES_PER_HOUR);
  const minutes = totalMinutes % MINUTES_PER_HOUR;
  return [
    days > 0 ? pluraliseWithCount(days, "day") : null,
    hours > 0 ? pluraliseWithCount(hours, "hour") : null,
    minutes > 0 ? pluraliseWithCount(minutes, "min") : null
  ].filter(part => !!part).join(" ");
}

function positiveDuration(milliseconds: number): string {
  const seconds = milliseconds / MILLIS_PER_SECOND;
  const roundedSeconds = rounded(seconds, seconds < 10 ? 1 : 0);
  const roundedMinutes = rounded(seconds / SECONDS_PER_MINUTE, 1);
  if (Math.round(milliseconds) < MILLIS_PER_SECOND) {
    return pluraliseWithCount(Math.round(milliseconds), "ms", "ms");
  } else if (roundedSeconds < SECONDS_PER_MINUTE) {
    return pluraliseWithCount(roundedSeconds, "sec");
  } else if (roundedMinutes < MINUTES_PER_HOUR) {
    return pluraliseWithCount(roundedMinutes, "min");
  } else {
    return durationInWholeMinutes(Math.round(seconds / SECONDS_PER_MINUTE));
  }
}

export function friendlyDuration(milliseconds: number): string {
  const value = Number(milliseconds);
  if (!Number.isFinite(value)) {
    return "";
  } else if (value < 0) {
    return `-${positiveDuration(-value)}`;
  } else {
    return positiveDuration(value);
  }
}

export function friendlyDurationBetween(fromTime: number, toTime: number): string {
  return friendlyDuration(toTime - fromTime);
}
