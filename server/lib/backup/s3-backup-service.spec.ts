import expect from "expect";
import sinon from "sinon";
import { afterEach, beforeEach, describe, it } from "mocha";
import { Readable } from "stream";
import {
  CompleteMultipartUploadCommand,
  CreateBucketCommand,
  CreateMultipartUploadCommand,
  GetObjectCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutBucketCorsCommand,
  PutBucketPolicyCommand,
  PutObjectCommand,
  PutPublicAccessBlockCommand,
  S3Client,
  UploadPartCommand
} from "@aws-sdk/client-s3";
import {
  buildBackupPrefix,
  buildManifestEntriesObjectKey,
  buildETagIndex,
  collectCopiedKeys,
  destinationObjectMatchesSource,
  migrateLiveBucket,
  siteAccessFromAccounts,
  siteConfigs,
  siteConfigFor,
  startS3Restore,
  previousSnapshotAppliesToBackup,
  isBackupAbortedError,
  BackupAbortedError,
  throttledAbortCheck
} from "./s3-backup-service";
import { dateTimeFromIso } from "../shared/dates";
import * as backupConfigService from "./backup-config";
import { backupSession } from "../mongo/models/backup-session";
import { s3BackupManifest } from "../mongo/models/s3-backup-manifest";
import { S3LiveCopyCheckpoint } from "../../../projects/ngx-ramblers/src/app/models/backup-session.model";
import {
  BackupConfig,
  BackupSessionStatus,
  S3BackupAction,
  S3BackupManifest
} from "../../../projects/ngx-ramblers/src/app/models/backup-session.model";

