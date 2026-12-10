import debug from "debug";
import { Request, Response } from "express";
import { S3 } from "@aws-sdk/client-s3";
import { envConfig } from "../env-config/env-config";
import { dateTimeNowAsValue } from "../shared/dates";
import { Environment } from "../../../projects/ngx-ramblers/src/app/models/environment.model";
import {
  InboxImportConnection,
  InboxImportPage,
  InboxImportPageWorkerRequest
} from "../../../projects/ngx-ramblers/src/app/models/inbox-import.model";
import { IntegrationWorkerAwsCredentials } from "../../../projects/ngx-ramblers/src/app/models/integration-worker.model";
import { decryptRamblersUploadPayload, verifySignedJsonRequest } from "./integration-worker-crypto";
import { fetchImportPage, friendlyImportError, passwordRefused } from "../inbox/inbox-import-page";

const debugLog = debug(envConfig.logNamespace("integration-worker-inbox-import-controllers"));
debugLog.enabled = true;

const pageQueue: {tail: Promise<unknown>} = {tail: Promise.resolve()};

function oneAtATime<T>(action: () => Promise<T>): Promise<T> {
  const result = pageQueue.tail.then(action, action);
  pageQueue.tail = result.catch(() => undefined);
  return result;
}

async function workerPage(request: InboxImportPageWorkerRequest): Promise<InboxImportPage> {
  const encryptionKey = envConfig.value(Environment.INTEGRATION_WORKER_ENCRYPTION_KEY);
  if (!encryptionKey) {
    throw new Error(`Environment variable '${Environment.INTEGRATION_WORKER_ENCRYPTION_KEY}' must be set`);
  } else {
    const connection = decryptRamblersUploadPayload<InboxImportConnection>(request.encryptedConnection, encryptionKey);
    const credentials = decryptRamblersUploadPayload<IntegrationWorkerAwsCredentials>(request.encryptedAwsCredentials, encryptionKey);
    const client = new S3({region: request.awsConfig.region, credentials: {accessKeyId: credentials.accessKeyId, secretAccessKey: credentials.secretAccessKey}});
    return fetchImportPage(connection, request.query, {client, bucket: request.awsConfig.bucket});
  }
}

export async function inboxImportPage(req: Request, res: Response): Promise<void> {
  if (!verifySignedJsonRequest(req)) {
    res.status(401).json({error: "Invalid integration worker request signature"});
  } else {
    const request = req.body as InboxImportPageWorkerRequest;
    const startedAt = dateTimeNowAsValue();
    try {
      const page = await oneAtATime(() => workerPage(request));
      debugLog("page", request.query?.folderPath, "afterUid:", request.query?.afterUid, "messages:", page.messages.length, "complete:", page.complete, "elapsedMs:", dateTimeNowAsValue() - startedAt);
      res.json(page);
    } catch (error) {
      debugLog("page failed", request.query?.folderPath, "error:", (error as Error).message);
      res.status(502).json({error: friendlyImportError(error), authenticationFailed: passwordRefused(error)});
    }
  }
}
