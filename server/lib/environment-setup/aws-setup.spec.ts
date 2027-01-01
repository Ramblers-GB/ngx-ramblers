import expect from "expect";
import { afterEach, describe, it } from "mocha";
import sinon from "sinon";
import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { envConfig } from "../env-config/env-config";
import { config } from "../mongo/models/config";
import { pageContent } from "../mongo/models/page-content";
import { copyStandardAssets, createS3Bucket, pickAwsConfigForBucket, readOnlyBucketPolicy, s3RegionFromError, s3RegionFromLocationConstraint } from "./aws-setup";

describe("s3RegionFromLocationConstraint", () => {
  it("maps an empty constraint to us-east-1", () => {
    expect(s3RegionFromLocationConstraint(undefined)).toBe("us-east-1");
  });

  it("maps the legacy EU constraint to eu-west-1", () => {
    expect(s3RegionFromLocationConstraint("EU")).toBe("eu-west-1");
  });

  it("keeps a named region", () => {
    expect(s3RegionFromLocationConstraint("eu-west-2")).toBe("eu-west-2");
  });
});

describe("createS3Bucket", () => {
  it("still sets up the bucket when the key may not change its lifecycle rules", async () => {
    const sent: string[] = [];
    const client = {send: async (command: object) => {
      sent.push(command.constructor.name);
      if (command.constructor.name.includes("Lifecycle")) {
        throw new Error("AccessDenied");
      }
      return {};
    }} as unknown as S3Client;
    await expect(createS3Bucket(client, "ngx-ramblers-hillside", "eu-west-1")).resolves.toBeUndefined();
    expect(sent.some(name => name.includes("Lifecycle"))).toBe(true);
  });
});

describe("s3RegionFromError", () => {
  it("reads x-amz-bucket-region from a PermanentRedirect response", () => {
    expect(s3RegionFromError({
      $response: {headers: {"x-amz-bucket-region": "eu-west-1"}}
    })).toBe("eu-west-1");
  });

  it("returns null when the header is missing", () => {
    expect(s3RegionFromError({$response: {headers: {}}})).toBe(null);
  });
});

describe("pickAwsConfigForBucket", () => {
  const running = {bucket: "running-bucket", region: "eu-west-1", accessKeyId: "RUN", secretAccessKey: "run-secret"};
  const hillside = {bucket: "ngx-ramblers-hillside-eu-west-2", region: "eu-west-2", accessKeyId: "HILL", secretAccessKey: "hill-secret"};

  it("uses the estate entry whose bucket matches", () => {
    expect(pickAwsConfigForBucket([{aws: hillside}], running, hillside.bucket)).toEqual(hillside);
  });

  it("falls back to the running process credentials when they own the bucket", () => {
    expect(pickAwsConfigForBucket([], running, "running-bucket")).toEqual(running);
  });

  it("returns null when no credentials own the bucket", () => {
    expect(pickAwsConfigForBucket([{aws: hillside}], running, "unknown-bucket")).toBe(null);
  });
});

describe("copyStandardAssets", () => {
  const sandbox = sinon.createSandbox();

  afterEach(() => sandbox.restore());

  it("copies the running site's assets from the running site's own bucket", async () => {
    const running = {bucket: "running-bucket", region: "eu-west-2", accessKeyId: "RUN", secretAccessKey: "run-secret", uploadUrl: "https://running-bucket.example.org"};
    const hillside = {bucket: "ngx-ramblers-hillside-eu-west-2", region: "eu-west-2", accessKeyId: "HILL", secretAccessKey: "hill-secret"};
    const sent: (GetObjectCommand | PutObjectCommand)[] = [];
    sandbox.stub(envConfig, "aws").returns(running);
    sandbox.stub(config, "findOne").resolves({toObject: () => ({_id: "system", key: "system", value: {icons: {images: [{awsFileName: "icons/walk.png"}]}}})} as any);
    sandbox.stub(pageContent, "find").returns({lean: () => ({exec: async () => []})} as any);
    sandbox.stub(S3Client.prototype, "send").callsFake(async (command: any) => {
      sent.push(command);
      return command instanceof GetObjectCommand ? {Body: {transformToByteArray: async () => new Uint8Array([1])}, ContentType: "image/png"} : {};
    });

    const result = await copyStandardAssets(hillside);

    expect(result.failures).toEqual([]);
    expect(result.icons.map(icon => icon.awsFileName)).toEqual(["icons/walk.png"]);
    expect(sent.map(command => [command.constructor.name, command.input.Bucket])).toEqual([
      ["GetObjectCommand", "running-bucket"],
      ["PutObjectCommand", "ngx-ramblers-hillside-eu-west-2"]
    ]);
  });
});

describe("readOnlyBucketPolicy", () => {
  it("allows reading and listing one bucket and nothing else", () => {
    expect(JSON.parse(readOnlyBucketPolicy("ngx-ramblers-hillside"))).toEqual({
      Version: "2012-10-17",
      Statement: [{
        Effect: "Allow",
        Action: ["s3:GetObject", "s3:ListBucket"],
        Resource: ["arn:aws:s3:::ngx-ramblers-hillside", "arn:aws:s3:::ngx-ramblers-hillside/*"]
      }]
    });
  });
});
