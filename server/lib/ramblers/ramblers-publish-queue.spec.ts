import expect from "expect";
import sinon from "sinon";
import { keys } from "es-toolkit/compat";
import { afterEach, beforeEach, describe, it } from "mocha";
import { BuiltInRole } from "../../../projects/ngx-ramblers/src/app/models/committee.model";
import { ConfigKey } from "../../../projects/ngx-ramblers/src/app/models/config.model";
import { InputSource } from "../../../projects/ngx-ramblers/src/app/models/group-event.model";
import { publishedToRamblersEvent } from "../../../projects/ngx-ramblers/src/app/functions/walks/walk-event-snapshot";
import { RamblersPublishMode, RamblersPublishQueueStatus } from "../../../projects/ngx-ramblers/src/app/models/ramblers-publish-queue.model";
import { RamblersEventType, WalkEditField, WalkStatus } from "../../../projects/ngx-ramblers/src/app/models/ramblers-walks-manager.model";
import { EventPopulation } from "../../../projects/ngx-ramblers/src/app/models/system.model";
import { EventType, LinkSource } from "../../../projects/ngx-ramblers/src/app/models/walk.model";
import * as adminAlerts from "../alerts/admin-alerts";
import * as siteBaseUrl from "../config/site-base-url";
import * as systemConfig from "../config/system-config";
import * as scheduledTaskRegistry from "../cron/scheduled-task-registry";
import { ScheduledTaskId } from "../../../projects/ngx-ramblers/src/app/models/scheduled-task.model";
import * as config from "../mongo/controllers/config";
import { extendedGroupEvent } from "../mongo/models/extended-group-event";
import { ramblersPublishQueue } from "../mongo/models/ramblers-publish-queue";
import { dateTimeNow, dateTimeNowAsValue } from "../shared/dates";
import { downloadStatusManager } from "./download-status-manager";
import * as listEvents from "./list-events";
import { processRamblersPublishQueue, retryQueuedWalk } from "./ramblers-publish-queue-processor";
import { queueSavedWalks, startPublishQueueTask, STILL_ON_RAMBLERS } from "./ramblers-publish-queue-saves";
import { completeQueuedUpload } from "./ramblers-publish-queue-store";
import * as uploadDispatcher from "./ramblers-upload-dispatcher";

const sandbox = sinon.createSandbox();
const FILE_NAME = "walks-export.csv";
const RAMBLERS_URL = "https://www.example.org.uk/go-walking/group-walks/hill-walk";

function walk(overrides: {id?: string; groupEvent?: object; fields?: object; events?: object[]} = {}): any {
  const start = dateTimeNow().plus({days: 20}).set({hour: 10, minute: 0, second: 0, millisecond: 0});
  return {
    id: overrides.id || "walk-1",
    _id: overrides.id || "walk-1",
    groupEvent: {
      item_type: RamblersEventType.GROUP_WALK,
      title: "Hill walk",
      status: WalkStatus.CONFIRMED,
      start_date_time: start.toISO(),
      end_date_time: start.plus({hours: 4}).toISO(),
      ...overrides.groupEvent
    },
    fields: {
      inputSource: InputSource.MANUALLY_CREATED,
      links: [],
      publishing: {ramblers: {publish: true, contactName: "Alex Reed"}},
      ...overrides.fields
    },
    events: overrides.events || [{eventType: EventType.APPROVED, date: dateTimeNowAsValue(), memberId: "member-1", data: {}}]
  };
}

function entry(overrides: object = {}): any {
  return {
    _id: "64b000000000000000000001", walkId: "walk-1", title: "Hill walk", walkDate: walk().groupEvent.start_date_time,
    status: RamblersPublishQueueStatus.WAITING, dueAt: 0, savedAt: 100, savedByMemberId: "member-1", savedByName: "Alex Reed",
    attempts: 0, problems: [], fileName: null, uploadStartedAt: null, completedAt: null, linkPending: false, ...overrides
  };
}

function stubConfig(publish: object = {}, state: object = null, walkPopulation = EventPopulation.LOCAL) {
  sandbox.stub(systemConfig, "systemConfig").resolves({group: {walkPopulation, groupCode: "XX01"}, national: {mainSite: {href: "https://www.example.org.uk"}, walksManager: {href: "https://walks.example.org.uk"}}} as any);
  sandbox.stub(siteBaseUrl, "siteBaseUrl").resolves("https://group.example.org.uk");
  const values: Record<string, object> = {
    [ConfigKey.WALKS]: {milesPerHour: 2, requireRiskAssessment: false, requireFinishTime: false, ramblersPublish: {mode: RamblersPublishMode.AUTOMATIC, waitMinutes: 5, retries: 1, emailOnFailure: true, ...publish}},
    [ConfigKey.COMMITTEE]: {roles: [{builtInRoleMappings: [BuiltInRole.WALKS_CO_ORDINATOR], email: "walks@group.example.org.uk", fullName: "Alex Reed", vacant: false}]},
    [ConfigKey.RAMBLERS_PUBLISH_QUEUE]: state
  };
  sandbox.stub(config, "queryKey").callsFake(async (key: any) => ({key, value: values[key]} as any));
}

