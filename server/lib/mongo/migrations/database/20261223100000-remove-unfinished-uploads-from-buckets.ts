import { Db, MongoClient } from "mongodb";
import createMigrationLogger from "../migrations-logger";
import { createS3Client, platformAdminConfigFromEnvironment, s3ClientForBucket } from "../../../environment-setup/aws-setup";
import { ensureUnfinishedUploadsAreRemovedFromAllBuckets } from "../../../environment-setup/bucket-lifecycle";
import { BucketRuleOutcome } from "../../../environment-setup/bucket-lifecycle.model";
import { pluraliseWithCount } from "../../../shared/string-utils";
import { MigrationUpResult } from "../../../../../projects/ngx-ramblers/src/app/models/mongo-migration.model";

const debugLog = createMigrationLogger("remove-unfinished-uploads-from-buckets");

export function resultFrom(outcomes: BucketRuleOutcome[]): MigrationUpResult {
  const failed = outcomes.filter(outcome => outcome.error);
  if (outcomes.length === 0) {
    return {skipped: true, reason: "No site buckets were found"};
  } else if (failed.length > 0) {
    return {
      skipped: true,
      reason: `The rule could not be added to ${failed.length} of ${pluraliseWithCount(outcomes.length, "bucket")}: ${failed.map(outcome => `${outcome.bucketName} (${outcome.error})`).join(", ")}`
    };
  } else {
    return {};
  }
}

export async function up(_db: Db, _client: MongoClient): Promise<MigrationUpResult> {
  const admin = platformAdminConfigFromEnvironment();
  if (!admin) {
    return {skipped: true, reason: "Bucket rules are managed from the platform site"};
  } else {
    try {
      const outcomes = await ensureUnfinishedUploadsAreRemovedFromAllBuckets(createS3Client(admin), bucketName => s3ClientForBucket(admin, bucketName));
      debugLog(`Added the rule to ${outcomes.filter(outcome => outcome.added).length} of ${pluraliseWithCount(outcomes.length, "bucket")}`);
      return resultFrom(outcomes);
    } catch (error) {
      return {skipped: true, reason: `The buckets could not be listed: ${error.message}`};
    }
  }
}

export async function down(_db: Db, _client: MongoClient): Promise<void> {
  debugLog("The rule is kept, as it only removes the parts of uploads that never finished");
}
