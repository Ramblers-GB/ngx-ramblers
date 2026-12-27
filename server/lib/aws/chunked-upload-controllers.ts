import {
  AbortMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  CreateMultipartUploadCommand,
  DeleteObjectCommand,
  UploadPartCommand
} from "@aws-sdk/client-s3";
import debug from "debug";
import express, { Request, Response } from "express";
import * as path from "path";
import {
  AwsFileUploadResponse,
  CHUNKED_UPLOAD_CHUNK_BYTES,
  CHUNKED_UPLOAD_MAX_FILE_BYTES,
  ChunkedUploadCompleteRequest,
  ChunkedUploadPart,
  ChunkedUploadStart,
  ChunkedUploadStartRequest,
  ChunkedUploadTarget
} from "../../../projects/ngx-ramblers/src/app/models/aws-object.model";
import { AuditStatus } from "../../../projects/ngx-ramblers/src/app/models/audit.model";
import { envConfig } from "../env-config/env-config";
import { uploadedFileRejectionsForFolder } from "../walks/photo-contribution-access";
import { ChunkedUploadStoredFile } from "./chunked-upload.model";
import * as aws from "./aws-controllers";
import { contentTypeFrom, createFileNameData, generateAwsFileName } from "./aws-utils";

const debugLog = debug(envConfig.logNamespace("chunked-upload"));
debugLog.enabled = true;
const S3_REQUEST_TIMEOUT_MILLIS = 120000;

export const receiveChunk = express.raw({type: "application/octet-stream", limit: CHUNKED_UPLOAD_CHUNK_BYTES});

function objectKey(target: ChunkedUploadTarget): string {
  return `${target.rootFolder}/${path.basename(target.awsFileName)}`;
}

function requestOptions(): {abortSignal: AbortSignal} {
  return {abortSignal: AbortSignal.timeout(S3_REQUEST_TIMEOUT_MILLIS)};
}

function targetFrom(source: Record<string, unknown>): ChunkedUploadTarget | null {
  const {rootFolder, awsFileName, uploadId} = source || {};
  return rootFolder && awsFileName && uploadId
    ? {rootFolder: rootFolder.toString(), awsFileName: awsFileName.toString(), uploadId: uploadId.toString()}
    : null;
}

function sendFailure(res: Response, status: number, message: string): void {
  res.status(status).json({responses: [], errors: [{responseData: {message}}]});
}

export async function startChunkedUpload(req: Request, res: Response): Promise<void> {
  const {rootFolder, fileName, size}: ChunkedUploadStartRequest = req.body || {};
  if (!rootFolder || !fileName || !(size > 0)) {
    sendFailure(res, 400, "The upload needs a folder, a file name and a size");
  } else if (size > CHUNKED_UPLOAD_MAX_FILE_BYTES) {
    sendFailure(res, 400, `${fileName} is larger than ${Math.floor(CHUNKED_UPLOAD_MAX_FILE_BYTES / 1024 ** 3)} GB`);
  } else {
    try {
      const rejections = await uploadedFileRejectionsForFolder(rootFolder, [{originalname: fileName, size}]);
      if (rejections.length > 0) {
        sendFailure(res, 400, rejections.join(", "));
      } else {
        const {client, bucket} = aws.s3Target();
        const awsFileName = generateAwsFileName(fileName, false);
        const key = objectKey({rootFolder, awsFileName, uploadId: null});
        const created = await client.send(new CreateMultipartUploadCommand({Bucket: bucket, Key: key, ContentType: contentTypeFrom(key)}), requestOptions());
        const response: ChunkedUploadStart = {rootFolder, awsFileName, uploadId: created.UploadId, chunkBytes: CHUNKED_UPLOAD_CHUNK_BYTES};
        debugLog("started", key, size, "bytes");
        res.json(response);
      }
    } catch (error) {
      debugLog("start failed for", fileName, (error as Error).message);
      sendFailure(res, 502, "File storage did not respond, so the upload could not start");
    }
  }
}

