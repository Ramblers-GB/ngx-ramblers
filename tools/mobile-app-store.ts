import { sign } from "node:crypto";
import { setInterval, setTimeout } from "node:timers/promises";
import debug from "debug";
import { dateTimeNow } from "../server/lib/shared/dates";
import { gitLogRecent } from "../server/lib/release-notes/commit-parser";
import { whatsNewFromCommitBodies } from "../server/lib/release-notes/content-generator";
import {
  AppleAppStoreState,
  AppleAppStoreVersion,
  AppleAppStoreVersionCreateResponse,
  AppleAppStoreVersionLocalizationResponse,
  AppleAppStoreVersionResponse,
  AppleBuildProcessingState,
  ApplePlatform,
  AppleReleaseBuild,
  AppleReleaseBuildResponse,
  AppleReleaseType,
  AppleRequestMethod,
  AppleReviewSubmissionResponse,
  AppleStoreReleaseConfiguration
} from "../projects/ngx-ramblers/src/app/models/mobile-release.model";

const logger = debug("ngx-ramblers:mobile:app-store");
logger.enabled = true;

function token(configuration: AppleStoreReleaseConfiguration): string {
  const issuedAt = Math.floor(dateTimeNow().toSeconds());
  const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const payload = `${encode({alg: "ES256", kid: configuration.keyId, typ: "JWT"})}.${encode({iss: configuration.issuerId, iat: issuedAt, exp: issuedAt + 600, aud: "appstoreconnect-v1"})}`;
  const signature = sign("sha256", Buffer.from(payload), {key: configuration.privateKey, dsaEncoding: "ieee-p1363"}).toString("base64url");
  return `${payload}.${signature}`;
}

function retryableStatus(status: number): boolean {
  return status === 429 || status >= 500;
}

const APPLE_UNREACHABLE = "App Store Connect could not be reached";

function retryableAppleError(error: unknown): boolean {
  return error instanceof Error && (/request failed \((429|5\d\d)\)/.test(error.message) || error.message.startsWith(APPLE_UNREACHABLE));
}

function safeToRepeat(method: AppleRequestMethod): boolean {
  return method === AppleRequestMethod.GET || method === AppleRequestMethod.PATCH;
}

async function fetchOrNetworkError(url: string, options: RequestInit): Promise<Response | Error> {
  try {
    return await fetch(url, options);
  } catch (error) {
    return error instanceof Error ? error : new Error(String(error));
  }
}

async function request(configuration: AppleStoreReleaseConfiguration, path: string, body: unknown = null, method = body ? AppleRequestMethod.POST : AppleRequestMethod.GET, acceptedStatuses: number[] = []): Promise<Response> {
  const progress = {attempt: 0};
  const maxAttempts = 4;
  const outcome: {response: Response | null; error: string | null} = {response: null, error: null};
  for (const wait of [0, 2000, 4000, 8000]) {
    progress.attempt += 1;
    if (wait > 0) {
      await setTimeout(wait);
    }
    const response = await fetchOrNetworkError(`https://api.appstoreconnect.apple.com/v1/${path}`, {
      method,
      headers: {Authorization: `Bearer ${token(configuration)}`, "Content-Type": "application/json"},
      body: body ? JSON.stringify(body) : null,
      signal: AbortSignal.timeout(30000)
    });
    if (response instanceof Error) {
      if (safeToRepeat(method) && progress.attempt < maxAttempts) {
        logger("App Store Connect %s %s did not respond; retrying %s/%s: %s", method, path, progress.attempt, maxAttempts, response.message);
      } else if (safeToRepeat(method)) {
        outcome.error = `${APPLE_UNREACHABLE} (${method} ${path}): ${response.message}`;
        break;
      } else {
        outcome.error = `App Store Connect did not respond to ${method} ${path}, so it may or may not have been applied. Check App Store Connect before rerunning the failed iOS job: ${response.message}`;
        break;
      }
    } else if (response.ok || acceptedStatuses.includes(response.status)) {
      outcome.response = response;
      break;
    } else {
      const bodyText = await response.text();
      if (response.status === 403 && bodyText.includes("FORBIDDEN.REQUIRED_AGREEMENTS_MISSING_OR_EXPIRED")) {
        outcome.error = "App Store Connect requires the Account Holder to accept or renew an agreement. Review https://appstoreconnect.apple.com/business, then rerun the failed iOS job.";
        break;
      } else if (retryableStatus(response.status) && progress.attempt < maxAttempts) {
        logger("App Store Connect %s returned %s; retrying %s/%s: %s", path, response.status, progress.attempt, maxAttempts, bodyText);
      } else {
        outcome.error = `App Store Connect request failed (${response.status}): ${bodyText}`;
        break;
      }
    }
  }
  if (outcome.response) {
    return outcome.response;
  } else {
    throw new Error(outcome.error);
  }
}

