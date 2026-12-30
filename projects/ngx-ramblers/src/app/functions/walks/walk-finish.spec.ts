import { describe, expect, it } from "vitest";
import { clearDifferentCircularFinish } from "./walk-finish";

function groupEvent(shape: string, finishPostcode: string): any {
  return {shape, start_location: {postcode: "AB1 2CD"}, end_location: {postcode: finishPostcode}};
}

describe("clearDifferentCircularFinish", () => {
  it("removes a finish that differs from the start of a circular walk", () => {
    const event = groupEvent("circular", "AB1 2CE");
    clearDifferentCircularFinish(event);
    expect(event.end_location).toBeNull();
    expect(event.start_location.postcode).toBe("AB1 2CD");
  });

  it("keeps the finish of a linear walk", () => {
    const event = groupEvent("linear", "AB1 2CE");
    clearDifferentCircularFinish(event);
    expect(event.end_location.postcode).toBe("AB1 2CE");
  });

  it("leaves a circular walk alone when it finishes at its start", () => {
    const event = groupEvent("circular", "AB1 2CD");
    clearDifferentCircularFinish(event);
    expect(event.end_location.postcode).toBe("AB1 2CD");
  });
});
