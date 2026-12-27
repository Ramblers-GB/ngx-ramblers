import { randomBytes } from "crypto";
import debug from "debug";
import { TimeoutError, withTimeout } from "es-toolkit";
import { envConfig } from "../env-config/env-config";
import { MongoConfig } from "../../../projects/ngx-ramblers/src/app/models/environment-config.model";
import { configuredEnvironments, findEnvironmentFromDatabase } from "../environments/environments-config";
import { dateTimeNow } from "../shared/dates";
import { AtlasClusterState } from "../../../projects/ngx-ramblers/src/app/models/atlas-cluster.model";
import { atlasRequest } from "./atlas-admin-api";
import { AtlasError, CreatedEnvironmentMongoUser, SiteDatabaseLoginRequest } from "./atlas-admin-api.model";
import { atlasAccessForCluster, atlasAccessInProject, managedClusterFor } from "./atlas-clusters";
import { createEnvironmentMongoUser, deleteEnvironmentMongoUser, ensureEnvironmentMongoUser, environmentDatabaseUserName, platformAtlasAccess, waitForMongoLogin } from "./mongo-database-user";

const debugLog = debug(envConfig.logNamespace("site-database-login"));
debugLog.enabled = true;

const TRIAL_DATABASE = "ngx-ramblers-login-check";
const TRIAL_LOGIN_LIFETIME_HOURS = 6;
const TRIAL_ATTEMPTS = 12;
const TRIAL_RETRY_MS = 4000;
const DEFAULT_CLUSTER_CHECK_LIMIT_MS = 45000;

const unfinishedSetups = new Set<string>();

export function setupStarted(environmentName: string): void {
  unfinishedSetups.add(environmentName);
}

export function setupFinished(environmentName: string): void {
  unfinishedSetups.delete(environmentName);
}

export async function loginOfUnfinishedSetup(environmentName: string, cluster: string, database: string): Promise<MongoConfig | null> {
  const mongo = unfinishedSetups.has(environmentName) ? (await findEnvironmentFromDatabase(environmentName))?.mongo : null;
  return mongo?.password && mongo.cluster === cluster && mongo.db === database ? mongo : null;
}

export async function provisionSiteDatabaseLogin(request: SiteDatabaseLoginRequest, onProgress: (message: string, ready: boolean) => void): Promise<CreatedEnvironmentMongoUser> {
  if (!request.existingSite) {
    await assertDatabaseLoginUnused(request.environmentName);
  }
  const atlas = await atlasAccessForCluster(request.cluster);
  const login = request.existingSite
    ? await ensureEnvironmentMongoUser(atlas, request.database, request.environmentName, request.storedPassword)
    : await createEnvironmentMongoUser(atlas, request.database, request.environmentName);
  await waitForMongoLogin(request.cluster, login, request.database, attempt => onProgress(attempt
    ? `Waiting for MongoDB Atlas to activate the database user ${login.username} (check ${attempt})`
    : `Database user ${login.username} is ready`, !attempt));
  return login;
}

async function assertDatabaseLoginUnused(environmentName: string): Promise<void> {
  const environments = (await configuredEnvironments()).environments || [];
  const username = environmentDatabaseUserName(environmentName);
  const owner = environments.find(environment => environment.environment === environmentName || environment.mongo?.username === username);
  if (owner) {
    throw new Error(`${owner.environment} already has a database login, and creating another would change its password. Choose a different environment name. If ${owner.environment} is an unfinished setup, resume it or remove it first.`);
  }
}

export async function assertSiteDatabaseLoginCanBeCreated(cluster: string, environmentName: string): Promise<void> {
  await assertDatabaseLoginUnused(environmentName);
  const atlas = await atlasAccessForCluster(cluster);
  if (!atlas.projectId || !atlas.publicKey || !atlas.privateKey) {
    throw new Error("MongoDB Atlas API access is not set up, so NGX cannot create a database login. Enter a username and password, or add the Atlas API keys.");
  }
}

export async function assertClusterAcceptsNewSiteLogins(host: string, provisioningProjectId?: string, limitMs = DEFAULT_CLUSTER_CHECK_LIMIT_MS): Promise<void> {
  try {
    await withTimeout(() => tryLoginOnCluster(host, provisioningProjectId), limitMs);
  } catch (error) {
    throw error instanceof TimeoutError
      ? new Error(`NGX could not connect to ${host} with a trial login within ${Math.round(limitMs / 1000)} seconds. Check that the cluster accepts connections from Fly, then try again. The default cluster was not changed.`)
      : error;
  }
}

async function tryLoginOnCluster(host: string, provisioningProjectId?: string): Promise<void> {
  const platform = await platformAtlasAccess();
  const cluster = await managedClusterFor(host, provisioningProjectId);
  if (!platform.publicKey || !platform.privateKey) {
    throw new Error("MongoDB Atlas API access is not set up, so NGX cannot check this cluster. Add the Atlas API keys, then try again. The default cluster was not changed.");
  } else if (!cluster?.projectId || !cluster.inProvisioningProject) {
    throw new Error(`Cluster ${host} is not in any MongoDB Atlas project this platform manages, so new sites could not be given a login on it. The default cluster was not changed.`);
  } else if (cluster.stateName === AtlasClusterState.PAUSED) {
    throw new Error(`Atlas has paused ${cluster.name}. Resume it before making it the default for new sites. The default cluster was not changed.`);
  } else if (cluster.stateName !== AtlasClusterState.IDLE) {
    throw new Error(`Atlas is still working on ${cluster.name}. Refresh this page and try again once it is ready. The default cluster was not changed.`);
  } else {
    const atlas = atlasAccessInProject(platform, cluster.projectId);
    const users = `/groups/${cluster.projectId}/databaseUsers`;
    const login = {username: `ngx_login_check_${randomBytes(6).toString("hex")}`, password: randomBytes(24).toString("base64url")};
    const created = await atlasRequest<AtlasError>(atlas, "POST", users, {
      databaseName: "admin",
      groupId: cluster.projectId,
      username: login.username,
      password: login.password,
      roles: [{databaseName: TRIAL_DATABASE, roleName: "readWrite"}],
      scopes: [{name: cluster.name, type: "CLUSTER"}],
      deleteAfterDate: dateTimeNow().plus({hours: TRIAL_LOGIN_LIFETIME_HOURS}).toISO()
    });
    if (created.status >= 300) {
      throw new Error(`MongoDB Atlas would not create a login on ${cluster.name} (${created.status}): ${created.body?.detail || created.body?.reason || "no detail given"}. The default cluster was not changed.`);
    } else {
      try {
        await waitForMongoLogin(host, login, TRIAL_DATABASE, attempt => debugLog("trial login on %s, attempt %d", cluster.name, attempt), TRIAL_RETRY_MS, 1, TRIAL_ATTEMPTS);
      } catch (error) {
        debugLog("trial login on %s failed: %s", cluster.name, error?.message || error);
        throw new Error(`NGX created a trial login on ${cluster.name} but could not connect with it. Check that the cluster accepts connections from Fly, then try again. The default cluster was not changed.`);
      } finally {
        await deleteEnvironmentMongoUser(atlas, login.username).catch(error => debugLog("trial login %s not removed: %s", login.username, error?.message || error));
      }
    }
  }
}