function versionEditable(state: AppleAppStoreState): boolean {
  return state === AppleAppStoreState.PREPARE_FOR_SUBMISSION
    || state === AppleAppStoreState.READY_FOR_REVIEW
    || state === AppleAppStoreState.REJECTED
    || state === AppleAppStoreState.DEVELOPER_REJECTED;
}

function versionAlreadyWithApple(state: AppleAppStoreState): boolean {
  return state === AppleAppStoreState.WAITING_FOR_REVIEW || state === AppleAppStoreState.IN_REVIEW;
}

function versionRank(versionString: string): number[] {
  return versionString.split(".").map(part => Number(part));
}

function compareVersionStrings(left: string, right: string): number {
  const leftParts = versionRank(left);
  const rightParts = versionRank(right);
  const length = Math.max(leftParts.length, rightParts.length);
  const ranks = Array.from({length}, (_, index) => (leftParts[index] || 0) - (rightParts[index] || 0));
  return ranks.find(rank => rank !== 0) || 0;
}

function bumpVersionString(versionString: string): string {
  const parts = versionString.split(".");
  const last = Number(parts[parts.length - 1]);
  if (!Number.isFinite(last)) {
    throw new Error(`Cannot increase App Store version ${versionString}`);
  } else {
    return [...parts.slice(0, -1), String(last + 1)].join(".");
  }
}

function listedAppStoreVersionsPath(configuration: AppleStoreReleaseConfiguration, extras: Record<string, string> = {}): string {
  const filters = new URLSearchParams({
    "filter[platform]": ApplePlatform.IOS,
    ...extras
  });
  return `apps/${configuration.appId}/appStoreVersions?${filters}`;
}

export async function resolveStoreVersion(configuration: AppleStoreReleaseConfiguration): Promise<string> {
  const listed: AppleAppStoreVersionResponse = await (await request(configuration, listedAppStoreVersionsPath(configuration, {limit: "50"}))).json();
  const withApple = listed.data.find(candidate => versionAlreadyWithApple(candidate.attributes.appStoreState));
  const editable = listed.data
    .filter(candidate => versionEditable(candidate.attributes.appStoreState))
    .sort((left, right) => compareVersionStrings(right.attributes.versionString, left.attributes.versionString));
  const highest = listed.data
    .slice()
    .sort((left, right) => compareVersionStrings(right.attributes.versionString, left.attributes.versionString))[0];
  if (withApple) {
    return withApple.attributes.versionString;
  } else if (editable[0]) {
    return editable[0].attributes.versionString;
  } else if (highest && highest.attributes.appStoreState === AppleAppStoreState.READY_FOR_SALE) {
    return bumpVersionString(highest.attributes.versionString);
  } else {
    return configuration.versionString;
  }
}