describe("s3-backup-service", () => {

  it("accepts only complete snapshots for full restore and rejects legacy aborted snapshots", async () => {
    const sandbox = sinon.createSandbox();
    const site = "group-example";
    const timestamp = "2026-11-15-20-00-00";
    const bucket = "example-archive";
    try {
      sandbox.stub(backupConfigService, "configuredBackup").resolves({
        environments: [{environment: site, aws: {bucket: "example-content"}}],
        aws: {bucket, accessKeyId: "example-key", secretAccessKey: "example-secret"}
      });
      const find = sandbox.stub(s3BackupManifest, "findOne");
      find.onFirstCall().returns({lean: async () => null} as any);
      find.onSecondCall().returns({lean: async () => ({mongoTimestamp: timestamp, backupBucket: bucket})} as any);
      sandbox.stub(backupSession, "exists").resolves({_id: "example-aborted-session"} as any);
      const send = sandbox.stub(S3Client.prototype, "send");
      const request = {site, timestamp, backupBucket: bucket};

      const [partial] = await startS3Restore(request);
      expect(find.firstCall.args[0]).toEqual({site, timestamp, backupBucket: bucket, status: BackupSessionStatus.COMPLETED});
      expect(partial.status).toEqual(BackupSessionStatus.FAILED);
      const [legacy] = await startS3Restore(request);
      expect(legacy.error).toContain("aborted backup");
      expect(send.called).toBe(false);
    } finally {
      sandbox.restore();
    }
  });

  describe("buildBackupPrefix", () => {

    it("builds prefix under s3-backups namespace", () => {
      expect(buildBackupPrefix("kent", "2026-04-11-00-00-00")).toEqual("s3-backups/kent/2026-04-11-00-00-00");
    });

    it("preserves site name with dashes", () => {
      expect(buildBackupPrefix("group-one-walkers", "2026-04-11-00-00-00"))
        .toEqual("s3-backups/group-one-walkers/2026-04-11-00-00-00");
    });

  });

  describe("buildManifestEntriesObjectKey", () => {

    it("stores manifest entries under the backup prefix", () => {
      expect(buildManifestEntriesObjectKey("s3-backups/kent/2026-04-11-00-00-00"))
        .toEqual("s3-backups/kent/2026-04-11-00-00-00/manifest-entries.json");
    });

  });

  describe("buildETagIndex", () => {

    it("maps keys to object infos", () => {
      const index = buildETagIndex([
        { key: "a.jpg", eTag: "eta", size: 10, lastModified: "2026-04-11T00:00:00Z" },
        { key: "b.jpg", eTag: "etb", size: 20, lastModified: "2026-04-11T00:00:00Z" }
      ]);
      expect(index.size).toEqual(2);
      expect(index.get("a.jpg")?.eTag).toEqual("eta");
      expect(index.get("b.jpg")?.size).toEqual(20);
    });

    it("handles empty input", () => {
      expect(buildETagIndex([]).size).toEqual(0);
    });

    it("last entry wins on duplicate keys", () => {
      const index = buildETagIndex([
        { key: "a.jpg", eTag: "eta-v1", size: 10, lastModified: "2026-04-10T00:00:00Z" },
        { key: "a.jpg", eTag: "eta-v2", size: 20, lastModified: "2026-04-11T00:00:00Z" }
      ]);
      expect(index.get("a.jpg")?.eTag).toEqual("eta-v2");
    });

  });

  describe("siteConfigs", () => {

    it("returns empty when environments missing", () => {
      const config: BackupConfig = {};
      expect(siteConfigs(config)).toEqual([]);
    });

    it("skips environments without an AWS bucket", () => {
      const config: BackupConfig = {
        environments: [
          { environment: "kent", aws: { accessKeyId: "k", secretAccessKey: "s" } }
        ]
      };
      expect(siteConfigs(config)).toEqual([]);
    });

    it("skips environments with no resolvable credentials", () => {
      const config: BackupConfig = {
        environments: [
          { environment: "kent", aws: { bucket: "kent-images" } }
        ]
      };
      expect(siteConfigs(config)).toEqual([]);
    });

    it("uses per-environment credentials when global credentials absent", () => {
      const config: BackupConfig = {
        environments: [
          {
            environment: "kent",
            aws: { bucket: "kent-images", region: "eu-west-1", accessKeyId: "env-key", secretAccessKey: "env-secret" }
          }
        ]
      };
      const result = siteConfigs(config);
      expect(result).toHaveLength(1);
      expect(result[0].site).toEqual("kent");
      expect(result[0].sourceBucket).toEqual("kent-images");
      expect(result[0].sourceRegion).toEqual("eu-west-1");
      expect(result[0].credentials).toEqual({ accessKeyId: "env-key", secretAccessKey: "env-secret" });
    });

    it("inherits global credentials when per-environment credentials absent", () => {
      const config: BackupConfig = {
        aws: { accessKeyId: "global-key", secretAccessKey: "global-secret", bucket: "shared-backups", region: "eu-west-2" },
        environments: [
          { environment: "kent", aws: { bucket: "kent-images" } }
        ]
      };
      const result = siteConfigs(config);
      expect(result).toHaveLength(1);
      expect(result[0].credentials).toEqual({ accessKeyId: "global-key", secretAccessKey: "global-secret" });
      expect(result[0].backupBucket).toEqual("shared-backups");
      expect(result[0].backupRegion).toEqual("eu-west-2");
    });

    it("prefers global credentials over per-environment when both present", () => {
      const config: BackupConfig = {
        aws: { accessKeyId: "global-key", secretAccessKey: "global-secret" },
        environments: [
          {
            environment: "kent",
            aws: { bucket: "kent-images", accessKeyId: "env-key", secretAccessKey: "env-secret" }
          }
        ]
      };
      const result = siteConfigs(config);
      expect(result[0].credentials).toEqual({ accessKeyId: "global-key", secretAccessKey: "global-secret" });
      expect(result[0].siteCredentials).toEqual({ accessKeyId: "env-key", secretAccessKey: "env-secret" });
    });

    it("uses global credentials as the site credentials when the environment has none", () => {
      const config: BackupConfig = {
        aws: { accessKeyId: "global-key", secretAccessKey: "global-secret" },
        environments: [
          { environment: "kent", aws: { bucket: "kent-images" } }
        ]
      };
      expect(siteConfigs(config)[0].siteCredentials).toEqual({ accessKeyId: "global-key", secretAccessKey: "global-secret" });
    });

    it("falls back to <bucket>-backups when no global bucket set", () => {
      const config: BackupConfig = {
        aws: { accessKeyId: "global-key", secretAccessKey: "global-secret" },
        environments: [
          { environment: "kent", aws: { bucket: "kent-images" } }
        ]
      };
      const result = siteConfigs(config);
      expect(result[0].backupBucket).toEqual("kent-images-backups");
    });

    it("defaults region to eu-west-2 when not specified", () => {
      const config: BackupConfig = {
        aws: { accessKeyId: "g", secretAccessKey: "g" },
        environments: [
          { environment: "kent", aws: { bucket: "kent-images" } }
        ]
      };
      const result = siteConfigs(config);
      expect(result[0].sourceRegion).toEqual("eu-west-2");
      expect(result[0].backupRegion).toEqual("eu-west-2");
    });

    it("returns one SiteConfig per eligible environment", () => {
      const config: BackupConfig = {
        aws: { accessKeyId: "g", secretAccessKey: "g" },
        environments: [
          { environment: "kent", aws: { bucket: "kent-images" } },
          { environment: "bolton", aws: { bucket: "bolton-images" } },
          { environment: "no-bucket" }
        ]
      };
      const result = siteConfigs(config);
      expect(result).toHaveLength(2);
      expect(result.map(siteConfig => siteConfig.site)).toEqual(["bolton", "kent"]);
    });

  });

  describe("siteAccessFromAccounts", () => {

    const config = {
      credentials: { accessKeyId: "backup-key", secretAccessKey: "backup-secret" },
      siteCredentials: { accessKeyId: "site-key", secretAccessKey: "site-secret" }
    };

    it("keeps the backup key and server-side copies when both keys are in the same account", () => {
      expect(siteAccessFromAccounts(config, "111111111111", "111111111111"))
        .toEqual({ credentials: config.credentials, crossAccount: false });
    });

    it("reads with the site key and copies across when the site bucket is in another account", () => {
      expect(siteAccessFromAccounts(config, "111111111111", "222222222222"))
        .toEqual({ credentials: config.siteCredentials, crossAccount: true });
    });

    it("falls back to the backup key when either account cannot be looked up", () => {
      expect(siteAccessFromAccounts(config, "111111111111", null))
        .toEqual({ credentials: config.credentials, crossAccount: false });
      expect(siteAccessFromAccounts(config, null, "222222222222"))
        .toEqual({ credentials: config.credentials, crossAccount: false });
    });

  });

  describe("siteConfigFor", () => {

    const config: BackupConfig = {
      aws: { accessKeyId: "g", secretAccessKey: "g" },
      environments: [
        { environment: "kent", aws: { bucket: "kent-images" } },
        { environment: "bolton", aws: { bucket: "bolton-images" } }
      ]
    };

    it("finds site by name", () => {
      expect(siteConfigFor(config, "kent")?.sourceBucket).toEqual("kent-images");
    });

    it("returns null when site not present", () => {
      expect(siteConfigFor(config, "winchester")).toBeNull();
    });

  });

  describe("previousSnapshotAppliesToBackup", () => {

    it("uses a snapshot only when it already lives in the current archive bucket", () => {
      expect(previousSnapshotAppliesToBackup("ngx-ramblers-database-backups-eu-west-2", "ngx-ramblers-database-backups-eu-west-2")).toEqual(true);
    });

    it("starts a full copy when the last snapshot is still in the previous archive", () => {
      expect(previousSnapshotAppliesToBackup("ngx-ramblers-database-backups", "ngx-ramblers-database-backups-eu-west-2")).toEqual(false);
    });

    it("starts a full copy when there is no recorded archive bucket", () => {
      expect(previousSnapshotAppliesToBackup(undefined, "ngx-ramblers-database-backups-eu-west-2")).toEqual(false);
    });

  });

  describe("isBackupAbortedError", () => {

    it("recognises a stopped backup", () => {
      expect(isBackupAbortedError(new BackupAbortedError("S3 backup ekwg stopped after 12 objects"))).toEqual(true);
    });

    it("ignores other errors", () => {
      expect(isBackupAbortedError(new Error("Access Denied"))).toEqual(false);
    });

  });

  describe("throttledAbortCheck", () => {

    it("asks once per interval however many objects are processed", async () => {
      const clock = { nowMs: 1000 };
      const shouldAbort = sinon.stub().resolves(false);
      const abortRequested = throttledAbortCheck(shouldAbort, 5000, () => clock.nowMs);
      await Promise.all(Array.from({ length: 50 }, () => abortRequested()));
      clock.nowMs = 5999;
      await abortRequested();
      expect(shouldAbort.callCount).toEqual(1);
      clock.nowMs = 6000;
      await abortRequested();
      expect(shouldAbort.callCount).toEqual(2);
    });

    it("keeps reporting an abort once it has been seen", async () => {
      const clock = { nowMs: 0 };
      const shouldAbort = sinon.stub().resolves(true);
      const abortRequested = throttledAbortCheck(shouldAbort, 5000, () => clock.nowMs);
      expect(await abortRequested()).toEqual(true);
      clock.nowMs = 60000;
      expect(await abortRequested()).toEqual(true);
      expect(shouldAbort.callCount).toEqual(1);
    });

  });

  describe("collectCopiedKeys", () => {

    const makeManifest = (entries: Array<{ key: string; action: S3BackupAction }>): S3BackupManifest => ({
      timestamp: "2026-04-11-00-00-00",
      site: "kent",
      sourceBucket: "kent-images",
      backupBucket: "kent-images-backups",
      backupPrefix: "s3-backups/kent/2026-04-11-00-00-00",
      entries: entries.map(entry => ({ key: entry.key, eTag: `et-${entry.key}`, size: 1, lastModified: "", action: entry.action })),
      totalObjects: entries.length,
      copiedObjects: entries.filter(entry => entry.action === S3BackupAction.COPIED).length,
      skippedObjects: entries.filter(entry => entry.action === S3BackupAction.SKIPPED).length,
      totalSizeBytes: entries.length,
      copiedSizeBytes: 0,
      durationMs: 0,
      status: BackupSessionStatus.COMPLETED
    });

    it("returns only keys with COPIED action", () => {
      const manifest = makeManifest([
        { key: "a.jpg", action: S3BackupAction.COPIED },
        { key: "b.jpg", action: S3BackupAction.SKIPPED },
        { key: "c.jpg", action: S3BackupAction.COPIED }
      ]);
      expect(collectCopiedKeys(manifest)).toEqual(["a.jpg", "c.jpg"]);
    });

    it("returns empty array when nothing is copied", () => {
      const manifest = makeManifest([
        { key: "a.jpg", action: S3BackupAction.SKIPPED },
        { key: "b.jpg", action: S3BackupAction.SKIPPED }
      ]);
      expect(collectCopiedKeys(manifest)).toEqual([]);
    });

  });

  describe("destinationObjectMatchesSource", () => {

    const objectInfo = { key: "a.jpg", eTag: "abc", size: 10, lastModified: "2026-04-11T00:00:00Z" };

    it("treats a same-size object with a different ETag as changed", () => {
      expect(destinationObjectMatchesSource({ ContentLength: 10, ETag: "\"zzz\"" }, objectInfo)).toEqual(false);
    });

    it("matches on size and ETag", () => {
      expect(destinationObjectMatchesSource({ ContentLength: 10, ETag: "\"abc\"" }, objectInfo)).toEqual(true);
    });

    it("matches a re-uploaded object by the source ETag recorded in its metadata", () => {
      expect(destinationObjectMatchesSource({ ContentLength: 10, ETag: "\"different-after-put\"", Metadata: { "ngx-source-etag": "abc" } }, objectInfo)).toEqual(true);
    });

    it("never matches on a size difference", () => {
      expect(destinationObjectMatchesSource({ ContentLength: 11, ETag: "\"abc\"" }, objectInfo)).toEqual(false);
    });

  });

  describe("migrateLiveBucket", () => {

    const source = { bucket: "source-bucket", region: "eu-west-2", accessKeyId: "source-key", secretAccessKey: "source-secret" };
    const target = { bucket: "destination-bucket", region: "eu-west-2", accessKeyId: "destination-key", secretAccessKey: "destination-secret" };
    const lastModified = dateTimeFromIso("2026-04-11T00:00:00.000Z").toJSDate();
    const sourceObjects = [
      { Key: "a.jpg", ETag: "\"aaa\"", Size: 1, LastModified: lastModified },
      { Key: "b.jpg", ETag: "\"bbb\"", Size: 2, LastModified: lastModified },
      { Key: "c.jpg", ETag: "\"ccc\"", Size: 3, LastModified: lastModified },
      { Key: "d.jpg", ETag: "\"ddd\"", Size: 4, LastModified: lastModified }
    ];
    const destinationHeads: Record<string, any> = {
      "b.jpg": { ContentLength: 2, ETag: "\"bbb\"" },
      "c.jpg": { ContentLength: 3, ETag: "\"stale\"" }
    };
    const state = { sandbox: sinon.createSandbox(), sent: [] as any[], bucketMissing: false, bodyChunks: 1, chunksRead: 0, mostChunksHeld: 0, partsSent: 0 };
    const chunk = Buffer.alloc(1024 * 1024);

    function* bodyChunks(): Generator<Buffer> {
      for (const _index of Array.from({ length: state.bodyChunks })) {
        state.chunksRead++;
        state.mostChunksHeld = Math.max(state.mostChunksHeld, state.chunksRead - state.partsSent * 8);
        yield chunk;
      }
    }

    beforeEach(() => {
      state.sandbox = sinon.createSandbox();
      state.sent = [];
      state.bucketMissing = false;
      state.bodyChunks = 1;
      state.chunksRead = 0;
      state.mostChunksHeld = 0;
      state.partsSent = 0;
      state.sandbox.stub(S3Client.prototype, "send").callsFake(async (command: any) => {
        state.sent.push(command);
        if (command instanceof ListObjectsV2Command) {
          return { Contents: sourceObjects, IsTruncated: false };
        } else if (command instanceof HeadBucketCommand) {
          if (state.bucketMissing) {
            throw Object.assign(new Error("missing"), { name: "NotFound", $metadata: { httpStatusCode: 404 } });
          } else {
            return {};
          }
        } else if (command instanceof HeadObjectCommand) {
          const head = destinationHeads[command.input.Key];
          if (head) {
            return head;
          } else {
            throw Object.assign(new Error("missing"), { name: "NotFound", $metadata: { httpStatusCode: 404 } });
          }
        } else if (command instanceof GetObjectCommand) {
          return { Body: Readable.from(bodyChunks(), { objectMode: false }), ContentType: "image/jpeg", CacheControl: "max-age=3600", Metadata: { album: "walks" } };
        } else if (command instanceof CreateMultipartUploadCommand) {
          return { UploadId: "upload-1" };
        } else if (command instanceof UploadPartCommand) {
          await new Promise(resolve => setTimeout(resolve, 5));
          state.partsSent++;
          return { ETag: `"part-${command.input.PartNumber}"` };
        } else {
          return {};
        }
      });
    });

    afterEach(() => {
      state.sandbox.restore();
    });

    function sentOf<T>(type: new (...args: any[]) => T): T[] {
      return state.sent.filter(command => command instanceof type);
    }

    it("copies without object ACLs, preserves headers and metadata, and skips unchanged or checkpointed objects", async () => {
      const checkpoints: S3LiveCopyCheckpoint[] = [];
      const summary = await migrateLiveBucket({
        site: "staging",
        source,
        target,
        dryRun: false,
        resumeAfterKey: "a.jpg",
        onProgress: async progress => {
          checkpoints.push(progress);
        }
      });

      const headedKeys = sentOf(HeadObjectCommand).map((command: any) => command.input.Key);
      expect(headedKeys).not.toContain("a.jpg");
      expect(headedKeys.sort()).toEqual(["b.jpg", "c.jpg", "d.jpg"]);
      const puts = sentOf(PutObjectCommand).map((command: any) => command.input);
      expect(puts.map(put => put.Key).sort()).toEqual(["c.jpg", "d.jpg"]);
      puts.forEach(put => {
        expect(put.Bucket).toEqual("destination-bucket");
        expect(put.ACL).toBeUndefined();
        expect(put.ContentType).toEqual("image/jpeg");
        expect(put.CacheControl).toEqual("max-age=3600");
        expect(put.Metadata.album).toEqual("walks");
      });
      expect(puts.find(put => put.Key === "c.jpg").Metadata["ngx-source-etag"]).toEqual("ccc");
      expect(summary.totalObjects).toEqual(4);
      expect(summary.copiedObjects).toEqual(2);
      expect(summary.skippedObjects).toEqual(2);
      expect(summary.copiedSizeBytes).toEqual(7);
      expect(summary.lastCopiedKey).toEqual("d.jpg");
      expect(checkpoints[checkpoints.length - 1]).toEqual({ lastKey: "d.jpg", copiedObjects: 2, skippedObjects: 2, copiedBytes: 7 });
      expect(sentOf(ListObjectsV2Command).length).toEqual(1);
    });

    it("copies a large object in parts without holding the whole of it in memory", async () => {
      state.bodyChunks = 100;
      await migrateLiveBucket({ site: "staging", source, target, dryRun: false, resumeAfterKey: "c.jpg" });

      const parts = sentOf(UploadPartCommand).map((command: any) => command.input);
      const started = sentOf(CreateMultipartUploadCommand).map((command: any) => command.input);
      expect(sentOf(PutObjectCommand).length).toEqual(0);
      expect(started.map(input => input.Key)).toEqual(["d.jpg"]);
      expect(started[0].ContentType).toEqual("image/jpeg");
      expect(started[0].Metadata["ngx-source-etag"]).toEqual("ddd");
      expect(parts.reduce((total, part) => total + part.Body.length, 0)).toEqual(100 * chunk.length);
      expect(sentOf(CompleteMultipartUploadCommand).length).toEqual(1);
      expect(state.mostChunksHeld).toBeLessThan(40);
    });

    it("creates a missing destination bucket with the same public access and CORS setup as a new site", async () => {
      state.bucketMissing = true;
      await migrateLiveBucket({ site: "staging", source, target, dryRun: false });

      const created = sentOf(CreateBucketCommand).map((command: any) => command.input);
      expect(created).toEqual([{ Bucket: "destination-bucket", CreateBucketConfiguration: { LocationConstraint: "eu-west-2" } }]);
      const publicAccess = sentOf(PutPublicAccessBlockCommand).map((command: any) => command.input);
      expect(publicAccess.length).toEqual(1);
      expect(publicAccess[0].Bucket).toEqual("destination-bucket");
      expect(publicAccess[0].PublicAccessBlockConfiguration.BlockPublicAcls).toEqual(false);
      expect(sentOf(PutBucketCorsCommand).map((command: any) => command.input.Bucket)).toEqual(["destination-bucket"]);
      const policies = sentOf(PutBucketPolicyCommand).map((command: any) => command.input);
      expect(policies.length).toEqual(1);
      expect(policies[0].Bucket).toEqual("destination-bucket");
      expect(JSON.parse(policies[0].Policy).Statement[0].Action).toEqual("s3:GetObject");
    });

    it("lists without writing on a dry run", async () => {
      state.bucketMissing = true;
      const summary = await migrateLiveBucket({ site: "staging", source, target, dryRun: true });

      expect(sentOf(ListObjectsV2Command).length).toEqual(1);
      expect(sentOf(CreateBucketCommand).length).toEqual(0);
      expect(sentOf(PutObjectCommand).length).toEqual(0);
      expect(sentOf(HeadObjectCommand).length).toEqual(0);
      expect(summary.totalObjects).toEqual(4);
      expect(summary.copiedObjects).toEqual(0);
    });

  });

});
