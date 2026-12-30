import { Status } from "../../models/ramblers-upload-audit.model";
import { walkIdsDeletedBy } from "./ramblers-upload-completion";

describe("walkIdsDeletedBy", () => {
  const uploaded = {fileName: "mine.csv", walkIds: ["walk-1"]};
  const audit = (fileName: string, status = Status.SUCCESS): any => ({fileName, status});

  it("gives the walks this page deleted once its own upload succeeds", () => {
    expect(walkIdsDeletedBy(uploaded, [audit("mine.csv")])).toEqual(["walk-1"]);
  });

  it("gives nothing when somebody else's upload finishes", () => {
    expect(walkIdsDeletedBy(uploaded, [audit("theirs.csv")])).toEqual([]);
  });

  it("gives the walks that were deleted when a different walk failed, but not one that was not deleted", () => {
    const deletions = {fileName: "mine.csv", walkIds: ["walk-1", "walk-2"]};
    const failed = (localWalkId: string) => [{localWalkId, date: "02/08/2030", title: "Hill walk", problem: "Not listed"}];
    expect(walkIdsDeletedBy(deletions, [audit("mine.csv", Status.ERROR)], failed("walk-3"))).toEqual(["walk-1", "walk-2"]);
    expect(walkIdsDeletedBy(deletions, [audit("mine.csv", Status.ERROR)], failed("walk-2"))).toEqual(["walk-1"]);
    expect(walkIdsDeletedBy(deletions, [audit("mine.csv", Status.ERROR)], failed(null))).toEqual([]);
    expect(walkIdsDeletedBy(deletions, [audit("theirs.csv", Status.ERROR)], failed("walk-3"))).toEqual([]);
  });

  it("gives nothing when the upload failed, or this page uploaded nothing", () => {
    expect(walkIdsDeletedBy(uploaded, [audit("mine.csv", Status.ERROR)])).toEqual([]);
    expect(walkIdsDeletedBy(null, [audit("theirs.csv")])).toEqual([]);
    expect(walkIdsDeletedBy(uploaded, undefined)).toEqual([]);
  });
});