async function storeVersion(configuration: AppleStoreReleaseConfiguration): Promise<AppleAppStoreVersion> {
  const listed: AppleAppStoreVersionResponse = await (await request(configuration, listedAppStoreVersionsPath(configuration, {
    "filter[versionString]": configuration.versionString
  }))).json();
  const existing = listed.data.find(candidate => candidate.attributes.versionString === configuration.versionString);
  if (existing) {
    return existing;
  } else {
    const created: AppleAppStoreVersionCreateResponse = await (await request(configuration, "appStoreVersions", {
      data: {
        type: "appStoreVersions",
        attributes: {platform: ApplePlatform.IOS, versionString: configuration.versionString, releaseType: AppleReleaseType.AFTER_APPROVAL},
        relationships: {app: {data: {type: "apps", id: configuration.appId}}}
      }
    })).json();
    return created.data;
  }
}

const APP_STORE_WHATS_NEW_FALLBACK = "Walking app updates from the latest NGX Ramblers website release.";
const MEMBER_STORE_COMMIT_TYPES = new Set(["feat", "fix", "perf"]);

function storeWhatsNew(configuration: AppleStoreReleaseConfiguration): string {
  if (configuration.whatsNew) {
    return configuration.whatsNew;
  } else {
    const commits = gitLogRecent(40, process.env.SOURCE_SHA || "HEAD")
      .filter(commit => MEMBER_STORE_COMMIT_TYPES.has(commit.type));
    return whatsNewFromCommitBodies(commits.map(commit => commit.body)) || APP_STORE_WHATS_NEW_FALLBACK;
  }
}

async function attachBuild(configuration: AppleStoreReleaseConfiguration, version: AppleAppStoreVersion, build: AppleReleaseBuild): Promise<void> {
  await request(configuration, `appStoreVersions/${version.id}/relationships/build`, {
    data: {type: "builds", id: build.id}
  }, AppleRequestMethod.PATCH);
  await request(configuration, `appStoreVersions/${version.id}`, {
    data: {type: "appStoreVersions", id: version.id, attributes: {releaseType: AppleReleaseType.AFTER_APPROVAL}}
  }, AppleRequestMethod.PATCH);
}

async function fillWhatsNew(configuration: AppleStoreReleaseConfiguration, version: AppleAppStoreVersion): Promise<void> {
  const listed: AppleAppStoreVersionLocalizationResponse = await (await request(configuration, `appStoreVersions/${version.id}/appStoreVersionLocalizations`)).json();
  const localization = listed.data[0];
  if (!localization) {
    throw new Error(`App Store version ${configuration.versionString} has no localisation to hold What's New.`);
  } else {
    await request(configuration, `appStoreVersionLocalizations/${localization.id}`, {
      data: {
        type: "appStoreVersionLocalizations",
        id: localization.id,
        attributes: {whatsNew: storeWhatsNew(configuration)}
      }
    }, AppleRequestMethod.PATCH);
  }
}

async function submitForReview(configuration: AppleStoreReleaseConfiguration, version: AppleAppStoreVersion): Promise<void> {
  const created: AppleReviewSubmissionResponse = await (await request(configuration, "reviewSubmissions", {
    data: {
      type: "reviewSubmissions",
      attributes: {platform: ApplePlatform.IOS},
      relationships: {app: {data: {type: "apps", id: configuration.appId}}}
    }
  })).json();
  await request(configuration, "reviewSubmissionItems", {
    data: {
      type: "reviewSubmissionItems",
      relationships: {
        reviewSubmission: {data: {type: "reviewSubmissions", id: created.data.id}},
        appStoreVersion: {data: {type: "appStoreVersions", id: version.id}}
      }
    }
  });
  await request(configuration, `reviewSubmissions/${created.data.id}`, {
    data: {type: "reviewSubmissions", id: created.data.id, attributes: {submitted: true}}
  }, AppleRequestMethod.PATCH);
  logger("Submitted App Store version %s (build %s) for Apple review; it will release after approval", configuration.versionString, configuration.buildNumber);
}

