import expect from "expect";
import { describe, it } from "mocha";
import { RamblersWalkSummary } from "../../../../models/ramblers-walk-summary";
import { WalkEditField } from "../../../../../../../projects/ngx-ramblers/src/app/models/ramblers-walks-manager.model";
import { createdWalks, datesListedFor, walkForImages, walksBeingReplaced, walksListUrlFor, walksToDelete } from "./upload-job-walks";

const BASE = "https://walks.example.org.uk/go-walking/group-walks/";
const HILL = {date: "02/08/2030", title: "Hill walk"};

function listed(id: string, title: string, status: string, cancelled = false, walkDate = "Fri, 2 Aug 2030"): RamblersWalkSummary {
  return {tableRow: null, walkId: `${BASE}${id}`, walkDate, title, status, currentlySelected: false, cancelled};
}

function ids(walks: RamblersWalkSummary[]): string[] {
  return walks.map(walk => walk.walkId.replace(BASE, ""));
}

describe("walks belonging to an upload job", () => {
  const cancelledNotice = listed("cancelled", "River walk", "Published", true);
  const handTypedDraft = listed("typed", "Coffee morning walk", "Draft");
  const hill = listed("hill", "Hill walk", "Published");

  it("deletes nothing when a new walk is uploaded alongside a cancelled walk and somebody's draft", () => {
    expect(walksToDelete([cancelledNotice, handTypedDraft], {walkDeletions: [], walkUploads: [], uploadedRows: [HILL]})).toEqual([]);
  });

  it("deletes the walks asked for and the walk being replaced, and nothing else", () => {
    const removed = listed("removed", "Old walk", "Published");
    const job = {walkDeletions: [`${BASE}removed`], walkUploads: [{...HILL, walkId: `${BASE}hill`}], uploadedRows: [HILL]};
    expect(ids(walksToDelete([cancelledNotice, handTypedDraft, hill, removed], job))).toEqual(["hill", "removed"]);
  });

  it("clears a draft left by an earlier failed upload of the same walk", () => {
    const leftover = listed("leftover", "Hill walk", "Draft");
    expect(ids(walksToDelete([handTypedDraft, leftover], {walkDeletions: [], walkUploads: [], uploadedRows: [HILL]}))).toEqual(["leftover"]);
  });

  it("keeps a published walk with the same title and date when a new walk is uploaded", () => {
    expect(walksToDelete([hill], {walkDeletions: [], walkUploads: [], uploadedRows: [HILL]})).toEqual([]);
  });

  it("replaces only the walk with the matching id when two share a title and date", () => {
    expect(ids(walksBeingReplaced([listed("hill-2", "Hill walk", "Published"), hill], [{...HILL, walkId: `${BASE}hill`}]))).toEqual(["hill"]);
  });

  it("falls back to title and date only when a single walk fits", () => {
    const upload = {...HILL, walkId: `${BASE}changed-link`};
    expect(ids(walksBeingReplaced([hill, cancelledNotice], [upload]))).toEqual(["hill"]);
    expect(walksBeingReplaced([hill, listed("hill-2", "Hill walk", "Published")], [upload])).toEqual([]);
  });

  describe("finding the walks an upload created", () => {
    const created = listed("created", "Hill walk", "Draft");
    const found = (walks: RamblersWalkSummary[], rows = [HILL], listedBefore: string[] = [], allowChangedTitle = true) =>
      createdWalks(walks, rows, listedBefore, allowChangedTitle).map(walk => walk ? walk.walkId.replace(BASE, "") : null);

    it("finds only the draft with the uploaded title and date", () => {
      const otherDate = listed("other-date", "Hill walk", "Draft", false, "Sat, 3 Aug 2030");
      expect(found([handTypedDraft, created, otherDate, hill], [HILL], [handTypedDraft.walkId])).toEqual(["created"]);
    });

    it("matches a title that Walks Manager has shortened or given different punctuation", () => {
      expect(found([listed("created", "Hill wa...", "Draft")])).toEqual(["created"]);
      expect(found([listed("created", "Alex\u2019s hill \u2013 walk", "Draft")], [{...HILL, title: "Alex's hill - walk"}], [], false)).toEqual(["created"]);
    });

    it("finds every walk in a mixed batch when one title has been changed", () => {
      const river = {date: HILL.date, title: "River walk"};
      const changed = listed("changed", "River stroll", "Draft");
      expect(found([changed, created, handTypedDraft], [HILL, river], [handTypedDraft.walkId])).toEqual(["created", "changed"]);
      expect(found([changed, created, handTypedDraft], [HILL, river], [handTypedDraft.walkId], false)).toEqual(["created", null]);
    });

    it("still finds the other walks when one cannot be identified", () => {
      const river = {date: HILL.date, title: "River walk"};
      const unknown = [listed("unknown-1", "First stroll", "Draft"), listed("unknown-2", "Second stroll", "Draft")];
      expect(found([...unknown, created], [HILL, river])).toEqual(["created", null]);
    });

    it("does not take an older published walk with the same title and date as the new one", () => {
      expect(found([hill])).toEqual([null]);
      expect(found([hill, created])).toEqual(["created"]);
    });

    it("never takes a draft that was listed before the upload", () => {
      expect(found([handTypedDraft], [HILL], [handTypedDraft.walkId])).toEqual([null]);
    });

    it("gives two rows with the same title and date a walk each", () => {
      expect(found([created, listed("created-2", "Hill walk", "Draft")], [HILL, HILL])).toEqual(["created", "created-2"]);
    });

    it("adds images to the new draft rather than an older published walk", () => {
      expect(walkForImages([hill, created], {...HILL, walkId: null}, [HILL], [created])).toBe(created);
      expect(walkForImages([hill], {...HILL, walkId: null}, [HILL], [null])).toBeNull();
    });
  });

  it("edits the walk with the matching id, and never another walk on the same date", () => {
    expect(walkForImages([handTypedDraft, hill], {...HILL, walkId: `${BASE}hill`}, [], [])).toBe(hill);
    expect(walkForImages([handTypedDraft], {...HILL, walkId: `${BASE}hill`}, [], [])).toBeNull();
  });

  it("lists walks from the earliest date, including the old date of a walk being moved later", () => {
    const moved: any = {date: "05/09/2030", title: "Hill walk", fieldChanges: [{field: WalkEditField.DATE, existingValue: "2030-08-02", value: "2030-09-05"}]};
    expect(walksListUrlFor(datesListedFor(moved))).toContain("d[min]=2030-08-02");
    expect(walksListUrlFor(["05/09/2030", HILL.date])).toContain("d[min]=2030-08-02");
  });
});
