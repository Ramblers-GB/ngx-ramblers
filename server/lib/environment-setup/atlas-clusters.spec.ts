import expect from "expect";
import sinon from "sinon";
import { afterEach, describe, it } from "mocha";
import { AtlasAlertStatus, AtlasClusterTier, clusterAcceptsMigratedSite, connectionsNearLimit, clusterCanBeDeleted, clusterCapacity, clusterFullness, ClusterFullnessLevel, flexMonthlyDollars, nextSharedSitesClusterName } from "../../../projects/ngx-ramblers/src/app/models/atlas-cluster.model";
import { AwsRegion } from "../../../projects/ngx-ramblers/src/app/models/environment-config.model";
import { assertClusterHasCapacityForNewEnvironment, atlasClusterView, atlasAccessForClusterHost, atlasAccessInProject, atlasClusterCreateBody, atlasFlexClusterCreateBody, clusterHostFromSrv, connectionsFromMeasurements, inBatches, recentClusterAlerts, usageFromDatabaseStats, createAtlasCluster, deleteAtlasCluster, loadFromMeasurements, processesForCluster, registrationMongoCluster, resumeAtlasCluster, atlasAccessForCluster } from "./atlas-clusters";
import * as environmentsConfig from "../environments/environments-config";
import * as registrationStore from "../site-registration/registration-store";
import * as mongoDatabaseUser from "./mongo-database-user";
import * as ghostDatabases from "./atlas-ghost-databases";