async function submitValidatedBuild(configuration: AppleStoreReleaseConfiguration, build: AppleReleaseBuild): Promise<void> {
  const version = await storeVersion(configuration);
  const state = version.attributes.appStoreState;
  if (state === AppleAppStoreState.READY_FOR_SALE) {
    throw new Error(`App Store version ${configuration.versionString} is already for sale. Increase MARKETING_VERSION and versionName, then push again.`);
  } else if (versionAlreadyWithApple(state)) {
    logger("App Store version %s is already %s; leaving Apple to finish review", configuration.versionString, state);
  } else if (versionEditable(state)) {
    await attachBuild(configuration, version, build);
    await fillWhatsNew(configuration, version);
    await submitForReview(configuration, version);
  } else {
    throw new Error(`App Store version ${configuration.versionString} is ${state} and cannot be submitted.`);
  }
}

export async function submitProcessedBuild(configuration: AppleStoreReleaseConfiguration): Promise<boolean> {
  const filters = new URLSearchParams({"filter[app]": configuration.appId, "filter[version]": configuration.buildNumber, limit: "2"});
  const response = await request(configuration, `builds?${filters}`);
  const builds: AppleReleaseBuildResponse = await response.json();
  const build = builds.data.find(candidate => candidate.attributes.version === configuration.buildNumber);
  const state = build?.attributes.processingState;
  const submitted = {value: false};
  if (state === AppleBuildProcessingState.FAILED || state === AppleBuildProcessingState.INVALID) {
    throw new Error(`Apple rejected native build ${configuration.buildNumber}: ${state}`);
  } else if (state === AppleBuildProcessingState.VALID) {
    await submitValidatedBuild(configuration, build);
    submitted.value = true;
  } else {
    logger("Waiting for Apple to validate build %s", configuration.buildNumber);
  }
  return submitted.value;
}

async function submitUntilDeadline(configuration: AppleStoreReleaseConfiguration, deadline: number): Promise<boolean> {
  const submitted = {value: false};
  try {
    submitted.value = await submitProcessedBuild(configuration);
  } catch (error) {
    if (retryableAppleError(error) && dateTimeNow().toMillis() < deadline) {
      logger("App Store submission hit a transient Apple error; will retry: %s", error instanceof Error ? error.message : error);
    } else {
      throw error;
    }
  }
  return submitted.value;
}

function configurationFromEnv(): AppleStoreReleaseConfiguration {
  const configuration: AppleStoreReleaseConfiguration = {
    appId: process.env.APP_STORE_CONNECT_APP_ID,
    buildNumber: process.env.MOBILE_BUILD_NUMBER,
    versionString: process.env.MOBILE_STORE_VERSION,
    whatsNew: process.env.MOBILE_STORE_WHATS_NEW,
    keyId: process.env.APP_STORE_CONNECT_KEY_ID,
    issuerId: process.env.APP_STORE_CONNECT_ISSUER_ID,
    privateKey: process.env.APP_STORE_CONNECT_PRIVATE_KEY
  };
  if ([configuration.appId, configuration.versionString, configuration.keyId, configuration.issuerId, configuration.privateKey].some(value => !value)) {
    throw new Error("App Store Connect API credentials, app ID and store version are required.");
  } else {
    return configuration;
  }
}

async function main(): Promise<void> {
  const configuration = configurationFromEnv();
  if (process.argv.includes("--resolve-version")) {
    process.stdout.write(`${await resolveStoreVersion(configuration)}\n`);
  } else if (!configuration.buildNumber) {
    throw new Error("App Store Connect API credentials, app ID, store version and build number are required.");
  } else {
    const deadline = dateTimeNow().plus({minutes: 30}).toMillis();
    const submitted = {value: false};
    submitted.value = await submitUntilDeadline(configuration, deadline);
    if (!submitted.value) {
      for await (const tick of setInterval(15000)) {
        if (dateTimeNow().toMillis() >= deadline) {
          throw new Error("Apple processing did not complete within 30 minutes. The upload is retained; check its processing status before retrying.");
        } else if (await submitUntilDeadline(configuration, deadline)) {
          break;
        }
      }
    }
  }
}

if (require.main === module) {
  main().catch(error => {
    logger("App Store submission failed: %s", error.message);
    process.exitCode = 1;
  });
}
