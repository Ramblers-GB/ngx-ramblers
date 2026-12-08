import expect from "expect";
import { describe, it } from "mocha";
import { createBottleneckWithRatePerSecond } from "./rate-limiting";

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
