import expect from "expect";
import fs from "fs";
import os from "os";
import path from "path";
import { describe, it } from "mocha";
import { WalkImagesUpload } from "../../../../../models/walk-upload-metadata";
import { saveWalkUploadFailures, walkUploadFailuresFromJobPath } from "../../../../../ramblers/walk-upload-failures-file";
import { RamblersWalkSummary } from "../../../../models/ramblers-walk-summary";
import { dateTimeNowAsValue } from "../../../../../shared/dates";
import { WALK_IMAGES_TIME_LIMIT } from "../../../../config/serenity-timeouts";
import { WalkRequestParameters } from "../../../../models/walk-request-parameters";
import { ReportUnlistedWalks } from "./report-unlisted-walks";
import { PublishUploadedWalks } from "./publish-uploaded-walks";
import { UploadImagesForWalks } from "./upload-images-for-walks";
import { WalkUploadFailures } from "./walk-upload-failures";
import { WalksListedBeforeUpload } from "./walks-listed-before-upload";
import { listSettled } from "../../../questions/ramblers/walks-list-settled";

const HILL = {localWalkId: "walk-1", date: "02/08/2030", title: "Hill walk"};
const RIVER = {localWalkId: "walk-2", date: "03/08/2030", title: "River walk"};

const listed = (id: string, title: string, walkDate: string, status = "Draft"): RamblersWalkSummary => ({
  tableRow: null, walkId: `https://walks-manager.ramblers.org.uk/walks-manager/${id}`, walkDate, title, status, currentlySelected: false, cancelled: false
} as RamblersWalkSummary);

const hillDraft = listed("hill", "Hill walk", "Fri, 2 Aug 2030");
const riverDraft = listed("river", "River walk", "Sat, 3 Aug 2030");

const NEW_WALKS_ONLY: WalkRequestParameters = {
  fileName: "walks.csv", ramblersUser: "", walkCount: 1, walkDeletions: [], walkCancellations: [], walkUncancellations: [],
  walkUploads: [], uploadedRows: [HILL], existingWalks: [], walkImageUploads: []
};

function fakeActor(answers: () => any, failWhen: (activities: string) => boolean = () => false) {
  const attempted: string[] = [];
  return {
    attempted,
    published: () => attempted.filter(activities => activities.includes("Publish selected walks")).length,
    answer: async () => answers(),
    attemptsTo: async (...activities: any[]) => {
      const description = activities.map(activity => activity.toString()).join(" | ");
      attempted.push(description);
      if (failWhen(description)) {
        throw new Error("no success message");
      }
    }
  };
}

const imagesFor = (walk: typeof HILL): WalkImagesUpload => ({...walk, images: [], walkId: null, fieldChanges: [], imagesChanged: true});

describe("walks upload steps", () => {
  it("treats a list with no walks as empty instead of failing", async () => {
    expect(listSettled(0, "interactive")).toBe(false);
    expect(listSettled(0, "complete")).toBe(true);
    expect(listSettled(3, "interactive")).toBe(true);
    const listedBefore = new WalksListedBeforeUpload();
    await listedBefore.noted(NEW_WALKS_ONLY).performAs(fakeActor(() => []) as any);
    expect(listedBefore.walkIds()).toEqual([]);
  });

  it("stops before anything is uploaded when no walks are listed but some are being replaced, cancelled or deleted", async () => {
    const note = (job: object) => new WalksListedBeforeUpload().noted({...NEW_WALKS_ONLY, ...job}).performAs(fakeActor(() => []) as any);
    await expect(note({walkUploads: [{...HILL, walkId: hillDraft.walkId}]})).rejects.toThrow("Walks Manager listed no walks");
    await expect(note({walkCancellations: [{walkId: hillDraft.walkId, reason: "Snow"}]})).rejects.toThrow("Walks Manager listed no walks");
    await expect(note({walkDeletions: [hillDraft.walkId]})).rejects.toThrow("Walks Manager listed no walks");
  });

  it("reports a cancellation whose walk is not listed, and says nothing about the one that is", async () => {
    const failures = new WalkUploadFailures();
    const existingWalks = [{...HILL, walkId: hillDraft.walkId}, {...RIVER, walkId: riverDraft.walkId}];
    await new ReportUnlistedWalks("cancelled", [hillDraft.walkId, riverDraft.walkId], existingWalks, failures).performAs(fakeActor(() => [hillDraft]) as any);
    expect(failures.all()).toEqual([{...RIVER, problem: "This walk is not listed in Walks Manager, so it was not cancelled"}]);
  });

  it("leaves the remaining images once the time limit has passed, and still publishes the other walks", async () => {
    const failures = new WalkUploadFailures();
    const listedBefore = new WalksListedBeforeUpload();
    const actor = fakeActor(() => [hillDraft, riverDraft]);
    const startedAt = dateTimeNowAsValue() - WALK_IMAGES_TIME_LIMIT.inMilliseconds() - 1000;
    await new UploadImagesForWalks([imagesFor(HILL)], [HILL, RIVER], listedBefore, failures, startedAt).performAs(actor as any);
    expect(actor.attempted).toEqual([]);
    await new PublishUploadedWalks([HILL, RIVER], listedBefore, failures).performAs(actor as any);
    expect(actor.published()).toBe(1);
    expect(failures.all().map(failure => failure.localWalkId)).toEqual(["walk-1"]);
  });

  it("publishes new walks when nothing was listed before the upload", async () => {
    const failures = new WalkUploadFailures();
    const actor = fakeActor(() => [hillDraft]);
    await new PublishUploadedWalks([HILL], new WalksListedBeforeUpload(), failures).performAs(actor as any);
    expect(actor.published()).toBe(1);
    expect(failures.all()).toEqual([]);
  });

  it("publishes the other walks when images cannot be added to one of them", async () => {
    const failures = new WalkUploadFailures();
    const listedBefore = new WalksListedBeforeUpload();
    const actor = fakeActor(() => [riverDraft]);
    await new UploadImagesForWalks([imagesFor(HILL)], [HILL, RIVER], listedBefore, failures, dateTimeNowAsValue()).performAs(actor as any);
    await new PublishUploadedWalks([HILL, RIVER], listedBefore, failures).performAs(actor as any);
    expect(actor.published()).toBe(1);
    expect(failures.all().map(failure => failure.localWalkId)).toEqual(["walk-1"]);
  });

  it("names only the walks still in draft when publishing is not confirmed", async () => {
    const failures = new WalkUploadFailures();
    const publishing = {attempted: false};
    const actor = fakeActor(() => publishing.attempted ? [{...hillDraft, status: "Published"}, riverDraft] : [hillDraft, riverDraft], description => {
      const publishStep = description.includes("Publish selected walks");
      publishing.attempted = publishing.attempted || publishStep;
      return publishStep;
    });
    await new PublishUploadedWalks([HILL, RIVER], new WalksListedBeforeUpload(), failures).performAs(actor as any);
    expect(failures.all().map(failure => failure.localWalkId)).toEqual(["walk-2"]);
  });

  it("hands the named walks back to the server, and nothing when the upload never finished", () => {
    const jobPath = fs.mkdtempSync(path.join(os.tmpdir(), "walk-upload-failures-"));
    expect(walkUploadFailuresFromJobPath(jobPath)).toBeNull();
    saveWalkUploadFailures(jobPath, [{...HILL, problem: "No image"}]);
    expect(walkUploadFailuresFromJobPath(jobPath)).toEqual([{...HILL, problem: "No image"}]);
    fs.rmSync(jobPath, {recursive: true});
  });
});