export async function uploadChunk(req: Request, res: Response): Promise<void> {
  const target = targetFrom(req.query);
  const partNumber = Number(req.query.partNumber);
  if (!target || !Number.isInteger(partNumber) || partNumber < 1 || !Buffer.isBuffer(req.body) || req.body.length === 0) {
    sendFailure(res, 400, "This part of the upload was incomplete");
  } else {
    try {
      const {client, bucket} = aws.s3Target();
      const uploaded = await client.send(new UploadPartCommand({
        Bucket: bucket,
        Key: objectKey(target),
        UploadId: target.uploadId,
        PartNumber: partNumber,
        Body: req.body
      }), requestOptions());
      const response: ChunkedUploadPart = {partNumber, etag: uploaded.ETag};
      res.json(response);
    } catch (error) {
      debugLog("part", partNumber, "failed for", objectKey(target), (error as Error).message);
      sendFailure(res, 502, "File storage did not accept part of the upload");
    }
  }
}

async function storedSize(key: string): Promise<number | null> {
  return aws.objectSizeForKey(key).catch(error => {
    debugLog("size check failed for", key, (error as Error).message);
    return null;
  });
}

async function joinParts(target: ChunkedUploadTarget, parts: ChunkedUploadPart[], expectedSize: number): Promise<ChunkedUploadStoredFile> {
  const {client, bucket} = aws.s3Target();
  const key = objectKey(target);
  try {
    const completed = await client.send(new CompleteMultipartUploadCommand({
      Bucket: bucket,
      Key: key,
      UploadId: target.uploadId,
      MultipartUpload: {Parts: parts.map(part => ({PartNumber: part.partNumber, ETag: part.etag}))}
    }), requestOptions());
    return {etag: completed.ETag, size: await storedSize(key)};
  } catch (error) {
    const size = await storedSize(key);
    if (size === expectedSize) {
      debugLog("already complete:", key);
      return {etag: null, size};
    } else {
      throw error;
    }
  }
}

async function discardRefusedFile(key: string, stored: ChunkedUploadStoredFile): Promise<void> {
  if (stored.etag) {
    const {client, bucket} = aws.s3Target();
    await client.send(new DeleteObjectCommand({Bucket: bucket, Key: key}), requestOptions())
      .catch(error => debugLog("could not discard refused file", key, (error as Error).message));
  }
}

export async function completeChunkedUpload(req: Request, res: Response): Promise<void> {
  const target = targetFrom(req.body);
  const {fileName, size, parts}: ChunkedUploadCompleteRequest = req.body || {};
  if (!target || !fileName || !parts?.length) {
    sendFailure(res, 400, "The upload could not be finished because some details were missing");
  } else {
    try {
      const key = objectKey(target);
      const stored = await joinParts(target, parts, size);
      const actualSize = stored.size ?? size;
      const rejections = await uploadedFileRejectionsForFolder(target.rootFolder, [{originalname: fileName, size: actualSize}]);
      if (actualSize !== size) {
        debugLog("expected", size, "bytes but stored", actualSize, "for", key);
        await discardRefusedFile(key, stored);
        sendFailure(res, 400, `${fileName} did not arrive complete, so please upload it again`);
      } else if (rejections.length > 0) {
        await discardRefusedFile(key, stored);
        sendFailure(res, 400, rejections.join(", "));
      } else {
        const information = `Successfully uploaded file to ${key} (${size} bytes)`;
        debugLog(information);
        const response: AwsFileUploadResponse = {
          responses: [{
            awsInfo: {information, responseData: {ETag: stored.etag}},
            fileNameData: createFileNameData(target.rootFolder, fileName, path.basename(target.awsFileName)),
            uploadedFile: {
              destination: null,
              encoding: null,
              fieldname: null,
              filename: null,
              mimetype: contentTypeFrom(key),
              originalname: fileName,
              path: null,
              size
            },
            files: {},
            auditLog: [{status: AuditStatus.info, message: information}]
          }],
          errors: []
        };
        res.json(response);
      }
    } catch (error) {
      debugLog("complete failed for", objectKey(target), (error as Error).message);
      sendFailure(res, 502, "File storage could not put the uploaded file together");
    }
  }
}

export async function abortChunkedUpload(req: Request, res: Response): Promise<void> {
  const target = targetFrom(req.query);
  if (!target) {
    sendFailure(res, 400, "The upload to cancel was not identified");
  } else {
    try {
      const {client, bucket} = aws.s3Target();
      await client.send(new AbortMultipartUploadCommand({Bucket: bucket, Key: objectKey(target), UploadId: target.uploadId}), requestOptions());
      res.json({cancelled: true});
    } catch (error) {
      debugLog("cancel failed for", objectKey(target), (error as Error).message);
      sendFailure(res, 502, "File storage did not confirm that the upload was cancelled");
    }
  }
}
