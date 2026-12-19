import expect from "expect";
import { range } from "es-toolkit/compat";
import { afterEach, describe, it } from "mocha";
import { forgetMachineSuspends, machineWasSuspendedAt, notifyMachineResumed, onMachineResume, recordMachineSuspend } from "./machine-suspend";

describe("machine suspend windows", () => {
  afterEach(() => forgetMachineSuspends());

  it("knows a scheduled slot fell while the machine was asleep", () => {
    recordMachineSuspend({suspendedFrom: 1000, resumedAt: 5000});
    expect(machineWasSuspendedAt(3000)).toBe(true);
  });

  it("does not excuse a slot missed while the machine was awake", () => {
    recordMachineSuspend({suspendedFrom: 1000, resumedAt: 5000});
    expect(machineWasSuspendedAt(6000)).toBe(false);
    expect(machineWasSuspendedAt(500)).toBe(false);
  });

  it("still knows a slot fell in a sleep after the machine has napped many times since", () => {
    const minute = 60000;
    recordMachineSuspend({suspendedFrom: 0, resumedAt: 10 * minute});
    range(0, 60).forEach(nap => recordMachineSuspend({suspendedFrom: (11 + nap * 2) * minute, resumedAt: (12 + nap * 2) * minute}));
    expect(machineWasSuspendedAt(5 * minute)).toBe(true);
  });

  it("remembers the sleep before a long one, and forgets sleeps more than a day older", () => {
    const hour = 3600000;
    recordMachineSuspend({suspendedFrom: 0, resumedAt: hour});
    recordMachineSuspend({suspendedFrom: 2 * hour, resumedAt: 60 * hour});
    expect(machineWasSuspendedAt(hour / 2)).toBe(true);
    recordMachineSuspend({suspendedFrom: 61 * hour, resumedAt: 62 * hour});
    expect(machineWasSuspendedAt(hour / 2)).toBe(false);
  });

  it("runs every resume listener, even when one of them fails", async () => {
    const ran: string[] = [];
    onMachineResume(async () => { throw new Error("fictional failure"); });
    onMachineResume(async () => { ran.push("catch-up"); });
    await notifyMachineResumed();
    expect(ran).toEqual(["catch-up"]);
  });
});
