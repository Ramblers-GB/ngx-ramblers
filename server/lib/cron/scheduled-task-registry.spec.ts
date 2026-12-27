import expect from "expect";
import { afterEach, describe, it } from "mocha";
import * as cron from "node-cron";
import sinon from "sinon";
import { DateTime } from "luxon";
import { ScheduledTasksConfiguration } from "../../../projects/ngx-ramblers/src/app/models/scheduled-task.model";
import { Environment } from "../../../projects/ngx-ramblers/src/app/models/environment.model";
import { ScheduledTaskDefinition } from "./scheduled-task-registry.model";
import { carryForwardConfiguration, createScheduledCronTask, cronScheduleDescription, runtimeEnabled } from "./scheduled-task-registry";

function partInZone(date: Date, type: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).formatToParts(date).find(part => part.type === type)!.value;
}

describe("cronScheduleDescription", () => {
  it("describes each registered task schedule", () => {
    expect(cronScheduleDescription("0 */6 * * *")).toEqual("Every 6 hours at 00 minutes past");
    expect(cronScheduleDescription("0 8 * * *")).toEqual("Daily at 8:00 am");
    expect(cronScheduleDescription("15 */2 * * *")).toEqual("Every 2 hours at 15 minutes past");
    expect(cronScheduleDescription("5 0 * * *")).toEqual("Daily at 12:05 am");
  });

  it("describes common edited weekly and monthly schedules", () => {
    expect(cronScheduleDescription("30 9 * * 1")).toEqual("Weekly on Monday at 9:30 am");
    expect(cronScheduleDescription("0 9 * * 1-5")).toEqual("Weekly on Monday to Friday at 9:00 am");
    expect(cronScheduleDescription("10 18 1 * *")).toEqual("Monthly on day 1 at 6:10 pm");
  });

  it("identifies custom cron schedules that do not map to common display patterns", () => {
    expect(cronScheduleDescription("0 9 * 1 1")).toEqual("Custom schedule (0 9 * 1 1)");
  });

  it("describes a task that runs every minute in plain words", () => {
    expect(cronScheduleDescription("* * * * *")).toEqual("Every minute");
    expect(cronScheduleDescription("*/1 * * * *")).toEqual("Every minute");
    expect(cronScheduleDescription("*/5 * * * *")).toEqual("Every 5 minutes");
    expect(cronScheduleDescription("every day")).toEqual("Custom schedule (every day)");
  });
});

describe("scheduled task timezone", () => {
  const sandbox = sinon.createSandbox();
  afterEach(() => sandbox.restore());

  it("resolves '0 3 * * *' to the next 03:00 in Europe/London regardless of the host timezone", () => {
    const task = cron.createTask("0 3 * * *", async () => {}, {timezone: "Europe/London"});
    task.start();
    const next = task.getNextRun();
    task.destroy();
    expect(next).toBeTruthy();
    expect(partInZone(next!, "hour")).toEqual("03");
    expect(partInZone(next!, "minute")).toEqual("00");
  });

  ["2026-03-28T12:00:00Z", "2026-10-24T12:00:00Z"].forEach(now => {
    it(`keeps the next daily 03:00 run at London wall-clock time across the clock change after ${now}`, () => {
      sandbox.useFakeTimers({now: DateTime.fromISO(now).toMillis()});
      const task = cron.createTask("0 3 * * *", async () => null, {timezone: "Europe/London"});
      try {
        task.start();
        const next = task.getNextRun();
        expect(next).toBeTruthy();
        expect(partInZone(next!, "hour")).toEqual("03");
        expect(partInZone(next!, "minute")).toEqual("00");
        expect(DateTime.fromJSDate(next!).setZone("Europe/London").day).toEqual(now.includes("03-28") ? 29 : 25);
      } finally {
        task.destroy();
      }
    });
  });
});

