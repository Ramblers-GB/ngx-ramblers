import debug from "debug";
import { hostname } from "os";
import { randomUUID } from "crypto";
import { envConfig } from "../env-config/env-config";
import { scheduledTaskClaim } from "../mongo/models/scheduled-task-claim";
import { DateTime } from "luxon";
import { dateTimeNowAsValue } from "../shared/dates";
import { escapeRegExp } from "../migration/text-exclusions";

const debugLog = debug(envConfig.logNamespace("cron:scheduled-task-claim"));
debugLog.enabled = true;

const DUPLICATE_KEY_ERROR = 11000;
export const SCHEDULED_TASK_CLAIM_LEASE_MS = 10 * 60 * 1000;
const LEASE_RENEWAL_MS = 2 * 60 * 1000;

export function scheduledTaskClaimHolderOn(host: string): string {
  return `${host}:${process.pid}:${randomUUID()}`;
}

export const scheduledTaskClaimHolder = scheduledTaskClaimHolderOn(hostname());

export function scheduledSlotKey(when: DateTime): string {
  return when.toUTC().startOf("minute").toISO();
}

export function manualSlotKey(when: DateTime): string {
  return `manual:${when.toUTC().toISO()}`;
}

export async function claimScheduledTaskSlot(taskId: string, slot: string, holder: string = scheduledTaskClaimHolder, nowMs: number = dateTimeNowAsValue()): Promise<boolean> {
  try {
    await scheduledTaskClaim.findOneAndUpdate(
      {_id: taskId, slot: {$ne: slot}, $or: [{running: false}, {expiresAt: {$lt: nowMs}}]},
      {$set: {slot, holder, running: true, expiresAt: nowMs + SCHEDULED_TASK_CLAIM_LEASE_MS}},
      {upsert: true, new: true}
    ).exec();
    return true;
  } catch (error: any) {
    if (error?.code === DUPLICATE_KEY_ERROR) {
      return false;
    } else {
      throw error;
    }
  }
}

export async function scheduledTaskSlotClaimed(taskId: string, slot: string): Promise<boolean> {
  return !!(await scheduledTaskClaim.exists({_id: taskId, slot}).exec());
}

export async function renewScheduledTaskClaim(taskId: string, holder: string = scheduledTaskClaimHolder, nowMs: number = dateTimeNowAsValue()): Promise<void> {
  await scheduledTaskClaim.updateOne({_id: taskId, holder, running: true}, {$set: {expiresAt: nowMs + SCHEDULED_TASK_CLAIM_LEASE_MS}}).exec();
}

export async function releaseScheduledTaskClaim(taskId: string, holder: string = scheduledTaskClaimHolder): Promise<void> {
  await scheduledTaskClaim.updateOne({_id: taskId, holder}, {$set: {running: false}}).exec();
}

export async function releaseClaimLeftByEarlierProcess(taskId: string, host: string = hostname(), holder: string = scheduledTaskClaimHolder): Promise<boolean> {
  const result = await scheduledTaskClaim.updateOne(
    {_id: taskId, running: true, holder: {$regex: `^${escapeRegExp(host)}:`, $ne: holder}},
    {$set: {running: false}}
  ).exec();
  return result.modifiedCount > 0;
}

export async function whileHoldingScheduledTaskClaim<T>(taskId: string, work: () => Promise<T>): Promise<T> {
  const renewal = setInterval(() => {
    renewScheduledTaskClaim(taskId).catch(error => debugLog(`Failed to renew claim for scheduled task "${taskId}":`, error?.message || error));
  }, LEASE_RENEWAL_MS);
  renewal.unref();
  try {
    return await work();
  } finally {
    clearInterval(renewal);
    await releaseScheduledTaskClaim(taskId).catch(error => debugLog(`Failed to release claim for scheduled task "${taskId}":`, error?.message || error));
  }
}
