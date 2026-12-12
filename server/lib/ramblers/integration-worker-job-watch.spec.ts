import expect from "expect";
import { describe, it } from "mocha";
import { isNumber } from "es-toolkit/compat";
import { IntegrationWorkerQueueStatus } from "../../../projects/ngx-ramblers/src/app/models/integration-worker.model";
import { lostWorkerJobCheck } from "./integration-worker-job-watch";

describe("integration-worker-job-watch", () => {

  const job = {jobId: "job-1", type: "backup", label: "all"};
  const active: IntegrationWorkerQueueStatus = {activeJob: job, queuedJobs: []};
  const queued: IntegrationWorkerQueueStatus = {activeJob: {...job, jobId: "job-2"}, queuedJobs: [job]};
  const empty: IntegrationWorkerQueueStatus = {activeJob: null, queuedJobs: []};

  async function lostAfter(statuses: (IntegrationWorkerQueueStatus | Error)[]): Promise<boolean[]> {
    const remaining = [...statuses];
    const check = lostWorkerJobCheck("job-1", async () => {
      const next = remaining.shift();
      if (next instanceof Error) {
        throw next;
      } else {
        return next;
      }
    });
    return statuses.reduce(async (results, _status) => [...await results, isNumber(await check())], Promise.resolve([] as boolean[]));
  }

  it("keeps waiting while the worker has the job running or queued", async () => {
    expect(await lostAfter([queued, active, active])).toEqual([false, false, false]);
  });

  it("reports the job lost when two checks in a row cannot find it", async () => {
    expect(await lostAfter([active, empty, empty])).toEqual([false, false, true]);
  });

  it("starts counting again when the job reappears", async () => {
    expect(await lostAfter([empty, active, empty])).toEqual([false, false, false]);
  });

  it("does not treat a failed check as a lost job", async () => {
    expect(await lostAfter([empty, new Error("unreachable"), new Error("unreachable")])).toEqual([false, false, false]);
  });

});
