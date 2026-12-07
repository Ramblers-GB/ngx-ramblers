import expect from "expect";
import { describe, it } from "mocha";
import {
  databaseCommandKey,
  databaseCommandRateSummary,
  emptyDatabaseCommandTally,
  recordDatabaseCommand
} from "./database-command-monitor";

describe("database command monitor", () => {
  it("names the collection a command targets", () => {
    expect(databaseCommandKey({commandName: "find", command: {find: "inboxThreads", filter: {}}})).toBe("find inboxThreads");
    expect(databaseCommandKey({commandName: "getMore", command: {getMore: 42, collection: "members"}})).toBe("getMore members");
  });

  it("falls back to the command name when there is no collection", () => {
    expect(databaseCommandKey({commandName: "aggregate", command: {aggregate: 1}})).toBe("aggregate");
    expect(databaseCommandKey({commandName: "ping", command: {ping: 1}})).toBe("ping");
  });

  it("warns when the rate reaches the threshold and lists the busiest commands first", () => {
    const tally = emptyDatabaseCommandTally(0);
    Array.from({length: 1500}).forEach(() => recordDatabaseCommand(tally, "find inboxThreads"));
    Array.from({length: 300}).forEach(() => recordDatabaseCommand(tally, "update members"));
    const summary = databaseCommandRateSummary(tally, 60000, 20);
    expect(summary.total).toBe(1800);
    expect(summary.opsPerSecond).toBe(30);
    expect(summary.overThreshold).toBe(true);
    expect(summary.busiest).toEqual([{command: "find inboxThreads", count: 1500}, {command: "update members", count: 300}]);
  });

  it("stays quiet below the threshold", () => {
    const tally = emptyDatabaseCommandTally(0);
    Array.from({length: 60}).forEach(() => recordDatabaseCommand(tally, "find pageContent"));
    expect(databaseCommandRateSummary(tally, 60000, 20).overThreshold).toBe(false);
  });
});
