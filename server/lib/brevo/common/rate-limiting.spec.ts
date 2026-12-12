import expect from "expect";
import { describe, it } from "mocha";
import { dateTimeNowAsValue } from "../../shared/dates";
import { createBottleneckWithRatePerSecond, createEventsBottleneck } from "./rate-limiting";

describe("createBottleneckWithRatePerSecond", function () {
  this.timeout(15000);

  it("keeps running requests after backing off from a 429", async () => {
    const limiter = createBottleneckWithRatePerSecond(5);
    const attempts = {count: 0};
    const throttled = limiter.schedule(async () => {
      attempts.count += 1;
      if (attempts.count === 1) {
        throw {statusCode: 429};
      }
      return "retried";
    });
    const results = await Promise.all([throttled, ...Array.from({length: 12}, (_, index) => limiter.schedule(async () => index))]);

    expect(results[0]).toEqual("retried");
    expect(results.length).toEqual(13);
  });
});

describe("createEventsBottleneck", function () {
  this.timeout(15000);

  function rateLimited(resetSeconds: string) {
    return {statusCode: 429, rawResponse: {headers: new Headers({"x-sib-ratelimit-reset": resetSeconds})}};
  }

  it("holds every request until the reset time Brevo gives, then carries on", async () => {
    const limiter = createEventsBottleneck();
    const startedAt = dateTimeNowAsValue();
    const attempts: string[] = [];
    const first = limiter.schedule(async () => {
      attempts.push("first");
      if (attempts.length === 1) {
        throw rateLimited("1");
      } else {
        return "first";
      }
    });
    const second = limiter.schedule(async () => {
      attempts.push("second");
      return "second";
    });

    expect(await Promise.all([first, second])).toEqual(["first", "second"]);
    expect(attempts).toEqual(["first", "first", "second"]);
    expect(dateTimeNowAsValue() - startedAt).toBeGreaterThanOrEqual(1400);
  });

  it("retries a temporary server error but not a rejected request", async () => {
    const limiter = createEventsBottleneck();
    const attempts = {unavailable: 0, rejected: 0};
    const recovered = await limiter.schedule(async () => {
      attempts.unavailable += 1;
      if (attempts.unavailable === 1) {
        throw {statusCode: 503};
      } else {
        return "recovered";
      }
    });
    const rejected = await limiter.schedule(async () => {
      attempts.rejected += 1;
      throw {statusCode: 400};
    }).catch(caught => caught);

    expect(recovered).toEqual("recovered");
    expect(rejected).toEqual({statusCode: 400});
    expect(attempts).toEqual({unavailable: 2, rejected: 1});
  });

  it("fails straight away when the reset is too far off to wait for", async () => {
    const limiter = createEventsBottleneck();
    const error = rateLimited("3000");
    const attempts = {count: 0};
    const outcome = await limiter.schedule(async () => {
      attempts.count += 1;
      throw error;
    }).catch(caught => caught);

    expect(outcome).toBe(error);
    expect(attempts.count).toBe(1);
  });
});
