import expect from "expect";
import { describe, it, beforeEach } from "mocha";
import { Request } from "express";
import sinon from "sinon";
import {
  clientKeyFromRequest,
  OS_TILE_PER_MINUTE,
  resetOsTileLimiter,
  takeTileAllowance,
  userAgentFromRequest
} from "./os-maps-tile-limiter";

describe("os-maps-tile-limiter", () => {

  beforeEach(() => {
    resetOsTileLimiter();
  });

  it("allows the first tile request", () => {
    const result = takeTileAllowance("1.1.1.1");
    expect(result.allowed).toEqual(true);
    expect(result.dayCount).toEqual(1);
  });

  it("rejects a client that exceeds the per-minute cap", () => {
    const allowed = Array.from({length: OS_TILE_PER_MINUTE}, () => takeTileAllowance("2.2.2.2"));
    const blocked = takeTileAllowance("2.2.2.2");
    expect(allowed.every(item => item.allowed)).toEqual(true);
    expect(blocked.allowed).toEqual(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
  });

  it("logs a refused client once, not for every refused tile", () => {
    const allowed = Array.from({length: OS_TILE_PER_MINUTE}, () => takeTileAllowance("5.5.5.5"));
    const refused = Array.from({length: 3}, () => takeTileAllowance("5.5.5.5"));
    expect(allowed.some(item => item.refusalToLog)).toEqual(false);
    expect(refused.map(item => item.refusalToLog)).toEqual([true, false, false]);
  });

  it("logs a client again when it is still being refused an hour later", () => {
    const clock = sinon.useFakeTimers({now: 1_800_000_000_000, toFake: ["Date"]});
    try {
      Array.from({length: OS_TILE_PER_MINUTE + 1}, () => takeTileAllowance("6.6.6.6"));
      clock.tick(60 * 60 * 1000);
      const refusedLater = Array.from({length: OS_TILE_PER_MINUTE + 1}, () => takeTileAllowance("6.6.6.6"));
      expect(refusedLater.at(-1).refusalToLog).toEqual(true);
    } finally {
      clock.restore();
    }
  });

  it("reads the browser a request names, and copes when there is none", () => {
    expect(userAgentFromRequest({headers: {"user-agent": "ExampleBot/1.0"}} as unknown as Request)).toEqual("ExampleBot/1.0");
    expect(userAgentFromRequest({headers: {}} as unknown as Request)).toEqual("unknown");
  });

  it("does not share one client's cap with another", () => {
    Array.from({length: OS_TILE_PER_MINUTE}, () => takeTileAllowance("3.3.3.3"));
    expect(takeTileAllowance("4.4.4.4").allowed).toEqual(true);
  });

  it("reads the first x-forwarded-for address", () => {
    const req = {
      headers: {"x-forwarded-for": "  9.9.9.9, 8.8.8.8"},
      ip: "10.0.0.1",
      socket: {remoteAddress: "10.0.0.2"}
    } as unknown as Request;
    expect(clientKeyFromRequest(req)).toEqual("9.9.9.9");
  });
});
