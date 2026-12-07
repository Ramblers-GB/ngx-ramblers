import debug from "debug";
import mongoose from "mongoose";
import { isString, sortBy, toPairs } from "es-toolkit/compat";
import { envConfig } from "../env-config/env-config";
import { dateTimeNowAsValue } from "../shared/dates";
import {
  DatabaseCommandRateSummary,
  DatabaseCommandStartedEvent,
  DatabaseCommandTally
} from "./database-command-monitor.model";

const debugLog = debug(envConfig.logNamespace("database-command-monitor"));
debugLog.enabled = true;

export const DATABASE_COMMAND_WARNING_OPS_PER_SECOND = 20;
const TALLY_INTERVAL_MS = 60000;
const BUSIEST_COMMANDS_SHOWN = 8;
const monitor = {tally: emptyDatabaseCommandTally(dateTimeNowAsValue()), started: false};

export function emptyDatabaseCommandTally(startedAt: number): DatabaseCommandTally {
  return {startedAt, total: 0, byCommand: {}};
}

export function databaseCommandKey(event: DatabaseCommandStartedEvent): string {
  const target = event.commandName === "getMore" ? event.command?.collection : event.command?.[event.commandName];
  return isString(target) && target.length > 0 ? `${event.commandName} ${target}` : event.commandName;
}

export function recordDatabaseCommand(tally: DatabaseCommandTally, key: string): void {
  tally.total += 1;
  tally.byCommand[key] = (tally.byCommand[key] || 0) + 1;
}

export function databaseCommandRateSummary(tally: DatabaseCommandTally, endedAt: number, warningOpsPerSecond: number): DatabaseCommandRateSummary {
  const seconds = Math.max(1, (endedAt - tally.startedAt) / 1000);
  const opsPerSecond = tally.total / seconds;
  const busiest = sortBy(toPairs(tally.byCommand).map(([command, count]) => ({command, count})), [entry => -entry.count, entry => entry.command])
    .slice(0, BUSIEST_COMMANDS_SHOWN);
  return {total: tally.total, opsPerSecond, busiest, overThreshold: opsPerSecond >= warningOpsPerSecond};
}

function reportTally(): void {
  const endedAt = dateTimeNowAsValue();
  const summary = databaseCommandRateSummary(monitor.tally, endedAt, DATABASE_COMMAND_WARNING_OPS_PER_SECOND);
  monitor.tally = emptyDatabaseCommandTally(endedAt);
  if (summary.overThreshold) {
    debugLog("high database load: %s ops/s (%d commands in the last minute, warning at %d ops/s), busiest: %s",
      summary.opsPerSecond.toFixed(1), summary.total, DATABASE_COMMAND_WARNING_OPS_PER_SECOND,
      summary.busiest.map(entry => `${entry.command}=${entry.count}`).join(", "));
  }
}

export function startDatabaseCommandMonitor(): void {
  if (!monitor.started) {
    monitor.started = true;
    monitor.tally = emptyDatabaseCommandTally(dateTimeNowAsValue());
    mongoose.connection.getClient().on("commandStarted", (event: DatabaseCommandStartedEvent) => recordDatabaseCommand(monitor.tally, databaseCommandKey(event)));
    setInterval(reportTally, TALLY_INTERVAL_MS).unref();
    debugLog("watching database commands, warning above %d ops/s", DATABASE_COMMAND_WARNING_OPS_PER_SECOND);
  }
}