function stubQueue(entries: any[], matchedCount = 0) {
  sandbox.stub(ramblersPublishQueue, "find").callsFake((criteria: any) => {
    const matching = entries.filter(item => (!criteria.fileName || item.fileName === criteria.fileName)
      && (!criteria.status || item.status === criteria.status));
    return {sort: () => ({lean: () => ({exec: async () => matching})})} as any;
  });
  return {
    updateOne: sandbox.stub(ramblersPublishQueue, "updateOne").returns({exec: async () => ({matchedCount})} as any),
    deleteOne: sandbox.stub(ramblersPublishQueue, "deleteOne").returns({exec: async () => ({deletedCount: 1})} as any),
    deleteMany: sandbox.stub(ramblersPublishQueue, "deleteMany").returns({exec: async () => ({deletedCount: 0})} as any)
  };
}

function changesFrom(updateOne: sinon.SinonStub): any[] {
  return updateOne.getCalls().map(call => (call.args[1] as any).$set);
}

function savedBy(member: object = {}): any {
  return {user: {memberId: "member-1", firstName: "Alex", lastName: "Reed", ...member}};
}

describe("ramblers publish queue", () => {
  afterEach(() => sandbox.restore());

  describe("saving walks", () => {
    it("does nothing when walks are published manually", async () => {
      stubConfig({mode: RamblersPublishMode.MANUAL});
      const queue = stubQueue([]);
      await queueSavedWalks([walk()], savedBy());
      expect(queue.updateOne.called).toBe(false);
      expect(queue.deleteMany.called).toBe(false);
    });

    it("does nothing when walks come from Walks Manager", async () => {
      stubConfig({}, null, EventPopulation.WALKS_MANAGER);
      const queue = stubQueue([]);
      await queueSavedWalks([walk()], savedBy());
      expect(queue.updateOne.called).toBe(false);
    });

    it("tells the person saving what needs fixing on an approved walk that is not on Ramblers", async () => {
      stubConfig();
      const queue = stubQueue([]);
      await queueSavedWalks([walk({fields: {publishing: {ramblers: {publish: true, contactName: ""}}}})], savedBy());
      const changes = changesFrom(queue.updateOne)[1];
      expect(changes).toMatchObject({status: RamblersPublishQueueStatus.NEEDS_FIXING, savedByName: "Alex Reed", attempts: 0});
      expect(changes.problems.some((problem: string) => problem.includes("Contact Name"))).toBe(true);
    });

    it("waits for the configured time after a published walk is cancelled", async () => {
      stubConfig({waitMinutes: 10});
      const queue = stubQueue([]);
      const before = dateTimeNowAsValue();
      await queueSavedWalks([walk({groupEvent: {id: "900", status: WalkStatus.CANCELLED, cancellation_reason: "Flooding"}})], savedBy());
      const changes = changesFrom(queue.updateOne)[1];
      expect(changes.status).toBe(RamblersPublishQueueStatus.WAITING);
      expect(changes.dueAt).toBeGreaterThanOrEqual(before + 10 * 60 * 1000);
    });

    it("leaves a walk that is uploading in place and only notes the later save", async () => {
      stubConfig();
      const queue = stubQueue([], 1);
      await queueSavedWalks([walk()], savedBy());
      expect(queue.updateOne.callCount).toBe(1);
      expect(changesFrom(queue.updateOne)[0].status).toBeUndefined();
    });

    it("takes a walk out of the queue when Publish to Ramblers is unticked or it is no longer approved", async () => {
      stubConfig();
      const queue = stubQueue([]);
      const unticked = walk({fields: {publishing: {ramblers: {publish: false}}}});
      const unapproved = walk({id: "walk-2", events: [{eventType: EventType.AWAITING_APPROVAL, date: dateTimeNowAsValue(), memberId: "member-1", data: {}}]});
      await queueSavedWalks([unticked, unapproved], savedBy());
      expect((queue.deleteMany.firstCall.args[0] as any).walkId.$in).toEqual(["walk-1", "walk-2"]);
      expect(queue.updateOne.called).toBe(false);
    });
  });

  describe("saving walks that Ramblers still shows", () => {
    it("warns when a published walk is unticked, no longer approved or deleted", async () => {
      stubConfig();
      const queue = stubQueue([]);
      const unticked = walk({groupEvent: {id: "900"}, fields: {publishing: {ramblers: {publish: false}}}});
      const deleted = walk({id: "walk-2", groupEvent: {id: "901"}, events: [{eventType: EventType.DELETED, date: dateTimeNowAsValue(), memberId: "member-1", data: {}}]});
      await queueSavedWalks([unticked, deleted], savedBy());
      const warnings = changesFrom(queue.updateOne).filter(changes => changes.status);
      expect(warnings).toHaveLength(2);
      warnings.forEach(changes => expect(changes).toMatchObject({status: RamblersPublishQueueStatus.NEEDS_FIXING, problems: [STILL_ON_RAMBLERS]}));
    });

    it("warns when a walk is unticked after its first upload, before Ramblers has listed it", async () => {
      stubConfig();
      const queue = stubQueue([]);
      const ramblersUpload = {fileName: FILE_NAME, succeeded: true, at: dateTimeNowAsValue()};
      await queueSavedWalks([walk({fields: {publishing: {ramblers: {publish: false}}, ramblersUpload}})], savedBy());
      expect((queue.deleteMany.firstCall.args[0] as any).walkId.$in).toEqual([]);
      expect(changesFrom(queue.updateOne)[1]).toMatchObject({status: RamblersPublishQueueStatus.NEEDS_FIXING, problems: [STILL_ON_RAMBLERS]});
    });

    it("does not warn about a walk that has been deleted from Ramblers", async () => {
      stubConfig();
      const queue = stubQueue([]);
      const ramblersUpload = {fileName: FILE_NAME, succeeded: true, at: dateTimeNowAsValue(), removed: true};
      await queueSavedWalks([walk({fields: {publishing: {ramblers: {publish: false}}, ramblersUpload}})], savedBy());
      expect(queue.updateOne.called).toBe(false);
    });

    it("clears the warning when the walk is put back as it was published", async () => {
      stubConfig();
      const queue = stubQueue([]);
      const restored = walk({groupEvent: {id: "900"}});
      restored.events = [...restored.events, publishedToRamblersEvent(restored, 1, "member-1")];
      await queueSavedWalks([restored], savedBy());
      expect(queue.updateOne.called).toBe(false);
      expect(queue.deleteMany.lastCall.args[0]).toEqual({walkId: {$in: ["walk-1"]}, status: RamblersPublishQueueStatus.NEEDS_FIXING});
    });
  });

  describe("starting the scheduled task", () => {
    const stubTask = (turnedOff: boolean) => {
      sandbox.stub(scheduledTaskRegistry, "scheduledTasks").returns([{id: ScheduledTaskId.RAMBLERS_PUBLISH_QUEUE, enabled: false}] as any);
      sandbox.stub(scheduledTaskRegistry, "scheduledTaskTurnedOff").resolves(turnedOff);
      return sandbox.stub(scheduledTaskRegistry, "setScheduledTaskEnabled").resolves(null);
    };

    it("starts a task nobody has turned off", async () => {
      const enable = stubTask(false);
      await startPublishQueueTask();
      expect(enable.callCount).toBe(1);
    });

    it("leaves a task alone when an administrator turned it off", async () => {
      const enable = stubTask(true);
      await startPublishQueueTask();
      expect(enable.called).toBe(false);
    });
  });

  describe("choosing Retry", () => {
    const ID = "64b000000000000000000001";

    it("allows a walk that stopped to be uploaded again", async () => {
      const queue = stubQueue([], 1);
      expect(await retryQueuedWalk(ID)).toBe(true);
      expect(changesFrom(queue.updateOne)).toEqual([expect.objectContaining({uploadAgain: true})]);
    });

    it("still waits for the listing when the walk had not stopped", async () => {
      const queue = stubQueue([]);
      queue.updateOne.onSecondCall().returns({exec: async () => ({matchedCount: 1})} as any);
      expect(await retryQueuedWalk(ID)).toBe(true);
      expect(changesFrom(queue.updateOne)[1].uploadAgain).toBeUndefined();
    });
  });

  describe("finishing an upload", () => {
    let alert: sinon.SinonStub;

    beforeEach(() => {
      stubConfig();
      alert = sandbox.stub(adminAlerts, "notifyAdminIncident").resolves(true);
    });

    const uploading = (overrides: object = {}) => entry({status: RamblersPublishQueueStatus.UPLOADING, fileName: FILE_NAME, uploadStartedAt: 200, attempts: 1, ...overrides});

    it("marks the walk as published", async () => {
      const queue = stubQueue([uploading()]);
      await completeQueuedUpload(FILE_NAME, []);
      expect(changesFrom(queue.updateOne)).toEqual([expect.objectContaining({status: RamblersPublishQueueStatus.PUBLISHED, linkPending: true})]);
    });

    it("queues the walk again when it was saved during the upload", async () => {
      const queue = stubQueue([uploading({savedAt: 300})]);
      await completeQueuedUpload(FILE_NAME, []);
      expect(changesFrom(queue.updateOne)).toEqual([{status: RamblersPublishQueueStatus.WAITING, attempts: 0}]);
    });

    it("tries again after a first failure without emailing anyone", async () => {
      const queue = stubQueue([uploading()]);
      await completeQueuedUpload(FILE_NAME, ["walk-1", "walk-2"]);
      expect(changesFrom(queue.updateOne)[0].status).toBe(RamblersPublishQueueStatus.WAITING);
      expect(alert.called).toBe(false);
    });

    it("tries only the named walk again after a partial failure", async () => {
      const queue = stubQueue([uploading(), uploading({_id: "64b000000000000000000002", walkId: "walk-2"})]);
      await completeQueuedUpload(FILE_NAME, ["walk-2"]);
      expect(changesFrom(queue.updateOne).map(changes => changes.status)).toEqual([RamblersPublishQueueStatus.PUBLISHED, RamblersPublishQueueStatus.WAITING]);
    });

    it("stops after the configured number of tries and emails the Walks Co-ordinator once", async () => {
      const queue = stubQueue([uploading({attempts: 2}), uploading({_id: "64b000000000000000000002", walkId: "walk-2", attempts: 2})], 1);
      await completeQueuedUpload(FILE_NAME, ["walk-1", "walk-2"]);
      expect(changesFrom(queue.updateOne).map(changes => changes.status)).toEqual([RamblersPublishQueueStatus.FAILED, RamblersPublishQueueStatus.FAILED]);
      expect(alert.callCount).toBe(1);
      expect(alert.firstCall.args[0].recipients).toEqual([{email: "walks@group.example.org.uk", name: "Alex Reed"}]);
    });
  });

  describe("processing", () => {
    let dispatch: sinon.SinonStub;

    function stubProcessing(localWalks: any[], ramblersWalks: any[]) {
      dispatch = sandbox.stub(uploadDispatcher, "dispatchRamblersWalksUpload").resolves();
      sandbox.stub(downloadStatusManager, "canStartNewDownload").returns({allowed: true} as any);
      sandbox.stub(extendedGroupEvent, "find").returns({lean: () => ({exec: async () => localWalks})} as any);
      sandbox.stub(extendedGroupEvent, "updateOne").returns({exec: async () => ({modifiedCount: 1})} as any);
      return sandbox.stub(listEvents, "fetchRamblersWalkSummaries").resolves(ramblersWalks);
    }

    it("does not contact Ramblers while paused", async () => {
      stubConfig({}, {paused: true, pausedBy: "Alex Reed", pausedAt: 1});
      stubQueue([entry()], 1);
      const fetch = stubProcessing([walk()], []);
      await processRamblersPublishQueue();
      expect(fetch.called).toBe(false);
      expect(dispatch.called).toBe(false);
    });

    const readyToPublish = () => walk({
      groupEvent: {distance_miles: 6, difficulty: {code: "moderate", description: "Moderate"}, description: "Over the hill", shape: "circular", start_location: {postcode: "AB1 2CD", grid_reference_10: "TQ 12345 67890", description: "Car park"}},
      fields: {links: [], publishing: {ramblers: {publish: true, contactName: "Alex Reed"}}, contactDetails: {displayName: "Alex R"}, riskAssessment: []}
    });

    it("uploads an approved walk that is not on Ramblers", async () => {
      stubConfig();
      const queue = stubQueue([entry()], 1);
      stubProcessing([readyToPublish()], []);
      await processRamblersPublishQueue();
      expect(changesFrom(queue.updateOne)[0].problems).toEqual([]);
      expect(dispatch.callCount).toBe(1);
      expect(dispatch.firstCall.args[1]).toMatchObject({localWalkIds: ["walk-1"], ramblersUser: "Alex Reed", memberId: "member-1"});
      expect(dispatch.firstCall.args[1].rows).toHaveLength(1);
      expect(dispatch.firstCall.args[1].walkIdDeletionList).toHaveLength(0);
    });

    it("cancels a walk that is active on Ramblers", async () => {
      stubConfig();
      const queue = stubQueue([entry()], 1);
      const cancelled = walk({
        groupEvent: {id: "900", status: WalkStatus.CANCELLED, cancellation_reason: "Flooding"},
        fields: {publishing: {ramblers: {publish: true, contactName: "Alex Reed"}}, links: [{source: LinkSource.RAMBLERS, href: RAMBLERS_URL}]}
      });
      stubProcessing([cancelled], [{id: "900", url: RAMBLERS_URL, title: "Hill walk", status: WalkStatus.CONFIRMED, media: []}]);
      await processRamblersPublishQueue();
      expect(dispatch.callCount).toBe(1);
      expect(dispatch.firstCall.args[1].walkCancellations).toHaveLength(1);
      expect(dispatch.firstCall.args[1].existingWalks).toEqual([expect.objectContaining({localWalkId: cancelled.id, walkId: dispatch.firstCall.args[1].walkCancellations[0].walkId})]);
      expect(dispatch.firstCall.args[1].rows).toHaveLength(0);
      expect(changesFrom(queue.updateOne)).toEqual([expect.objectContaining({status: RamblersPublishQueueStatus.UPLOADING, attempts: 1, fileName: dispatch.firstCall.args[1].fileName})]);
    });

    it("drops a walk that was cancelled before it reached Ramblers", async () => {
      stubConfig();
      const queue = stubQueue([entry()], 1);
      stubProcessing([walk({groupEvent: {status: WalkStatus.CANCELLED, cancellation_reason: "Flooding"}})], [{id: "901", url: `${RAMBLERS_URL}-other`, title: "Another walk", startDate: "", media: []}]);
      await processRamblersPublishQueue();
      expect(dispatch.called).toBe(false);
      expect(queue.deleteOne.callCount).toBe(1);
    });

    it("waits rather than uploading twice while Ramblers has not yet listed a recent upload", async () => {
      stubConfig();
      const queue = stubQueue([entry()], 1);
      const recent = walk({groupEvent: {status: WalkStatus.CANCELLED, cancellation_reason: "Flooding"}, fields: {publishing: {ramblers: {publish: true, contactName: "Alex Reed"}}, links: [], ramblersUpload: {fileName: FILE_NAME, succeeded: true, at: dateTimeNowAsValue()}}});
      stubProcessing([recent], []);
      await processRamblersPublishQueue();
      expect(dispatch.called).toBe(false);
      expect(keys(changesFrom(queue.updateOne)[0])).toEqual(["dueAt"]);
    });

    it("uploads nothing when Ramblers returns no walks although some are published", async () => {
      stubConfig();
      const queue = stubQueue([entry()], 1);
      stubProcessing([walk({groupEvent: {id: "900"}})], []);
      await processRamblersPublishQueue();
      expect(dispatch.called).toBe(false);
      expect(keys(changesFrom(queue.updateOne)[0]).sort()).toEqual(["dueAt", "problems", "ramblersEmptyCheckedAt", "ramblersEmptySince"]);
    });

    describe("while Ramblers lists nothing although some walks are published", () => {
      const minutesAgo = (minutes: number) => dateTimeNowAsValue() - minutes * 60000;

      async function processed(overrides: object) {
        stubConfig();
        const queue = stubQueue([entry(overrides)], 1);
        stubProcessing([readyToPublish(), {...walk({groupEvent: {id: "900", title: "Deleted walk"}}), _id: "walk-9", id: "walk-9"}], []);
        await processRamblersPublishQueue();
        return changesFrom(queue.updateOne);
      }

      it("carries on by itself once Ramblers has listed nothing for an hour", async () => {
        await processed({ramblersEmptySince: minutesAgo(61), ramblersEmptyCheckedAt: minutesAgo(5)});
        expect(dispatch.callCount).toBe(1);
      });

      it("starts the hour again when Ramblers has not been checked recently", async () => {
        const changes = await processed({ramblersEmptySince: minutesAgo(600), ramblersEmptyCheckedAt: minutesAgo(500)});
        expect(dispatch.called).toBe(false);
        expect(changes[0].ramblersEmptySince).toBeGreaterThan(minutesAgo(1));
      });

      it("never counts a failed read from Ramblers as an empty list", async () => {
        stubConfig();
        const queue = stubQueue([entry({ramblersEmptySince: minutesAgo(61), ramblersEmptyCheckedAt: minutesAgo(5)})], 1);
        stubProcessing([readyToPublish()], []).rejects(new Error("Ramblers did not return its list of walks (status 500)"));
        await processRamblersPublishQueue();
        expect(dispatch.called).toBe(false);
        expect(changesFrom(queue.updateOne)[0]).toMatchObject({status: RamblersPublishQueueStatus.WAITING, attempts: 1});
      });
    });

    it("never takes over a different walk on Ramblers that is on the same date", async () => {
      stubConfig();
      stubQueue([entry()], 1);
      const local = walk({groupEvent: {status: WalkStatus.CANCELLED, cancellation_reason: "Flooding"}});
      const startDate = dateTimeNow().plus({days: 20}).toFormat("cccc, d MMMM yyyy");
      stubProcessing([local], [{id: "901", url: `${RAMBLERS_URL}-other`, title: "Another walk", startDate, media: []}]);
      await processRamblersPublishQueue();
      expect(local.groupEvent.id).toBeUndefined();
      expect(dispatch.called).toBe(false);
    });

    const startDate = () => dateTimeNow().plus({days: 20}).toFormat("cccc, d MMMM yyyy");
    const published = (title = "Hill walk", overrides: object = {}) => ({id: "900", url: RAMBLERS_URL, title, startDate: startDate(), status: WalkStatus.CONFIRMED, media: [], ...overrides});
    const uploaded = (minutesAgo: number, succeeded = true) => ({fileName: FILE_NAME, succeeded, at: dateTimeNowAsValue() - minutesAgo * 60 * 1000});
    const secondEntry = (overrides: object = {}) => entry({_id: "64b000000000000000000002", walkId: "walk-2", title: "River walk", ...overrides});
    const matchingRamblersWalk = (local: any, overrides: object = {}) => published("Hill walk", {
      description: local.groupEvent.description, start_location: local.groupEvent.start_location, groupEvent: {...local.groupEvent, id: "900"}, ...overrides
    });

    it("sends a cancellation alongside a new walk without listing the cancelled walk for replacement or deletion", async () => {
      stubConfig();
      stubQueue([entry(), secondEntry()], 1);
      const cancelled = walk({
        id: "walk-2",
        groupEvent: {id: "901", title: "River walk", status: WalkStatus.CANCELLED, cancellation_reason: "Flooding"},
        fields: {publishing: {ramblers: {publish: true, contactName: "Alex Reed"}}, links: [{source: LinkSource.RAMBLERS, href: `${RAMBLERS_URL}-river`}]}
      });
      stubProcessing([readyToPublish(), cancelled], [published("River walk", {id: "901", url: `${RAMBLERS_URL}-river`})]);
      await processRamblersPublishQueue();
      const request = dispatch.firstCall.args[1];
      expect(request.rows).toHaveLength(1);
      expect(request.walkCancellations).toHaveLength(1);
      expect(request.walkIdUploadList).toEqual([]);
      expect(request.walkIdDeletionList).toEqual([]);
    });

    it("recognises a walk that was renamed before Ramblers listed it, instead of uploading it twice", async () => {
      stubConfig();
      stubQueue([entry({uploadedTitle: "Hill walk", uploadedWalkDate: readyToPublish().groupEvent.start_date_time})], 1);
      const renamed = readyToPublish();
      renamed.groupEvent.title = "Hill and valley walk";
      renamed.fields.ramblersUpload = uploaded(10);
      stubProcessing([renamed], [matchingRamblersWalk(readyToPublish())]);
      await processRamblersPublishQueue();
      expect(renamed.groupEvent.id).toBe("900");
      expect(dispatch.callCount).toBe(1);
      const request = dispatch.firstCall.args[1];
      expect(request.rows).toHaveLength(0);
      expect(request.walkImageUploads).toHaveLength(1);
      expect(request.walkImageUploads[0].walkId).toContain("hill-walk");
      expect(request.walkImageUploads[0].fieldChanges.map((change: any) => change.field)).toEqual([WalkEditField.TITLE]);
    });

    it("asks for attention instead of uploading again when an uploaded walk is never listed", async () => {
      stubConfig();
      const alert = sandbox.stub(adminAlerts, "notifyAdminIncident").resolves(true);
      const queue = stubQueue([entry()], 1);
      const missing = readyToPublish();
      missing.fields.ramblersUpload = uploaded(90);
      stubProcessing([missing], []);
      await processRamblersPublishQueue();
      expect(dispatch.called).toBe(false);
      expect(changesFrom(queue.updateOne)[0].status).toBe(RamblersPublishQueueStatus.FAILED);
      expect(alert.callCount).toBe(1);
    });

    it("uploads an unlisted walk again after somebody chooses Retry", async () => {
      stubConfig();
      stubQueue([entry({uploadAgain: true})], 1);
      const missing = readyToPublish();
      missing.fields.ramblersUpload = uploaded(90);
      stubProcessing([missing], []);
      await processRamblersPublishQueue();
      expect(dispatch.callCount).toBe(1);
    });

    it("does not leave a walk as Published when Ramblers has not listed it within an hour", async () => {
      stubConfig({emailOnFailure: false});
      const queue = stubQueue([entry({status: RamblersPublishQueueStatus.PUBLISHED, linkPending: true, completedAt: dateTimeNowAsValue() - 61 * 60 * 1000})], 1);
      const missing = readyToPublish();
      missing.fields.ramblersUpload = uploaded(61);
      stubProcessing([missing], []);
      await processRamblersPublishQueue();
      expect(changesFrom(queue.updateOne)).toEqual([expect.objectContaining({status: RamblersPublishQueueStatus.FAILED, linkPending: false})]);
    });

    it("records a walk that already matches Ramblers instead of replacing it after a failed batch", async () => {
      stubConfig();
      const queue = stubQueue([entry({attempts: 1})], 1);
      const local = readyToPublish();
      local.groupEvent.id = "900";
      local.fields.links = [{source: LinkSource.RAMBLERS, href: RAMBLERS_URL}];
      local.fields.ramblersUpload = uploaded(10, false);
      stubProcessing([local], [matchingRamblersWalk(local, {groupEvent: {...local.groupEvent, walk_leader: {name: "Alex Reed"}}})]);
      await processRamblersPublishQueue();
      expect(dispatch.called).toBe(false);
      expect(changesFrom(queue.updateOne)[0].status).toBe(RamblersPublishQueueStatus.PUBLISHED);
    });

    it("waits for the listing after a failed upload, in case Walks Manager had published the walk", async () => {
      stubConfig();
      const queue = stubQueue([entry({attempts: 1})], 1);
      const local = readyToPublish();
      local.fields.ramblersUpload = uploaded(10, false);
      stubProcessing([local], []);
      await processRamblersPublishQueue();
      expect(dispatch.called).toBe(false);
      expect(keys(changesFrom(queue.updateOne)[0])).toEqual(["dueAt"]);
    });

    it("uploads again once an hour has passed since a failed upload", async () => {
      stubConfig();
      stubQueue([entry({attempts: 1})], 1);
      const local = readyToPublish();
      local.fields.ramblersUpload = uploaded(61, false);
      stubProcessing([local], []);
      await processRamblersPublishQueue();
      expect(dispatch.callCount).toBe(1);
    });

    it("publishes a walk again after it was deleted through Walk Export and ticked again", async () => {
      stubConfig();
      stubQueue([entry()], 1);
      const local = readyToPublish();
      local.fields.ramblersUpload = {...uploaded(10), removed: true};
      local.events = [...local.events, {eventType: EventType.PUBLISHED_TO_RAMBLERS, date: 1, memberId: "member-1", data: {groupEvent: {title: "Hill walk"}}}];
      stubProcessing([local], []);
      await processRamblersPublishQueue();
      expect(dispatch.callCount).toBe(1);
    });

    describe("when a walk changes again before Ramblers lists the last upload", () => {
      const publishedWalk = (changes: object, minutesAgo = 10) => {
        const local = readyToPublish();
        local.groupEvent = {...local.groupEvent, id: "900", ...changes};
        local.fields.links = [{source: LinkSource.RAMBLERS, href: RAMBLERS_URL}];
        local.fields.ramblersUpload = uploaded(minutesAgo);
        local.events = [...local.events, publishedToRamblersEvent(local, 1, "member-1")];
        return local;
      };
      const withChanges = (local: any, changes: object) => ({...local, groupEvent: {...local.groupEvent, ...changes}});
      const listed = (overrides: object = {}) => matchingRamblersWalk(readyToPublish(), overrides);
      const cancellation = {status: WalkStatus.CANCELLED, cancellation_reason: "Flooding"};
      const reinstated = {status: WalkStatus.CONFIRMED, cancellation_reason: null as string};

      async function changesAfterProcessing(local: any, ramblersWalk: any, queued: object = {}): Promise<any[]> {
        stubConfig();
        const queue = stubQueue([entry(queued)], 1);
        stubProcessing([local], [ramblersWalk]);
        await processRamblersPublishQueue();
        return changesFrom(queue.updateOne);
      }

      it("waits when a cancelled walk is reinstated", async () => {
        const changes = await changesAfterProcessing(withChanges(publishedWalk(cancellation), reinstated), listed());
        expect(dispatch.called).toBe(false);
        expect(changes.map(change => keys(change))).toEqual([["dueAt"]]);
      });

      it("waits when a reinstated walk is cancelled again", async () => {
        const changes = await changesAfterProcessing(withChanges(publishedWalk({}), cancellation), listed({status: WalkStatus.CANCELLED}));
        expect(dispatch.called).toBe(false);
        expect(changes.map(change => keys(change))).toEqual([["dueAt"]]);
      });

      it("waits when a title is changed back, even if something else has changed too", async () => {
        const changes = await changesAfterProcessing(withChanges(publishedWalk({title: "Valley walk"}), {title: "Hill walk", description: "Along the river"}), listed());
        expect(dispatch.called).toBe(false);
        expect(changes.map(change => keys(change))).toEqual([["dueAt"]]);
      });

      it("does not hold up a further change that undoes nothing", async () => {
        await changesAfterProcessing(withChanges(publishedWalk({title: "Valley walk"}), {title: "River walk"}), listed());
        expect(dispatch.callCount).toBe(1);
      });

      it("cancels straight away while an earlier edit is still to be listed", async () => {
        await changesAfterProcessing(withChanges(publishedWalk({title: "Valley walk"}), cancellation), listed());
        expect(dispatch.callCount).toBe(1);
        expect(dispatch.firstCall.args[1].walkCancellations).toHaveLength(1);
      });

      it("reinstates the walk once Ramblers lists it as cancelled", async () => {
        await changesAfterProcessing(withChanges(publishedWalk(cancellation), reinstated), listed({status: WalkStatus.CANCELLED}));
        expect(dispatch.callCount).toBe(1);
        expect(dispatch.firstCall.args[1].walkUncancellations).toHaveLength(1);
      });

      it("waits when the walk was changed back while the upload was running", async () => {
        const local = publishedWalk({});
        const during = {fileName: FILE_NAME, uploadStartedAt: local.fields.ramblersUpload.at - 2000, savedAt: local.fields.ramblersUpload.at - 1000};
        const changes = await changesAfterProcessing(local, listed({groupEvent: {...local.groupEvent, walk_leader: {name: "Alex Reed"}}}), during);
        expect(dispatch.called).toBe(false);
        expect(changes.map(change => keys(change))).toEqual([["dueAt"]]);
      });
    });

    it("waits while Ramblers still lists a walk that has just been deleted", async () => {
      stubConfig();
      const queue = stubQueue([entry()], 1);
      const local = readyToPublish();
      local.fields.ramblersUpload = {...uploaded(10), removed: true};
      stubProcessing([local], [matchingRamblersWalk(readyToPublish())]);
      await processRamblersPublishQueue();
      expect(dispatch.called).toBe(false);
      expect(keys(changesFrom(queue.updateOne)[0])).toEqual(["dueAt"]);
    });

    it("replaces a linear walk when a finish has been added that Ramblers does not have", async () => {
      stubConfig();
      stubQueue([entry()], 1);
      const linear = () => {
        const local = readyToPublish();
        local.groupEvent.shape = "linear";
        return local;
      };
      const local = linear();
      local.groupEvent.id = "900";
      local.groupEvent.end_location = {postcode: "AB3 4EF", grid_reference_10: "TQ 22345 67890", description: "Station"};
      local.fields.links = [{source: LinkSource.RAMBLERS, href: RAMBLERS_URL}];
      stubProcessing([local], [matchingRamblersWalk(linear())]);
      await processRamblersPublishQueue();
      expect(dispatch.callCount).toBe(1);
      expect(dispatch.firstCall.args[1].rows).toHaveLength(1);
      expect(dispatch.firstCall.args[1].walkIdUploadList).toHaveLength(1);
    });

    it("does not replace a linear walk again when Ramblers never returns the finish it was sent", async () => {
      stubConfig();
      stubQueue([entry()], 1);
      const finish = {postcode: "AB3 4EF", grid_reference_10: "TQ 22345 67890", description: "Station"};
      const linear = (end_location: object) => {
        const local = readyToPublish();
        local.groupEvent.shape = "linear";
        local.groupEvent.end_location = end_location;
        return local;
      };
      const local = linear(finish);
      local.groupEvent.id = "900";
      local.fields.links = [{source: LinkSource.RAMBLERS, href: RAMBLERS_URL}];
      local.events = [...local.events, {eventType: EventType.PUBLISHED_TO_RAMBLERS, date: 1, memberId: "member-1", data: {groupEvent: {end_location: finish}}}];
      stubProcessing([local], [matchingRamblersWalk(linear(null))]);
      await processRamblersPublishQueue();
      expect(dispatch.called).toBe(false);
    });

    it("does not copy back a removed image that was never recorded as published", async () => {
      stubConfig();
      stubQueue([entry()], 1);
      const media = [{alt: "Hill", styles: [{style: "medium", url: "https://images.example.org.uk/hill.jpeg"}]}];
      const local = readyToPublish();
      local.groupEvent.media = [];
      local.events = [{eventType: EventType.WALK_DETAILS_UPDATED, date: 1, memberId: "member-1", data: {groupEvent: {media}}}, ...local.events];
      stubProcessing([local], [published("Hill walk", {media})]);
      await processRamblersPublishQueue();
      expect(local.groupEvent.media).toEqual([]);
    });

    it("records images it copies from Ramblers, so that removing them later is respected", async () => {
      stubConfig();
      stubQueue([entry()], 1);
      const media = [{alt: "Hill", styles: [{style: "medium", url: "https://images.example.org.uk/hill.jpeg"}]}];
      const local = readyToPublish();
      stubProcessing([local], [published("Hill walk", {media})]);
      await processRamblersPublishQueue();
      const update = (extendedGroupEvent.updateOne as sinon.SinonStub).firstCall.args[1];
      expect(update.$push.events.$each).toEqual([expect.objectContaining({reason: "Images copied from Ramblers"})]);
    });

    it("retries walks from a failed batch one at a time", async () => {
      stubConfig();
      stubQueue([entry({attempts: 1}), secondEntry({attempts: 1})], 1);
      const river = readyToPublish();
      stubProcessing([readyToPublish(), {...river, id: "walk-2", _id: "walk-2", groupEvent: {...river.groupEvent, title: "River walk"}}], []);
      await processRamblersPublishQueue();
      expect(dispatch.callCount).toBe(1);
      expect(dispatch.firstCall.args[1].rows).toHaveLength(1);
    });

    it("counts a try only against the walk that cannot be prepared", async () => {
      stubConfig();
      const queue = stubQueue([entry(), secondEntry()], 1);
      const malformed = readyToPublish();
      stubProcessing([readyToPublish(), {...malformed, id: "walk-2", _id: "walk-2", groupEvent: {...malformed.groupEvent, title: "River walk", end_date_time: {broken: true}, start_location: "nowhere", difficulty: 7, media: 5}}], []);
      await processRamblersPublishQueue();
      expect(dispatch.callCount).toBe(1);
      expect(dispatch.firstCall.args[1].localWalkIds).toEqual(["walk-1"]);
      expect(changesFrom(queue.updateOne)).toHaveLength(2);
    });

    it("does not upload a walk that was saved again before it could be claimed", async () => {
      stubConfig();
      stubQueue([entry()], 0);
      stubProcessing([readyToPublish()], []);
      await processRamblersPublishQueue();
      expect(dispatch.called).toBe(false);
    });

    it("puts an upload that never finished back in the queue", async () => {
      stubConfig();
      const queue = stubQueue([entry({status: RamblersPublishQueueStatus.UPLOADING, attempts: 1, uploadStartedAt: 1})], 1);
      stubProcessing([], []);
      await processRamblersPublishQueue();
      expect(changesFrom(queue.updateOne)[0]).toMatchObject({status: RamblersPublishQueueStatus.WAITING, problems: ["The upload to Ramblers did not finish"]});
    });

    it("does not copy back images that were removed after being published", async () => {
      stubConfig();
      stubQueue([entry()], 1);
      const media = [{alt: "Hill", styles: [{style: "medium", url: "https://images.example.org.uk/hill.jpeg"}]}];
      const local = readyToPublish();
      local.groupEvent.id = "900";
      local.groupEvent.media = [];
      local.fields.links = [{source: LinkSource.RAMBLERS, href: RAMBLERS_URL}];
      local.events = [...local.events, {eventType: EventType.PUBLISHED_TO_RAMBLERS, date: 1, memberId: "member-1", data: {groupEvent: {media}}}];
      stubProcessing([local], [published("Hill walk", {media})]);
      await processRamblersPublishQueue();
      expect(local.groupEvent.media).toEqual([]);
    });
  });
});
