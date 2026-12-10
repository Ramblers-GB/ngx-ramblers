import debug from "debug";
import { envConfig } from "../env-config/env-config";
import { Environment } from "../../../projects/ngx-ramblers/src/app/models/environment.model";
import {
  InboxImportConnection,
  InboxImportPage,
  InboxImportPageQuery,
  InboxImportPageWorkerRequest
} from "../../../projects/ngx-ramblers/src/app/models/inbox-import.model";
import { IntegrationWorkerAwsCredentials } from "../../../projects/ngx-ramblers/src/app/models/integration-worker.model";
import { stripTrailingSlash } from "../../../projects/ngx-ramblers/src/app/functions/strings";
import { encryptRamblersUploadPayload, signedJsonPost } from "../ramblers/integration-worker-crypto";
import { integrationWorkerConfigured } from "../ramblers/integration-worker-queue-client";
import { fetchImportPage } from "./inbox-import-page";

const debugLog = debug(envConfig.logNamespace("inbox-import-worker-client"));
debugLog.enabled = true;

const PAGE_TIMEOUT_MS = 15 * 60 * 1000;

function required(key: Environment): string {
  const value = envConfig.value(key);
  if (!value) {
    throw new Error(`Environment variable '${key}' must be set to copy a mailbox on the integration worker`);
  } else {
    return value;
  }
}

async function fetchPageOnWorker(connection: InboxImportConnection, query: InboxImportPageQuery): Promise<InboxImportPage> {
  const workerUrl = required(Environment.INTEGRATION_WORKER_URL);
  const sharedSecret = required(Environment.INTEGRATION_WORKER_SHARED_SECRET);
  const encryptionKey = required(Environment.INTEGRATION_WORKER_ENCRYPTION_KEY);
  const aws = envConfig.aws();
  const request: InboxImportPageWorkerRequest = {
    encryptedConnection: encryptRamblersUploadPayload<InboxImportConnection>(connection, encryptionKey),
    encryptedAwsCredentials: encryptRamblersUploadPayload<IntegrationWorkerAwsCredentials>({accessKeyId: aws.accessKeyId, secretAccessKey: aws.secretAccessKey}, encryptionKey),
    awsConfig: {bucket: aws.bucket, region: aws.region},
    query
  };
  const endpoint = `${stripTrailingSlash(workerUrl)}/api/integration-worker/inbox-import/page`;
  debugLog("-> page", query.folderPath, "afterUid:", query.afterUid, "retries:", query.retryUids.length);
  const response = await signedJsonPost(endpoint, sharedSecret, request, AbortSignal.timeout(PAGE_TIMEOUT_MS));
  if (!response.ok) {
    const body = await response.json().catch(() => null) as {error?: string; authenticationFailed?: boolean} | null;
    throw Object.assign(new Error(body?.error || `The integration worker could not read the old mailbox (status ${response.status})`), {authenticationFailed: !!body?.authenticationFailed});
  } else {
    return await response.json() as InboxImportPage;
  }
}

export async function fetchMailboxImportPage(connection: InboxImportConnection, query: InboxImportPageQuery): Promise<InboxImportPage> {
  if (integrationWorkerConfigured()) {
    return fetchPageOnWorker(connection, query);
  } else {
    return fetchImportPage(connection, query);
  }
}
