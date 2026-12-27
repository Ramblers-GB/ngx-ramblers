import { S3 } from "@aws-sdk/client-s3";
import expect from "expect";
import { afterEach, beforeEach, describe, it } from "mocha";
import sinon from "sinon";
import { CHUNKED_UPLOAD_MAX_FILE_BYTES } from "../../../projects/ngx-ramblers/src/app/models/aws-object.model";
import * as aws from "./aws-controllers";
import { abortChunkedUpload, completeChunkedUpload, startChunkedUpload, uploadChunk } from "./chunked-upload-controllers";

describe("chunked-upload-controllers", () => {
  const target = {rootFolder: "committeeFiles", awsFileName: "abc.pdf", uploadId: "upload-1"};
  const sandbox = sinon.createSandbox();
  const send = sandbox.stub();
  const size = sandbox.stub();
  const completion = {...target, fileName: "Map.pdf", size: 9, parts: [{partNumber: 1, etag: "etag-1"}]};

  function responseProbe() {
    const probe: any = {statusCode: 200};
    probe.status = (code: number) => { probe.statusCode = code; return probe; };
    probe.json = (body: any) => { probe.body = body; return probe; };
    return probe;
  }

  beforeEach(() => {
    send.reset();
    size.reset();
    size.resolves(9);
    sandbox.stub(aws, "objectSizeForKey").callsFake(size);
    sandbox.stub(aws, "s3Target").returns({client: {send} as unknown as S3, bucket: "example-bucket"});
  });

  afterEach(() => sandbox.restore());

  it("starts an upload under a generated file name", async () => {
    send.resolves({UploadId: "upload-1"});
    const res = responseProbe();
    await startChunkedUpload({body: {rootFolder: "committeeFiles", fileName: "Map.pdf", size: 45000000}} as any, res);
    expect(res.body.uploadId).toEqual("upload-1");
    expect(res.body.awsFileName).toMatch(/^[0-9a-f-]{36}\.pdf$/);
    expect(send.firstCall.args[0].input).toEqual({Bucket: "example-bucket", Key: `committeeFiles/${res.body.awsFileName}`, ContentType: "application/pdf"});
  });

  it("explains when a file is beyond what storage can hold", async () => {
    const res = responseProbe();
    await startChunkedUpload({body: {rootFolder: "committeeFiles", fileName: "Map.pdf", size: CHUNKED_UPLOAD_MAX_FILE_BYTES + 1}} as any, res);
    expect(res.statusCode).toEqual(400);
    expect(res.body.errors[0].responseData.message).toEqual("Map.pdf is larger than 78 GB");
    expect(send.called).toEqual(false);
  });

  it("stores a part and returns its tag", async () => {
    send.resolves({ETag: "etag-2"});
    const res = responseProbe();
    await uploadChunk({query: {...target, partNumber: "2"}, body: Buffer.from("part")} as any, res);
    expect(res.body).toEqual({partNumber: 2, etag: "etag-2"});
    expect(send.firstCall.args[0].input.PartNumber).toEqual(2);
  });

  it("answers with a clear error when storage fails", async () => {
    send.rejects(new Error("timed out"));
    const res = responseProbe();
    await uploadChunk({query: {...target, partNumber: "1"}, body: Buffer.from("part")} as any, res);
    expect(res.statusCode).toEqual(502);
    expect(res.body.errors[0].responseData.message).toEqual("File storage did not accept part of the upload");
  });

  it("finishes with the same response shape as a single upload", async () => {
    send.resolves({ETag: "whole"});
    const res = responseProbe();
    await completeChunkedUpload({body: {...target, fileName: "Map.pdf", size: 9, parts: [{partNumber: 1, etag: "etag-1"}]}} as any, res);
    expect(res.body.responses[0].fileNameData).toEqual({rootFolder: "committeeFiles", originalFileName: "Map.pdf", awsFileName: "abc.pdf"});
    expect(res.body.responses[0].uploadedFile.size).toEqual(9);
    expect(send.firstCall.args[0].input.MultipartUpload.Parts).toEqual([{PartNumber: 1, ETag: "etag-1"}]);
  });

  it("reports success when storage had already put the file together", async () => {
    send.rejects(new Error("NoSuchUpload"));
    const res = responseProbe();
    await completeChunkedUpload({body: completion} as any, res);
    expect(res.statusCode).toEqual(200);
    expect(res.body.responses[0].fileNameData.awsFileName).toEqual("abc.pdf");
  });

  it("reports a failure when the file was never put together", async () => {
    send.rejects(new Error("timed out"));
    size.rejects(new Error("NotFound"));
    const res = responseProbe();
    await completeChunkedUpload({body: completion} as any, res);
    expect(res.statusCode).toEqual(502);
  });

  it("refuses a file whose stored size is not the size promised", async () => {
    send.resolves({ETag: "whole"});
    size.resolves(12);
    const res = responseProbe();
    await completeChunkedUpload({body: completion} as any, res);
    expect(res.statusCode).toEqual(400);
    expect(res.body.errors[0].responseData.message).toEqual("Map.pdf did not arrive complete, so please upload it again");
    expect(send.secondCall.args[0].constructor.name).toEqual("DeleteObjectCommand");
    expect(send.secondCall.args[0].input.Key).toEqual("committeeFiles/abc.pdf");
  });

  it("never deletes a file this upload did not put together", async () => {
    send.rejects(new Error("NoSuchUpload"));
    size.onFirstCall().resolves(9);
    size.resolves(12);
    await completeChunkedUpload({body: completion} as any, responseProbe());
    expect(send.getCalls().map(call => call.args[0].constructor.name)).not.toContain("DeleteObjectCommand");
  });

  it("discards a cancelled upload", async () => {
    send.resolves({});
    const res = responseProbe();
    await abortChunkedUpload({query: target} as any, res);
    expect(res.body).toEqual({cancelled: true});
    expect(send.firstCall.args[0].input.UploadId).toEqual("upload-1");
  });
});
