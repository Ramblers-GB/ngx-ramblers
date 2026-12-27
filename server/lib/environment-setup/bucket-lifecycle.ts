import {
  GetBucketLifecycleConfigurationCommand,
  GetBucketLifecycleConfigurationCommandOutput,
  LifecycleRule,
  ListBucketsCommand,
  PutBucketLifecycleConfigurationCommand,
  S3Client
} from "@aws-sdk/client-s3";
import debug from "debug";
import { envConfig } from "../env-config/env-config";
import { BucketRuleOutcome } from "./bucket-lifecycle.model";

const debugLog = debug(envConfig.logNamespace("environment-setup:bucket-lifecycle"));
debugLog.enabled = true;

export const SITE_BUCKET_PREFIX = "ngx-ramblers-";

export const UNFINISHED_UPLOADS_RULE: LifecycleRule = {
  ID: "remove-unfinished-uploads",
  Status: "Enabled",
  Filter: {Prefix: ""},
  AbortIncompleteMultipartUpload: {DaysAfterInitiation: 2}
};

async function currentLifecycle(s3Client: S3Client, bucketName: string): Promise<Partial<GetBucketLifecycleConfigurationCommandOutput>> {
  try {
    return await s3Client.send(new GetBucketLifecycleConfigurationCommand({Bucket: bucketName}));
  } catch (error) {
    if (error.name === "NoSuchLifecycleConfiguration") {
      return {Rules: []};
    } else {
      throw error;
    }
  }
}

export async function ensureUnfinishedUploadsAreRemoved(s3Client: S3Client, bucketName: string): Promise<boolean> {
  const current = await currentLifecycle(s3Client, bucketName);
  const rules = current.Rules || [];
  const present = rules.some(rule => rule.ID === UNFINISHED_UPLOADS_RULE.ID
    && rule.Status === UNFINISHED_UPLOADS_RULE.Status
    && rule.AbortIncompleteMultipartUpload?.DaysAfterInitiation === UNFINISHED_UPLOADS_RULE.AbortIncompleteMultipartUpload.DaysAfterInitiation);
  if (!present) {
    await s3Client.send(new PutBucketLifecycleConfigurationCommand({
      Bucket: bucketName,
      ...(current.TransitionDefaultMinimumObjectSize ? {TransitionDefaultMinimumObjectSize: current.TransitionDefaultMinimumObjectSize} : {}),
      LifecycleConfiguration: {Rules: [...rules.filter(rule => rule.ID !== UNFINISHED_UPLOADS_RULE.ID), UNFINISHED_UPLOADS_RULE]}
    }));
    debugLog("Unfinished uploads will be removed from bucket:", bucketName);
  }
  return !present;
}

export async function ensureUnfinishedUploadsAreRemovedFromAllBuckets(s3Client: S3Client, clientForBucket: (bucketName: string) => Promise<S3Client>): Promise<BucketRuleOutcome[]> {
  const listed = await s3Client.send(new ListBucketsCommand({}));
  const bucketNames = (listed.Buckets || []).map(bucket => bucket.Name).filter(name => name?.startsWith(SITE_BUCKET_PREFIX));
  return Promise.all(bucketNames.map(async bucketName => {
    try {
      return {bucketName, added: await ensureUnfinishedUploadsAreRemoved(await clientForBucket(bucketName), bucketName), error: null};
    } catch (error) {
      debugLog("Could not add the rule to bucket:", bucketName, error.message);
      return {bucketName, added: false, error: error.message || error.name};
    }
  }));
}
