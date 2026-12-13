import { describe, expect, it } from "vitest";
import { importDestinationSegments } from "./inbox-import";

describe("where an old mailbox folder is copied to", () => {
  it("renames a top-level folder that mail apps would mistake for a built-in one", () => {
    expect(importDestinationSegments([], {path: "Sent Items", destinationPath: "Sent Items"})).toEqual(["Old Sent Items"]);
    expect(importDestinationSegments([], {path: "INBOX/Sent", destinationPath: "Sent"})).toEqual(["Old Sent"]);
  });

  it("keeps other names, and any name inside a chosen folder", () => {
    expect(importDestinationSegments([], {path: "Paths/Sent", destinationPath: "Paths/Sent"})).toEqual(["Paths", "Sent"]);
    expect(importDestinationSegments(["Archive"], {path: "Sent Items", destinationPath: "Sent Items"})).toEqual(["Archive", "Sent Items"]);
    expect(importDestinationSegments([], {path: "Paths", destinationPath: null})).toEqual(["Paths"]);
  });
});
