import expect from "expect";
import { after, afterEach, before, describe, it } from "mocha";
import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import sinon from "sinon";
import { scheduledTaskClaim } from "../mongo/models/scheduled-task-claim";
import { dateTimeFromIso } from "../shared/dates";
import {
  claimScheduledTaskSlot,
  releaseClaimLeftByEarlierProcess,
  releaseScheduledTaskClaim,
  SCHEDULED_TASK_CLAIM_LEASE_MS,
  scheduledSlotKey,
  scheduledTaskClaimHolder,
  scheduledTaskClaimHolderOn,
  scheduledTaskSlotClaimed,
  whileHoldingScheduledTaskClaim
} from "./scheduled-task-claim";
import { createScheduledCronTask } from "./scheduled-task-registry";

describe("scheduled task claims shared by every server process", function () {
  this.timeout(60000);
  let server: MongoMemoryReplSet;
  const taskId = "team-emails-member-sync";
  const now = dateTimeFromIso("2026-12-17T05:30:00.400Z").toMillis();
  const firstMachine = "machine-a";
  const secondMachine = "machine-b";
  const todaysSlot = scheduledSlotKey(dateTimeFromIso("2026-12-17T05:30:00.400Z"));
  const tomorrowsSlot = scheduledSlotKey(dateTimeFromIso("2026-12-18T05:30:00.100Z"));

  before(async () => {
    server = await MongoMemoryReplSet.create({replSet: {count: 1}});
    await mongoose.connect(server.getUri(), {dbName: "scheduled-task-claims"});
    await scheduledTaskClaim.init();
  });

  afterEach(async () => {
    await scheduledTaskClaim.deleteMany({});
  });

  after(async () => {
    await mongoose.disconnect();
    await server?.stop();
  });

  it("names a slot by its minute, so triggers a fraction of a second apart share it", () => {
    expect(todaysSlot).toEqual("2026-12-17T05:30:00.000Z");
    expect(scheduledSlotKey(dateTimeFromIso("2026-12-17T05:30:00.900Z"))).toEqual(todaysSlot);
  });

  async function slotOfARunStartingLate(dueAt: string, lateByMs: number): Promise<string> {
    const startedAt = dateTimeFromIso(dueAt).toMillis() - 60 * 1000;
    const clock = sinon.useFakeTimers({now: startedAt}) as sinon.SinonFakeTimers & {tickAsync(ms: number): Promise<number>};
    const slots: string[] = [];
    const task = createScheduledCronTask("0 * * * *", async due => {
      slots.push(scheduledSlotKey(due));
    });
    try {
      task.start();
      clock.setSystemTime(startedAt + lateByMs);
      await clock.tickAsync(61 * 1000);
      return slots[0];
    } finally {
      task.destroy();
      clock.restore();
    }
  }

  it("does not let a server that woke late run a task another server already ran on time", async () => {
    const onTime = scheduledSlotKey(dateTimeFromIso("2026-12-17T10:00:00Z"));
    expect(await claimScheduledTaskSlot(taskId, onTime, firstMachine)).toBe(true);
    await releaseScheduledTaskClaim(taskId, firstMachine);

    const late = await slotOfARunStartingLate("2026-12-17T10:00:00Z", 3 * 60 * 1000);

    expect(await claimScheduledTaskSlot(taskId, late, secondMachine)).toBe(false);
  });

  it("lets only one process run a slot when two trigger it at once", async () => {
    const results = await Promise.all([
      claimScheduledTaskSlot(taskId, todaysSlot, firstMachine, now),
      claimScheduledTaskSlot(taskId, todaysSlot, secondMachine, now + 300)
    ]);
    expect(results.filter(claimed => claimed)).toHaveLength(1);
  });

  it("does not run a slot again after it has finished", async () => {
    expect(await claimScheduledTaskSlot(taskId, todaysSlot, firstMachine, now)).toBe(true);
    await releaseScheduledTaskClaim(taskId, firstMachine);
    expect(await claimScheduledTaskSlot(taskId, todaysSlot, secondMachine, now + 2000)).toBe(false);
    expect(await scheduledTaskSlotClaimed(taskId, todaysSlot)).toBe(true);
  });

  it("runs the next slot once the previous one has finished", async () => {
    expect(await claimScheduledTaskSlot(taskId, todaysSlot, firstMachine, now)).toBe(true);
    await releaseScheduledTaskClaim(taskId, firstMachine);
    expect(await claimScheduledTaskSlot(taskId, tomorrowsSlot, secondMachine, now + 1000)).toBe(true);
  });

  it("waits while another process is still running the task, and takes over once its lease has run out", async () => {
    expect(await claimScheduledTaskSlot(taskId, todaysSlot, firstMachine, now)).toBe(true);
    expect(await claimScheduledTaskSlot(taskId, tomorrowsSlot, secondMachine, now + 1000)).toBe(false);
    expect(await claimScheduledTaskSlot(taskId, tomorrowsSlot, secondMachine, now + SCHEDULED_TASK_CLAIM_LEASE_MS + 1)).toBe(true);
  });

  it("releases the claim even when the task fails", async () => {
    expect(await claimScheduledTaskSlot(taskId, todaysSlot)).toBe(true);
    await expect(whileHoldingScheduledTaskClaim(taskId, () => Promise.reject(new Error("task failed")))).rejects.toThrow("task failed");
    const claim = await scheduledTaskClaim.findById(taskId).lean().exec();
    expect(claim.holder).toEqual(scheduledTaskClaimHolder);
    expect(claim.running).toBe(false);
  });

  it("frees a claim left by a process on the same machine that was killed mid-run, so Run now works straight after the restart", async () => {
    const killedProcess = scheduledTaskClaimHolderOn("fly-machine-1");
    const restartedProcess = scheduledTaskClaimHolderOn("fly-machine-1");
    expect(await claimScheduledTaskSlot(taskId, todaysSlot, killedProcess, now)).toBe(true);
    expect(await releaseClaimLeftByEarlierProcess(taskId, "fly-machine-1", restartedProcess)).toBe(true);
    expect(await claimScheduledTaskSlot(taskId, "manual:2026-12-17T05:35:00.000Z", restartedProcess, now + 5 * 60 * 1000)).toBe(true);
  });

  it("leaves a claim held by another machine alone", async () => {
    const otherMachine = scheduledTaskClaimHolderOn("fly-machine-2");
    expect(await claimScheduledTaskSlot(taskId, todaysSlot, otherMachine, now)).toBe(true);
    expect(await releaseClaimLeftByEarlierProcess(taskId, "fly-machine-1", scheduledTaskClaimHolderOn("fly-machine-1"))).toBe(false);
    expect(await claimScheduledTaskSlot(taskId, "manual:2026-12-17T05:35:00.000Z", scheduledTaskClaimHolderOn("fly-machine-1"), now + 5 * 60 * 1000)).toBe(false);
  });
});
