import expect from "expect";
import { beforeEach, describe, it } from "mocha";
import sinon from "sinon";
import { S3Client } from "@aws-sdk/client-s3";
import { ensureUnfinishedUploadsAreRemoved, ensureUnfinishedUploadsAreRemovedFromAllBuckets, UNFINISHED_UPLOADS_RULE } from "./bucket-lifecycle";
import { resultFrom } from "../mongo/migrations/database/20261223100000-remove-unfinished-uploads-from-buckets";

describe("removing unfinished uploads from buckets", () => {
  const send = sinon.stub();
  const client = {send} as unknown as S3Client;
  const otherRule = {ID: "archive-old-files", Status: "Enabled", Filter: {Prefix: "old/"}, Expiration: {Days: 90}};
  const saved = () => send.getCalls().map(call => call.args[0]).filter(command => command.constructor.name === "PutBucketLifecycleConfigurationCommand").map(command => command.input);

  function lifecycle(response: () => object): void {
    send.callsFake(async command => {
      const name = command.constructor.name;
      if (name === "ListBucketsCommand") {
        return {Buckets: [{Name: "ngx-ramblers-hillside"}, {Name: "ngx-ramblers-riverside"}, {Name: "something-else"}]};
      } else if (name === "GetBucketLifecycleConfigurationCommand") {
        return response();
      } else {
        return {};
      }
    });
  }

  const noRules = () => {
    throw Object.assign(new Error("none"), {name: "NoSuchLifecycleConfiguration"});
  };

  beforeEach(() => send.reset());

  it("adds the rule to a bucket with no rules", async () => {
    lifecycle(noRules);
    expect(await ensureUnfinishedUploadsAreRemoved(client, "ngx-ramblers-hillside")).toBe(true);
    expect(saved()).toEqual([{Bucket: "ngx-ramblers-hillside", LifecycleConfiguration: {Rules: [UNFINISHED_UPLOADS_RULE]}}]);
  });

  it("keeps the rules a bucket already has", async () => {
    lifecycle(() => ({Rules: [otherRule], TransitionDefaultMinimumObjectSize: "varies_by_storage_class"}));
    await ensureUnfinishedUploadsAreRemoved(client, "ngx-ramblers-hillside");
    expect(saved()[0].LifecycleConfiguration.Rules).toEqual([otherRule, UNFINISHED_UPLOADS_RULE]);
    expect(saved()[0].TransitionDefaultMinimumObjectSize).toBe("varies_by_storage_class");
  });

  it("changes nothing when the rule is already there", async () => {
    lifecycle(() => ({Rules: [otherRule, UNFINISHED_UPLOADS_RULE]}));
    expect(await ensureUnfinishedUploadsAreRemoved(client, "ngx-ramblers-hillside")).toBe(false);
    expect(saved()).toEqual([]);
  });

  it("never saves over rules it could not read", async () => {
    lifecycle(() => {
      throw Object.assign(new Error("denied"), {name: "AccessDenied"});
    });
    await expect(ensureUnfinishedUploadsAreRemoved(client, "ngx-ramblers-hillside")).rejects.toThrow("denied");
    expect(saved()).toEqual([]);
  });

  it("covers every site bucket, leaves others alone, and carries on past a failure", async () => {
    lifecycle(noRules);
    const outcomes = await ensureUnfinishedUploadsAreRemovedFromAllBuckets(client, async bucketName => {
      if (bucketName === "ngx-ramblers-hillside") {
        throw new Error("unreachable");
      } else {
        return client;
      }
    });
    expect(outcomes).toEqual([
      {bucketName: "ngx-ramblers-hillside", added: false, error: "unreachable"},
      {bucketName: "ngx-ramblers-riverside", added: true, error: null}
    ]);
    expect(saved().map(input => input.Bucket)).toEqual(["ngx-ramblers-riverside"]);
    expect(resultFrom(outcomes)).toEqual({skipped: true, reason: "The rule could not be added to 1 of 2 buckets: ngx-ramblers-hillside (unreachable)"});
  });

  it("is recorded as applied only when every bucket has the rule", () => {
    expect(resultFrom([{bucketName: "ngx-ramblers-hillside", added: false, error: null}])).toEqual({});
    expect(resultFrom([]).skipped).toBe(true);
  });
});
