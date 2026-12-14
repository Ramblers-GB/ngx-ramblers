import expect from "expect";
import sinon from "sinon";
import { afterEach, beforeEach, describe, it } from "mocha";
import { BackupSessionStatus } from "../../../projects/ngx-ramblers/src/app/models/backup-session.model";
import { DEFAULT_BACKUPS_TASK_SETTINGS } from "../../../projects/ngx-ramblers/src/app/models/scheduled-task.model";
import { BackupAndRestoreService } from "../backup/backup-and-restore-service";
import { dateTimeNowAsValue } from "../shared/dates";
import { backupEnvironment } from "./backups-run";

describe("scheduled backup of one site", () => {
  const minute = 60 * 1000;
  const settings = {...DEFAULT_BACKUPS_TASK_SETTINGS, perEnvironmentTimeoutMinutes: 45, maxRetries: 1, retryDelaySeconds: 60};
  const sandbox = sinon.createSandbox();
  const service = new BackupAndRestoreService([], {});

  beforeEach(() => sandbox.useFakeTimers());
  afterEach(() => sandbox.restore());

  function backupFinishingAfter(minutes: number, status: BackupSessionStatus, error?: string) {
    const finishAt = dateTimeNowAsValue() + minutes * minute;
    sandbox.stub(service, "sessionStatus").callsFake(async () => dateTimeNowAsValue() >= finishAt ? {status, error} : {status: BackupSessionStatus.IN_PROGRESS});
    return sandbox.stub(service, "startBackup").resolves({_id: "session-1"} as any);
  }

  async function resultAfter(minutes: number): Promise<string | null> {
    const result = backupEnvironment(service, "group-example", settings);
    await (sandbox.clock as any).tickAsync(minutes * minute);
    return result;
  }

  it("waits for a slow backup that outlasts its timeout instead of starting it again", async () => {
    const start = backupFinishingAfter(53, BackupSessionStatus.COMPLETED);
    expect(await resultAfter(54)).toBeNull();
    expect(start.callCount).toEqual(1);
  });

  it("says how long it waited when the backup never finishes", async () => {
    const start = backupFinishingAfter(500, BackupSessionStatus.COMPLETED);
    expect(await resultAfter(91)).toEqual("still running after 90 minutes");
    expect(start.callCount).toEqual(1);
  });

  it("reports why a backup failed", async () => {
    backupFinishingAfter(2, BackupSessionStatus.FAILED, "no space left");
    expect(await resultAfter(3)).toEqual("no space left");
  });

  it("tries again when a backup could not be started", async () => {
    const start = backupFinishingAfter(5, BackupSessionStatus.COMPLETED);
    start.onFirstCall().rejects(new Error("connection lost"));
    expect(await resultAfter(10)).toBeNull();
    expect(start.callCount).toEqual(2);
  });
});