describe("a scheduled task whose timer fires late", () => {
  const sandbox = sinon.createSandbox();
  afterEach(() => sandbox.restore());

  async function runsAfterSleeping(sleptMs: number): Promise<number> {
    const startedAt = DateTime.fromISO("2026-06-15T10:14:00Z").toMillis();
    const clock = sandbox.useFakeTimers({now: startedAt}) as sinon.SinonFakeTimers & {tickAsync(ms: number): Promise<number>};
    const run = sandbox.stub().resolves();
    const task = createScheduledCronTask("15 * * * *", run);
    try {
      task.start();
      clock.setSystemTime(startedAt + sleptMs);
      await clock.tickAsync(61 * 1000);
      return run.callCount;
    } finally {
      task.destroy();
    }
  }

  it("still runs after the server slept for a few seconds", async () => {
    expect(await runsAfterSleeping(4000)).toEqual(1);
  });

  it("leaves a run more than ten minutes late to the overdue check", async () => {
    expect(await runsAfterSleeping(11 * 60 * 1000)).toEqual(0);
  });
});

describe("carryForwardConfiguration", () => {
  it("carries a previously-enabled task forward so a renamed id stays enabled", () => {
    const current: ScheduledTasksConfiguration = {
      enabled: {"all-environments-backup": true},
      cronExpressions: {"all-environments-backup": "0 3 * * *"},
      settings: {"all-environments-backup": {mongoDumpConcurrency: 2}}
    };
    const {sourceId, migrated} = carryForwardConfiguration(current, "backups", ["all-environments-backup"]);
    expect(sourceId).toEqual("all-environments-backup");
    expect(migrated.enabled["backups"]).toEqual(true);
    expect(migrated.cronExpressions["backups"]).toEqual("0 3 * * *");
    expect(migrated.settings!["backups"]).toEqual({mongoDumpConcurrency: 2});
    expect(migrated.enabled["all-environments-backup"]).toEqual(true);
  });

  it("does not overwrite configuration already saved under the current id", () => {
    const current: ScheduledTasksConfiguration = {
      enabled: {"backups": false, "all-environments-backup": true},
      cronExpressions: {},
      settings: {}
    };
    const {sourceId, migrated} = carryForwardConfiguration(current, "backups", ["all-environments-backup"]);
    expect(sourceId).toBeNull();
    expect(migrated).toBe(current);
    expect(migrated.enabled["backups"]).toEqual(false);
  });

  it("makes no change when no legacy id has saved configuration", () => {
    const current: ScheduledTasksConfiguration = {enabled: {}, cronExpressions: {}, settings: {}};
    const {sourceId, migrated} = carryForwardConfiguration(current, "backups", ["all-environments-backup"]);
    expect(sourceId).toBeNull();
    expect(migrated).toBe(current);
  });
});

describe("where scheduled tasks start", () => {
  const savedMachineId = process.env[Environment.FLY_MACHINE_ID];
  const task = (extra: Partial<ScheduledTaskDefinition> = {}): ScheduledTaskDefinition => ({
    id: "team-emails-member-sync",
    name: "Ramblers Team Emails member sync",
    description: "",
    cronExpression: "30 5 * * *",
    enabled: true,
    run: () => Promise.resolve(),
    ...extra
  });

  afterEach(() => {
    if (savedMachineId) {
      process.env[Environment.FLY_MACHINE_ID] = savedMachineId;
    } else {
      delete process.env[Environment.FLY_MACHINE_ID];
    }
  });

  it("does not start them on a local server, even one connected to a live site's database", () => {
    delete process.env[Environment.FLY_MACHINE_ID];
    expect(runtimeEnabled(task())).toEqual(false);
  });

  it("starts them on a Fly machine", () => {
    process.env[Environment.FLY_MACHINE_ID] = "d8d1234fee5678";
    expect(runtimeEnabled(task())).toEqual(true);
  });

  it("still applies a task's own condition on a Fly machine", () => {
    process.env[Environment.FLY_MACHINE_ID] = "d8d1234fee5678";
    expect(runtimeEnabled(task({runtimeEnabled: () => false}))).toEqual(false);
  });
});