describe("atlas-clusters", () => {
  const sandbox = sinon.createSandbox();

  afterEach(() => sandbox.restore());

  const ATLAS = "https://cloud.mongodb.com/api/atlas/v2/groups/project-1";

  function stubAtlas(responses: Record<string, {status: number; body: unknown}>) {
    sandbox.stub(environmentsConfig, "configuredEnvironments").resolves({environments: []});
    sandbox.stub(registrationStore, "registrationSettings").resolves({sourceEnvironmentName: "template"} as never);
    sandbox.stub(mongoDatabaseUser, "platformAtlasAccess").resolves({projectId: "project-1", publicKey: "public-key", privateKey: "private-key"});
    sandbox.stub(ghostDatabases, "atlasGhostDatabases").resolves([]);
sandbox.stub(ghostDatabases, "atlasLeftoverLogins").resolves([]);
    const fetchStub = sandbox.stub(globalThis, "fetch");
    fetchStub.callsFake(async (input: string | URL | Request, init?: RequestInit) => {
      const url = String(input);
      const headers = (init?.headers || {}) as Record<string, string>;
      const key = `${init?.method} ${url.replace(ATLAS, "").replace(/\?.*$/, "")}`;
      const response = responses[key];
      if (!headers.Authorization) {
        return new Response("{}", {status: 401, headers: {"www-authenticate": "Digest realm=\"Atlas\", nonce=\"nonce\", qop=\"auth\""}});
      } else if (response) {
        return new Response(JSON.stringify(response.body), {status: response.status});
      } else {
        return new Response(JSON.stringify({detail: `unexpected ${key}`}), {status: 500});
      }
    });
    return fetchStub;
  }

  function authorisedCall(fetchStub: sinon.SinonStub, method: string, path: string): RequestInit {
    const call = fetchStub.getCalls().find(candidate => {
      const init = candidate.args[1] as RequestInit;
      return init?.method === method && String(candidate.args[0]).replace(/\?.*$/, "") === `${ATLAS}${path}` && !!(init.headers as Record<string, string>).Authorization;
    });
    return call?.args[1] as RequestInit;
  }

  [AtlasClusterTier.M0, AtlasClusterTier.M20].forEach(tier => {
    it(`creates and lists a ${tier} cluster using the API version that supports regionConfigs`, async () => {
      const cluster = {
        name: "group-sites",
        stateName: "CREATING",
        connectionStrings: {standardSrv: "mongodb+srv://group-sites.abc123.mongodb.net"},
        replicationSpecs: [{regionConfigs: [{electableSpecs: {instanceSize: tier}, regionName: "EU_WEST_2"}]}]
      };
      const fetchStub = stubAtlas({
        "POST /clusters": {status: 201, body: cluster},
        "GET /clusters": {status: 200, body: {results: [cluster]}},
        "GET /flexClusters": {status: 200, body: {results: []}},
        "GET /accessList": {status: 200, body: {results: []}}
      });

      const result = await createAtlasCluster({name: "group-sites", tier, region: AwsRegion.EU_WEST_1, allowAllNetworkAccess: false});

      const created = authorisedCall(fetchStub, "POST", "/clusters");
      expect(created.headers).toMatchObject({Accept: "application/vnd.atlas.2023-02-01+json", "Content-Type": "application/json"});
      expect((created.headers as Record<string, string>).Authorization).toContain("Digest username=\"public-key\"");
      expect(JSON.parse(created.body as string).replicationSpecs[0].regionConfigs[0].electableSpecs.instanceSize).toBe(tier);
      expect((authorisedCall(fetchStub, "GET", "/clusters").headers as Record<string, string>).Accept).toBe("application/vnd.atlas.2023-02-01+json");
      expect((authorisedCall(fetchStub, "GET", "/accessList").headers as Record<string, string>).Accept).toBe("application/vnd.atlas.2023-01-01+json");
      expect(result.cluster).toMatchObject({name: "group-sites", host: "group-sites.abc123", instanceSize: tier, stateName: "CREATING"});
    });
  });

  it("creates a Flex cluster through the Flex API and lists it with the dedicated clusters", async () => {
    const flex = {
      name: "group-sites-flex",
      stateName: "CREATING",
      connectionStrings: {standardSrv: "mongodb+srv://group-sites-flex.def456.mongodb.net"},
      providerSettings: {backingProviderName: "AWS", providerName: "FLEX", regionName: "EU_WEST_1"}
    };
    const dedicated = {
      name: "group-sites",
      stateName: "IDLE",
      connectionStrings: {standardSrv: "mongodb+srv://group-sites.abc123.mongodb.net"},
      replicationSpecs: [{regionConfigs: [{electableSpecs: {instanceSize: "M0"}, regionName: "EU_WEST_1"}]}]
    };
    const fetchStub = stubAtlas({
      "POST /flexClusters": {status: 201, body: flex},
      "GET /clusters": {status: 200, body: {results: [dedicated]}},
      "GET /flexClusters": {status: 200, body: {results: [flex]}},
      "GET /accessList": {status: 200, body: {results: []}}
    });

    const result = await createAtlasCluster({name: "group-sites-flex", tier: AtlasClusterTier.FLEX, region: AwsRegion.EU_WEST_1, allowAllNetworkAccess: false});

    const created = authorisedCall(fetchStub, "POST", "/flexClusters");
    expect((created.headers as Record<string, string>).Accept).toBe("application/vnd.atlas.2024-11-13+json");
    expect(JSON.parse(created.body as string)).toEqual(atlasFlexClusterCreateBody("group-sites-flex", AwsRegion.EU_WEST_1));
    expect(authorisedCall(fetchStub, "POST", "/clusters")).toBeUndefined();
    expect(result.cluster).toMatchObject({name: "group-sites-flex", host: "group-sites-flex.def456", instanceSize: AtlasClusterTier.FLEX, region: AwsRegion.EU_WEST_1, stateName: "CREATING"});
    expect(result.message).toContain("still building");
  });

  it("refuses a Flex cluster in London", async () => {
    stubAtlas({});
    await expect(createAtlasCluster({name: "group-sites-flex", tier: AtlasClusterTier.FLEX, region: AwsRegion.EU_WEST_2, allowAllNetworkAccess: false}))
      .rejects.toThrow("Atlas does not offer Flex in AWS London");
  });

  it("builds a Flex cluster in Ireland on AWS", () => {
    expect(atlasFlexClusterCreateBody("group-sites-flex", AwsRegion.EU_WEST_1)).toEqual({
      name: "group-sites-flex",
      providerSettings: {backingProviderName: "AWS", regionName: "EU_WEST_1"},
      terminationProtectionEnabled: false
    });
  });

  const emptyFlex = {
    name: "ngx-shared-sites-09",
    stateName: "IDLE",
    connectionStrings: {standardSrv: "mongodb+srv://ngx-shared-sites-09.xyz789.mongodb.net"},
    providerSettings: {backingProviderName: "AWS", providerName: "FLEX", regionName: "EU_WEST_1"}
  };

  it("explains when Atlas no longer lists the cluster", async () => {
    stubAtlas({
      "GET /clusters": {status: 200, body: {results: []}},
      "GET /flexClusters": {status: 200, body: {results: []}},
      "GET /accessList": {status: 200, body: {results: []}}
    });

    await expect(deleteAtlasCluster({projectId: "project-1", name: "ngx-flex"})).rejects.toThrow("Atlas no longer lists cluster ngx-flex");
  });

  it("does not delete a same-named cluster in a different Atlas project", async () => {
    const fetchStub = stubAtlas({
      "GET /clusters": {status: 200, body: {results: []}},
      "GET /flexClusters": {status: 200, body: {results: [emptyFlex]}},
      "GET /accessList": {status: 200, body: {results: []}},
      "DELETE /flexClusters/ngx-shared-sites-09": {status: 202, body: {}}
    });

    await expect(deleteAtlasCluster({projectId: "project-2", name: "ngx-shared-sites-09"})).rejects.toThrow("Atlas no longer lists cluster ngx-shared-sites-09");
    expect(fetchStub.getCalls().some(call => (call.args[1] as RequestInit)?.method === "DELETE")).toBe(false);
  });

  it("deletes an empty Flex cluster through the Flex API", async () => {
    const fetchStub = stubAtlas({
      "GET /clusters": {status: 200, body: {results: []}},
      "GET /flexClusters": {status: 200, body: {results: [emptyFlex]}},
      "GET /accessList": {status: 200, body: {results: []}},
      "DELETE /flexClusters/ngx-shared-sites-09": {status: 202, body: {}}
    });

    const result = await deleteAtlasCluster({projectId: "project-1", name: "ngx-shared-sites-09"});

    expect((authorisedCall(fetchStub, "DELETE", "/flexClusters/ngx-shared-sites-09").headers as Record<string, string>).Accept).toBe("application/vnd.atlas.2024-11-13+json");
    expect(result.message).toContain("ngx-shared-sites-09");
  });

  it("refuses to delete a cluster that still holds a site", async () => {
    const fetchStub = stubAtlas({
      "GET /clusters": {status: 200, body: {results: []}},
      "GET /flexClusters": {status: 200, body: {results: [emptyFlex]}},
      "GET /accessList": {status: 200, body: {results: []}}
    });
    (environmentsConfig.configuredEnvironments as sinon.SinonStub).resolves({environments: [{environment: "hillside", mongo: {cluster: "ngx-shared-sites-09.xyz789", db: "ngx-ramblers-hillside"}}]} as never);

    await expect(deleteAtlasCluster({projectId: "project-1", name: "ngx-shared-sites-09"})).rejects.toThrow("still holds hillside");
    expect(fetchStub.getCalls().some(call => (call.args[1] as RequestInit)?.method === "DELETE")).toBe(false);
  });

  it("refuses to delete a cluster a site still connects to through its stored MONGODB_URI", async () => {
    const fetchStub = stubAtlas({
      "GET /clusters": {status: 200, body: {results: []}},
      "GET /flexClusters": {status: 200, body: {results: [emptyFlex]}},
      "GET /accessList": {status: 200, body: {results: []}}
    });
    (environmentsConfig.configuredEnvironments as sinon.SinonStub).resolves({environments: [{environment: "hillside", mongo: {cluster: "older.def456", db: "ngx-ramblers-hillside"}, secrets: {MONGODB_URI: "\"mongodb+srv://hillside:secret@ngx-shared-sites-09.xyz789.mongodb.net/ngx-ramblers-hillside\""}}]} as never);

    await expect(deleteAtlasCluster({projectId: "project-1", name: "ngx-shared-sites-09"})).rejects.toThrow("hillside still connects to ngx-shared-sites-09");
    expect(fetchStub.getCalls().some(call => (call.args[1] as RequestInit)?.method === "DELETE")).toBe(false);
  });

  it("refuses to delete a cluster while any stored MONGODB_URI cannot be read", async () => {
    const fetchStub = stubAtlas({
      "GET /clusters": {status: 200, body: {results: []}},
      "GET /flexClusters": {status: 200, body: {results: [emptyFlex]}},
      "GET /accessList": {status: 200, body: {results: []}}
    });
    (environmentsConfig.configuredEnvironments as sinon.SinonStub).resolves({environments: [{environment: "hillside", mongo: {cluster: "older.def456", db: "ngx-ramblers-hillside"}, secrets: {MONGODB_URI: "not a connection string"}}]} as never);

    await expect(deleteAtlasCluster({projectId: "project-1", name: "ngx-shared-sites-09"})).rejects.toThrow("cannot be read");
    expect(fetchStub.getCalls().some(call => (call.args[1] as RequestInit)?.method === "DELETE")).toBe(false);
  });

  const freeCluster = {
    name: "ngx-shared-sites-08",
    stateName: "IDLE",
    paused: false,
    connectionStrings: {standardSrv: "mongodb+srv://ngx-shared-sites-08.uvw456.mongodb.net"},
    replicationSpecs: [{regionConfigs: [{electableSpecs: {instanceSize: "M0"}, regionName: "EU_WEST_1"}]}]
  };

  function stubDefaultCluster(cluster: object) {
    stubAtlas({
      "GET /clusters": {status: 200, body: {results: [cluster]}},
      "GET /flexClusters": {status: 200, body: {results: []}},
      "GET /accessList": {status: 200, body: {results: []}}
    });
    (environmentsConfig.configuredEnvironments as sinon.SinonStub).resolves({environments: [], atlas: {defaultCluster: "ngx-shared-sites-08.uvw456"}} as never);
  }

  it("shows a cluster Atlas has paused as paused, though Atlas still calls it idle, and blocks new sites on it", async () => {
    stubDefaultCluster({...freeCluster, paused: true});

    const view = await atlasClusterView();

    expect(view.clusters[0]).toMatchObject({stateName: "PAUSED", canAddEnvironment: false});
    expect(clusterAcceptsMigratedSite(view.clusters[0], "project-1")).toBe(false);
    expect(view.registrationBlocked).toBe(true);
    expect(view.registrationBlockReason).toContain("paused ngx-shared-sites-08");
    await expect(assertClusterHasCapacityForNewEnvironment("ngx-shared-sites-08.uvw456")).rejects.toThrow("Atlas has paused ngx-shared-sites-08. Resume it before adding a site.");
  });

  function stubOtherProjectCluster(paused: boolean, resumeResponse?: {status: number; body: unknown}) {
    const otherProject = "https://cloud.mongodb.com/api/atlas/v2/groups/project-8";
    const fetchStub = stubAtlas({
      "GET /clusters": {status: 200, body: {results: []}},
      "GET /flexClusters": {status: 200, body: {results: []}},
      [`GET ${otherProject}/clusters`]: {status: 200, body: {results: [{...freeCluster, groupId: "project-8", paused}]}},
      [`GET ${otherProject}/flexClusters`]: {status: 200, body: {results: []}},
      ...(resumeResponse ? {[`PATCH ${otherProject}/clusters/ngx-shared-sites-08`]: resumeResponse} : {})
    });
    (environmentsConfig.configuredEnvironments as sinon.SinonStub).resolves({environments: [], atlas: {managedProjects: [{projectId: "project-8"}]}} as never);
    return fetchStub;
  }

  function resumeCalls(fetchStub: sinon.SinonStub): RequestInit[] {
    return fetchStub.getCalls().map(call => call.args[1] as RequestInit).filter(init => init?.method === "PATCH" && !!(init.headers as Record<string, string>).Authorization);
  }

  it("asks Atlas to resume a paused cluster in the project the cluster belongs to", async () => {
    const fetchStub = stubOtherProjectCluster(true, {status: 200, body: {}});

    const result = await resumeAtlasCluster({projectId: "project-8", name: "ngx-shared-sites-08"});

    expect(resumeCalls(fetchStub).map(init => JSON.parse(init.body as string))).toEqual([{paused: false}]);
    expect(result.message).toContain("accepted the request to resume ngx-shared-sites-08");
  });

  it("passes on Atlas's reason when it will not resume the cluster", async () => {
    stubOtherProjectCluster(true, {status: 400, body: {errorCode: "NOT_ALLOWED", detail: "Free clusters cannot be changed."}});

    await expect(resumeAtlasCluster({projectId: "project-8", name: "ngx-shared-sites-08"})).rejects.toThrow("MongoDB Atlas would not resume the cluster (400 NOT_ALLOWED): Free clusters cannot be changed.");
  });

  it("does not send a resume request for a running or unknown cluster", async () => {
    const fetchStub = stubOtherProjectCluster(false);

    expect((await resumeAtlasCluster({projectId: "project-8", name: "ngx-shared-sites-08"})).message).toContain("is not paused");
    await expect(resumeAtlasCluster({projectId: "project-1", name: "ngx-shared-sites-08"})).rejects.toThrow("Atlas did not list cluster ngx-shared-sites-08");
    expect(resumeCalls(fetchStub)).toEqual([]);
  });

  it("uses the project a cluster belongs to for its database logins", async () => {
    stubOtherProjectCluster(false);

    expect((await atlasAccessForCluster("ngx-shared-sites-08.uvw456")).projectId).toBe("project-8");
  });

  it("says Atlas could not be read, not that the cluster is unmanaged, when a project does not answer", async () => {
    stubAtlas({
      "GET /clusters": {status: 503, body: {}},
      "GET /flexClusters": {status: 503, body: {}}
    });

    await expect(atlasAccessForCluster("ngx-shared-sites-08.uvw456")).rejects.toThrow("MongoDB Atlas could not be read");
  });

  it("allows a new site on the same cluster once it is running", async () => {
    stubDefaultCluster(freeCluster);

    const view = await atlasClusterView();

    expect(view.clusters[0]).toMatchObject({stateName: "IDLE", canAddEnvironment: true});
    expect(view.registrationBlocked).toBe(false);
    await expect(assertClusterHasCapacityForNewEnvironment("ngx-shared-sites-08.uvw456")).resolves.toBeUndefined();
  });

  it("offers a migration target only in the main project, where sites already are, or on a new ngx-shared-sites cluster", () => {
    const row = {name: "x", host: "x.abc", projectId: "project-1", instanceSize: AtlasClusterTier.FLEX, region: "", stateName: "IDLE", inProvisioningProject: true, isDefault: false, environmentCount: 0, collectionCount: 0, indexCount: 0, databaseCount: 0, canAddEnvironment: true, limitHeadline: ""} as never;
    expect(clusterAcceptsMigratedSite(row, "project-1")).toBe(true);
    expect(clusterAcceptsMigratedSite({...(row as object), projectId: "mock-project"} as never, "project-1")).toBe(false);
    expect(clusterAcceptsMigratedSite({...(row as object), projectId: "kent-project", environmentCount: 1} as never, "project-1")).toBe(true);
    expect(clusterAcceptsMigratedSite({...(row as object), name: "ngx-shared-sites-04", projectId: "new-project"} as never, "project-1")).toBe(true);
    expect(clusterAcceptsMigratedSite({...(row as object), name: "salesforce-mock", projectId: "mock-project"} as never, "project-1")).toBe(false);
    expect(clusterCanBeDeleted(row, "project-1")).toBe(true);
    expect(clusterCanBeDeleted({...(row as object), projectId: "kent-project"} as never, "project-1")).toBe(true);
    expect(clusterCanBeDeleted({...(row as object), environmentCount: 1} as never, "project-1")).toBe(false);
  });

  it("reports how full a Flex cluster is by collections and storage", () => {
    const row = {name: "x", host: "x.abc", projectId: "project-1", instanceSize: AtlasClusterTier.FLEX, region: "", stateName: "IDLE", inProvisioningProject: true, isDefault: false, environmentCount: 3, collectionCount: 400, indexCount: 900, databaseCount: 3, dataSizeBytes: 1024 * 1024 * 1024, canAddEnvironment: true, limitHeadline: ""} as never;
    const fullness = clusterFullness(row);
    expect(fullness.collections).toEqual({percent: 80, level: ClusterFullnessLevel.FILLING, label: "400 of 500 collections"});
    expect(fullness.storage).toEqual({percent: 20, level: ClusterFullnessLevel.OK, label: "1.0 GB of 5.0 GB storage"});
  });

  it("warns about storage once a third of a free cluster is left, as MongoDB does", () => {
    const row = {name: "x", host: "x.abc", projectId: "project-1", instanceSize: AtlasClusterTier.M0, region: "", stateName: "IDLE", inProvisioningProject: true, isDefault: false, environmentCount: 5, collectionCount: 171, indexCount: 0, databaseCount: 5, dataSizeBytes: 340 * 1024 * 1024, canAddEnvironment: true, limitHeadline: ""} as never;
    expect(clusterFullness(row).storage).toEqual({percent: 66, level: ClusterFullnessLevel.FILLING, label: "340 MB of 512 MB storage"});
  });

  it("reports a dedicated cluster by collections and indexes with no storage limit", () => {
    const row = {name: "x", host: "x.abc", projectId: "project-1", instanceSize: AtlasClusterTier.M10, region: "", stateName: "IDLE", inProvisioningProject: true, isDefault: false, environmentCount: 3, collectionCount: 1000, indexCount: 3500, databaseCount: 3, dataSizeBytes: 0, canAddEnvironment: true, limitHeadline: ""} as never;
    const fullness = clusterFullness(row);
    expect(fullness.collections.percent).toBe(90);
    expect(fullness.collections.level).toBe(ClusterFullnessLevel.FULL);
    expect(fullness.storage).toBeNull();
  });

  it("adds up hourly operation counts into an average and a busiest hour", () => {
    expect(loadFromMeasurements([
      {name: "OPCOUNTER_QUERY", dataPoints: [{timestamp: "t1", value: 3}, {timestamp: "t2", value: 10}]},
      {name: "OPCOUNTER_INSERT", dataPoints: [{timestamp: "t1", value: 1}, {timestamp: "t2", value: null}]},
      {name: "CONNECTIONS", dataPoints: [{timestamp: "t1", value: 99}]}
    ])).toEqual({averageOpsPerSecond: 7, peakOpsPerSecond: 10});
    expect(loadFromMeasurements([{name: "OPCOUNTER_QUERY", dataPoints: [{timestamp: "t1", value: null}]}])).toBeNull();
  });

  it("matches Atlas processes to a cluster by its host suffix", () => {
    const processes = [{id: "a:27017", hostname: "ac-1-shard-00-00.vqprbox.mongodb.net", typeName: "REPLICA_PRIMARY"}, {id: "b:27017", hostname: "ac-2-shard-00-00.other1.mongodb.net"}];
    expect(processesForCluster(processes, "ngx-shared-sites-01.vqprbox").map(process => process.id)).toEqual(["a:27017"]);
  });

  it("puts a Flex cluster in its price band from the busiest hour", () => {
    expect(flexMonthlyDollars(12)).toBe(8);
    expect(flexMonthlyDollars(150)).toBe(15);
    expect(flexMonthlyDollars(450)).toBe(30);
    const row = {name: "x", host: "x.abc", projectId: "project-1", instanceSize: AtlasClusterTier.FLEX, region: "", stateName: "IDLE", inProvisioningProject: true, isDefault: false, environmentCount: 1, collectionCount: 0, indexCount: 0, databaseCount: 1, dataSizeBytes: 0, load: {averageOpsPerSecond: 4.2, peakOpsPerSecond: 50}, canAddEnvironment: true, limitHeadline: ""} as never;
    const fullness = clusterFullness(row);
    expect(fullness.load).toEqual({percent: 10, level: ClusterFullnessLevel.OK, label: "Busiest hour 50 ops/s of 500"});
    expect(fullness.loadNote).toBe("average 4.2 ops/s over 24 hours · $8/month band");
  });

  it("names the next shared sites cluster after the highest existing number", () => {
    expect(nextSharedSitesClusterName([])).toBe("ngx-shared-sites-01");
    expect(nextSharedSitesClusterName(["kent", "ngx-shared-sites-01", "ngx-shared-sites-03", "ngx-shared-sites-old"])).toBe("ngx-shared-sites-04");
  });

  it("reads the host prefix from an SRV string with no user", () => {
    expect(clusterHostFromSrv("mongodb+srv://ngx-ramblers-nonprod.abc123.mongodb.net")).toBe("ngx-ramblers-nonprod.abc123");
    expect(clusterHostFromSrv("mongodb+srv://ngx-ramblers-nonprod.abc123.mongodb.net/")).toBe("ngx-ramblers-nonprod.abc123");
  });

  it("reads the host prefix from an SRV string with a user", () => {
    expect(clusterHostFromSrv("mongodb+srv://group_db_user:secret@cluster0.abc123.mongodb.net/ngx-ramblers-group")).toBe("cluster0.abc123");
  });

  it("builds a free London cluster as a tenant on AWS", () => {
    expect(atlasClusterCreateBody("ngx-ramblers-nonprod", AtlasClusterTier.M0, AwsRegion.EU_WEST_2)).toEqual({
      name: "ngx-ramblers-nonprod",
      clusterType: "REPLICASET",
      replicationSpecs: [{
        regionConfigs: [{
          electableSpecs: {instanceSize: "M0"},
          providerName: "TENANT",
          backingProviderName: "AWS",
          regionName: "EU_WEST_2",
          priority: 7
        }]
      }]
    });
  });

  it("builds a dedicated London cluster on AWS", () => {
    const body = atlasClusterCreateBody("ngx-ramblers-prod", AtlasClusterTier.M20, AwsRegion.EU_WEST_2) as any;
    expect(body.replicationSpecs[0].regionConfigs[0]).toEqual({
      electableSpecs: {instanceSize: "M20", nodeCount: 3},
      providerName: "AWS",
      regionName: "EU_WEST_2",
      priority: 7
    });
  });

  it("blocks a further site on a free cluster at the collection cap", () => {
    const capacity = clusterCapacity(AtlasClusterTier.M0, 430, 900, 7);
    expect(capacity.canAdd).toBe(false);
    expect(capacity.headline).toContain("500 collections");
  });

  it("allows a further site on an M20 with headroom", () => {
    const capacity = clusterCapacity(AtlasClusterTier.M20, 200, 400, 3);
    expect(capacity.canAdd).toBe(true);
  });

  it("treats an unknown cluster at the free-tier collection cap as full", () => {
    const capacity = clusterCapacity(AtlasClusterTier.UNKNOWN, 425, 1100, 7);
    expect(capacity.canAdd).toBe(false);
    expect(capacity.headline).toContain("500");
  });

  it("uses the Atlas default cluster for new sites instead of the content template", () => {
    expect(registrationMongoCluster({environments: [], atlas: {defaultCluster: "ngx-ramblers-nonprod.abc123"}}, "template.abc123")).toBe("ngx-ramblers-nonprod.abc123");
    expect(registrationMongoCluster({environments: []}, "template.abc123")).toBe("template.abc123");
  });

  it("counts collections, indexes and size from one dbStats result", () => {
    expect(usageFromDatabaseStats({collections: 61, views: 2, indexes: 185, dataSize: 1000, indexSize: 500})).toEqual({collections: 63, indexes: 185, dataSizeBytes: 1500});
    expect(usageFromDatabaseStats({})).toEqual({collections: 0, indexes: 0, dataSizeBytes: 0});
  });

  it("never runs more than the batch size at once", async () => {
    const running = {now: 0, most: 0};
    const results = await inBatches([1, 2, 3, 4, 5, 6, 7], 3, async item => {
      running.now += 1;
      running.most = Math.max(running.most, running.now);
      await new Promise(resolve => setTimeout(resolve, 5));
      running.now -= 1;
      return item * 2;
    });
    expect(results).toEqual([2, 4, 6, 8, 10, 12, 14]);
    expect(running.most).toBe(3);
  });

  it("reads the latest and busiest connection counts", () => {
    const connections = connectionsFromMeasurements([{name: "CONNECTIONS", dataPoints: [
      {timestamp: "2026-11-21T15:40:00Z", value: 235},
      {timestamp: "2026-11-21T15:45:00Z", value: 475.4},
      {timestamp: "2026-11-21T15:50:00Z", value: null},
      {timestamp: "2026-11-21T16:15:00Z", value: 93}
    ]}]);
    expect(connections).toEqual({current: 93, peak: 475, peakAt: "2026-11-21T15:45:00Z"});
    expect(connectionsFromMeasurements([])).toBeNull();
  });

  it("flags a cluster whose busiest minute reaches 70% of its connection limit", () => {
    expect(connectionsNearLimit({instanceSize: AtlasClusterTier.M0, connections: {current: 90, peak: 350, peakAt: null}})).toBe(true);
    expect(connectionsNearLimit({instanceSize: AtlasClusterTier.M0, connections: {current: 90, peak: 349, peakAt: null}})).toBe(false);
    expect(connectionsNearLimit({instanceSize: AtlasClusterTier.M0, connections: null})).toBe(false);
  });

  it("keeps one alert per metric from the three replica set members", () => {
    const since = Date.parse("2026-11-14T00:00:00Z");
    const alert = (host: string, created: string) => ({clusterName: "ngx-demo", metricName: "CONNECTIONS_PERCENT", status: "CLOSED", created, resolved: "2026-11-21T15:57:36Z", currentValue: {number: 31.6}, id: host});
    const alerts = recentClusterAlerts([
      alert("a", "2026-11-21T15:48:20Z"),
      alert("b", "2026-11-21T15:48:20Z"),
      alert("c", "2026-11-21T15:48:21Z"),
      alert("old", "2026-11-01T10:00:00Z"),
      {...alert("other", "2026-11-21T15:48:20Z"), clusterName: "kent"}
    ], "ngx-demo", since);
    expect(alerts.length).toBe(1);
    expect(alerts[0].status).toBe(AtlasAlertStatus.CLOSED);
    expect(alerts[0].currentValue).toBe(31.6);
  });
});

describe("atlas access for a cluster", () => {
  const atlas = {projectId: "default-project", publicKey: "public-key", privateKey: "private-key"};
  const clusters = [{host: "cluster0.example", projectId: "default-project"}, {host: "shared-sites-03.example", projectId: "moved-sites-project"}];

  it("uses the Atlas project the cluster belongs to", () => {
    expect(atlasAccessForClusterHost(atlas, clusters, "shared-sites-03.example")).toEqual({...atlas, projectId: "moved-sites-project"});
    expect(atlasAccessForClusterHost(atlas, clusters, "cluster0.example")).toEqual(atlas);
  });

  it("refuses a cluster outside the managed projects", () => {
    expect(() => atlasAccessForClusterHost(atlas, clusters, "elsewhere.example")).toThrow("Cluster elsewhere.example is not in any MongoDB Atlas project this platform manages");
  });

  it("keeps the default project when no project is given", () => {
    expect(atlasAccessInProject(atlas, "other-project").projectId).toEqual("other-project");
    expect(atlasAccessInProject(atlas, undefined).projectId).toEqual("default-project");
  });
});
