import { DEFAULT_RAMBLERS_PUBLISH_CONFIG, RamblersPublishMode, RamblersPublishQueueEntry, RamblersPublishQueueStatus } from "../../models/ramblers-publish-queue.model";
import { WalksConfig } from "../../models/walks-config.model";
import { ramblersPublishConfigFrom } from "./ramblers-publish-config";
import { publishNeedsAttention, publishStatusTitle } from "./ramblers-publish-status";

describe("ramblersPublishConfigFrom", () => {

  it("publishes manually until a group chooses otherwise", () => {
    expect(ramblersPublishConfigFrom(null)).toEqual(DEFAULT_RAMBLERS_PUBLISH_CONFIG);
    expect(ramblersPublishConfigFrom({} as WalksConfig).mode).toBe(RamblersPublishMode.MANUAL);
  });

  it("keeps the wait and the number of tries within limits", () => {
    const configured = ramblersPublishConfigFrom({ramblersPublish: {mode: RamblersPublishMode.AUTOMATIC, waitMinutes: -4, retries: 99, emailOnFailure: false}});
    expect(configured).toEqual({mode: RamblersPublishMode.AUTOMATIC, waitMinutes: 0, retries: 10, emailOnFailure: false});
  });

  it("falls back to the defaults when a number has been cleared", () => {
    const configured = ramblersPublishConfigFrom({ramblersPublish: {mode: RamblersPublishMode.AUTOMATIC, waitMinutes: null, retries: null, emailOnFailure: true}});
    expect(configured).toEqual({...DEFAULT_RAMBLERS_PUBLISH_CONFIG, mode: RamblersPublishMode.AUTOMATIC});
  });
});

describe("publish status", () => {

  const entryWith = (status: RamblersPublishQueueStatus) => ({status, dueAt: 0, completedAt: 0, uploadStartedAt: 0} as RamblersPublishQueueEntry);

  it("says when the queue is paused", () => {
    expect(publishStatusTitle(entryWith(RamblersPublishQueueStatus.WAITING), true)).toContain("paused");
    expect(publishStatusTitle(entryWith(RamblersPublishQueueStatus.WAITING), false)).toContain("due");
  });

  it("asks for attention only when something is wrong", () => {
    expect([RamblersPublishQueueStatus.NEEDS_FIXING, RamblersPublishQueueStatus.FAILED].every(status => publishNeedsAttention(entryWith(status)))).toBe(true);
    expect([RamblersPublishQueueStatus.WAITING, RamblersPublishQueueStatus.UPLOADING, RamblersPublishQueueStatus.PUBLISHED].some(status => publishNeedsAttention(entryWith(status)))).toBe(false);
    expect(publishNeedsAttention(null)).toBe(false);
  });
});
