import { S3 } from "@aws-sdk/client-s3";
import { createHash, Hash } from "crypto";
import debug from "debug";
import { chunk } from "es-toolkit";
import { envConfig } from "../env-config/env-config";
import { StoredFileCheck, StoredFiles } from "../models/legacy-site-crawl.model";

const debugLog = debug(envConfig.logNamespace("stored-file-fingerprints"));
debugLog.enabled = true;

export const MAX_FINGERPRINT_BYTES = 25 * 1024 * 1024;

export function etagFingerprint(etag: string | undefined): string | null {
  const value = (etag || "").replace(/"/g, "").toLowerCase();
  return /^[a-f0-9]{32}$/.test(value) ? value : null;
}

export function multipartEtag(etag: string | undefined): boolean {
  return /^[a-f0-9]{32}-\d+$/.test((etag || "").replace(/"/g, "").toLowerCase());
}

export function contentFingerprint(content: Uint8Array): string {
  return createHash("md5").update(content).digest("hex");
}

export function emptyStoredFiles(): StoredFiles {
  return {fingerprints: new Map<string, string>(), largeFileSizes: new Set<number>()};
}

export function storedFilesFrom(objects: { Key?: string; ETag?: string; Size?: number }[], found: StoredFiles): StoredFiles {
  objects.filter(object => object.Key).forEach(object => {
    const fingerprint = etagFingerprint(object.ETag);
    if (fingerprint && !found.fingerprints.has(fingerprint)) {
      found.fingerprints.set(fingerprint, object.Key);
    } else if (!fingerprint && multipartEtag(object.ETag) && object.Size) {
      found.largeFileSizes.add(object.Size);
    }
  });
  return found;
}

async function listFrom(s3: S3, bucket: string, continuationToken: string | undefined, found: StoredFiles): Promise<StoredFiles> {
  const page = await s3.listObjectsV2({Bucket: bucket, ContinuationToken: continuationToken, MaxKeys: 1000});
  storedFilesFrom(page.Contents || [], found);
  return page.IsTruncated && page.NextContinuationToken ? listFrom(s3, bucket, page.NextContinuationToken, found) : found;
}

export async function storedFiles(): Promise<StoredFiles> {
  const aws = envConfig.aws();
  const s3 = new S3({region: aws.region, credentials: {accessKeyId: aws.accessKeyId, secretAccessKey: aws.secretAccessKey}});
  const found = await listFrom(s3, aws.bucket, undefined, emptyStoredFiles());
  debugLog(`read ${found.fingerprints.size} stored file fingerprints and ${found.largeFileSizes.size} large file sizes from ${aws.bucket}`);
  return found;
}

async function hashFrom(reader: ReadableStreamDefaultReader<Uint8Array>, hash: Hash, total: number, maxBytes: number): Promise<string | null> {
  const {done, value} = await reader.read();
  const received = total + (value?.length || 0);
  if (done) {
    return hash.digest("hex");
  } else if (received > maxBytes) {
    await reader.cancel();
    return null;
  } else {
    hash.update(value);
    return hashFrom(reader, hash, received, maxBytes);
  }
}

export async function streamFingerprint(body: ReadableStream<Uint8Array> | null, maxBytes: number = MAX_FINGERPRINT_BYTES): Promise<string | null> {
  return body ? hashFrom(body.getReader(), createHash("md5"), 0, maxBytes) : null;
}

export async function responseAlreadyStored(response: Response, stored: StoredFiles, maxBytes: number = MAX_FINGERPRINT_BYTES): Promise<boolean> {
  const size = Number(response.headers.get("content-length")) || 0;
  if (!response.ok) {
    await response.body?.cancel();
    return false;
  } else if (size > 0 && stored.largeFileSizes.has(size)) {
    await response.body?.cancel();
    return true;
  } else if (size > maxBytes) {
    await response.body?.cancel();
    return false;
  } else {
    const fingerprint = await streamFingerprint(response.body, maxBytes);
    return !!fingerprint && stored.fingerprints.has(fingerprint);
  }
}

export function storedFileCheckFor(stored: StoredFiles, fetcher: typeof fetch = fetch): StoredFileCheck {
  return async (url: string) => {
    try {
      return await responseAlreadyStored(await fetcher(url, {redirect: "follow", signal: AbortSignal.timeout(30000)}), stored);
    } catch (error) {
      debugLog("could not check", url, (error as Error).message);
      return false;
    }
  };
}

export async function storedFileCheck(): Promise<StoredFileCheck> {
  try {
    return storedFileCheckFor(await storedFiles());
  } catch (error) {
    debugLog("could not read stored file fingerprints:", (error as Error).message);
    return async () => false;
  }
}

export async function urlsAlreadyStored(urls: string[], isStored: StoredFileCheck): Promise<Set<string>> {
  const checked = await chunk(urls, 6).reduce<Promise<string[]>>(async (previous, batch) => {
    const done = await previous;
    const results = await Promise.all(batch.map(async url => (await isStored(url)) ? url : null));
    return [...done, ...results.filter(url => !!url)];
  }, Promise.resolve([]));
  return new Set(checked);
}
