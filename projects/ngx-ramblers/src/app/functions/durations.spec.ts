import { describe, expect, it } from "vitest";
import { friendlyDuration, friendlyDurationBetween } from "./durations";

describe("friendlyDuration", () => {
  it("keeps milliseconds only for durations under a second", () => {
    expect(friendlyDuration(0)).toEqual("0 ms");
    expect(friendlyDuration(245.6)).toEqual("246 ms");
  });

  it("shows seconds, with one decimal place under ten seconds", () => {
    expect(friendlyDuration(1000)).toEqual("1 sec");
    expect(friendlyDuration(6545)).toEqual("6.5 secs");
    expect(friendlyDuration(7111)).toEqual("7.1 secs");
    expect(friendlyDuration(42400)).toEqual("42 secs");
  });

  it("shows minutes, hours and days", () => {
    expect(friendlyDuration(90000)).toEqual("1.5 mins");
    expect(friendlyDuration(6 * 3600 * 1000)).toEqual("6 hours");
    expect(friendlyDuration(3600 * 1000 + 20 * 60 * 1000)).toEqual("1 hour 20 mins");
    expect(friendlyDuration(26 * 3600 * 1000 + 60 * 1000)).toEqual("1 day 2 hours 1 min");
  });

  it("moves up to the next unit when rounding reaches it", () => {
    expect(friendlyDuration(999.6)).toEqual("1 sec");
    expect(friendlyDuration(59999)).toEqual("1 min");
    expect(friendlyDuration(3599999)).toEqual("1 hour");
    expect(friendlyDuration(7199999)).toEqual("2 hours");
    expect(friendlyDuration(86399999)).toEqual("1 day");
  });

  it("marks a negative duration and ignores values that are not numbers", () => {
    expect(friendlyDuration(-2000)).toEqual("-2 secs");
    expect(friendlyDuration(NaN)).toEqual("");
    expect(friendlyDuration(undefined)).toEqual("");
  });

  it("measures the time between two moments", () => {
    expect(friendlyDurationBetween(1000, 4000)).toEqual("3 secs");
  });
});
