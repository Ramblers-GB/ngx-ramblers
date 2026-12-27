import expect from "expect";
import sinon from "sinon";
import { afterEach, beforeEach, describe, it } from "mocha";
import { AtlasClusterRow, AtlasClusterState } from "../../../projects/ngx-ramblers/src/app/models/atlas-cluster.model";
import * as environmentsConfig from "../environments/environments-config";
import * as atlasAdminApi from "./atlas-admin-api";
import * as atlasClusters from "./atlas-clusters";
import * as mongoDatabaseUser from "./mongo-database-user";
import { assertClusterAcceptsNewSiteLogins, assertSiteDatabaseLoginCanBeCreated, loginOfUnfinishedSetup, provisionSiteDatabaseLogin, setupFinished, setupStarted } from "./site-database-login";

describe("site-database-login", () => {
  const sandbox = sinon.createSandbox();
  const platform = {projectId: "main-project", publicKey: "public", privateKey: "private"};
  const clusterAtlas = {...platform, projectId: "cluster-project"};
  const cluster = {name: "ngx-shared-sites-08", host: "ngx-shared-sites-08.uvw456", projectId: "cluster-project", inProvisioningProject: true, stateName: AtlasClusterState.IDLE} as AtlasClusterRow;
  const state: {request: sinon.SinonStub; wait: sinon.SinonStub; cluster: sinon.SinonStub} = {request: null, wait: null, cluster: null};

  beforeEach(() => {
    sandbox.stub(mongoDatabaseUser, "platformAtlasAccess").resolves(platform);
    sandbox.stub(environmentsConfig, "configuredEnvironments").resolves({environments: [{environment: "hillside", mongo: {username: "ngx_hillside_db_user"}}]} as never);
    state.cluster = sandbox.stub(atlasClusters, "managedClusterFor").resolves(cluster);
    state.request = sandbox.stub(atlasAdminApi, "atlasRequest").resolves({status: 201, body: {}});
    state.wait = sandbox.stub(mongoDatabaseUser, "waitForMongoLogin").resolves();
  });

  afterEach(() => sandbox.restore());

  const methods = () => state.request.getCalls().map(call => call.args[1]);

  it("creates a new site's login in the project its cluster belongs to, then waits for it on that cluster", async () => {
    sandbox.stub(atlasClusters, "atlasAccessForCluster").withArgs(cluster.host).resolves(clusterAtlas);
    const login = {username: "ngx_new_group_db_user", password: "generated"};
    const create = sandbox.stub(mongoDatabaseUser, "createEnvironmentMongoUser").resolves(login);

    expect(await provisionSiteDatabaseLogin({cluster: cluster.host, database: "ngx-ramblers-new-group", environmentName: "new-group"}, () => {})).toEqual(login);

    expect(create.firstCall.args.slice(0, 3)).toEqual([clusterAtlas, "ngx-ramblers-new-group", "new-group"]);
    expect(state.wait.firstCall.args.slice(0, 3)).toEqual([cluster.host, login, "ngx-ramblers-new-group"]);
  });

  it("refuses to replace the login of a site that already exists", async () => {
    sandbox.stub(atlasClusters, "atlasAccessForCluster").resolves(clusterAtlas);
    await expect(assertSiteDatabaseLoginCanBeCreated(cluster.host, "hillside")).rejects.toThrow("hillside already has a database login");
    await expect(assertSiteDatabaseLoginCanBeCreated(cluster.host, "new-group")).resolves.toBeUndefined();
  });

  it("never resets a live site's password when a new name would share its login", async () => {
    sandbox.stub(atlasClusters, "atlasAccessForCluster").resolves(clusterAtlas);
    const create = sandbox.stub(mongoDatabaseUser, "createEnvironmentMongoUser");
    await expect(provisionSiteDatabaseLogin({cluster: cluster.host, database: "ngx-ramblers-hillside", environmentName: "Hillside"}, () => {})).rejects.toThrow("hillside already has a database login");
    expect(create.called).toBe(false);
  });

  it("keeps the stored password when an existing site's setup is retried", async () => {
    sandbox.stub(atlasClusters, "atlasAccessForCluster").resolves(clusterAtlas);
    const ensure = sandbox.stub(mongoDatabaseUser, "ensureEnvironmentMongoUser").resolves({username: "ngx_hillside_db_user", password: "stored"});
    await provisionSiteDatabaseLogin({cluster: cluster.host, database: "ngx-ramblers-hillside", environmentName: "hillside", existingSite: true, storedPassword: "stored"}, () => {});
    expect(ensure.firstCall.args).toEqual([clusterAtlas, "ngx-ramblers-hillside", "hillside", "stored"]);
  });

  it("reuses a stored login only for the same setup, and only until it finishes", async () => {
    const mongo = {cluster: cluster.host, db: "ngx-ramblers-half-done", username: "ngx_half_done_db_user", password: "stored"};
    sandbox.stub(environmentsConfig, "findEnvironmentFromDatabase").resolves({mongo} as never);
    expect(await loginOfUnfinishedSetup("half-done", cluster.host, mongo.db)).toBeNull();
    setupStarted("half-done");
    expect(await loginOfUnfinishedSetup("half-done", cluster.host, mongo.db)).toEqual(mongo);
    expect(await loginOfUnfinishedSetup("half-done", "another.abc123", mongo.db)).toBeNull();
    setupFinished("half-done");
    expect(await loginOfUnfinishedSetup("half-done", cluster.host, mongo.db)).toBeNull();
  });

  it("gives up on a cluster that does not answer in time", async () => {
    state.wait.returns(new Promise(() => {}));
    await expect(assertClusterAcceptsNewSiteLogins(cluster.host, undefined, 20)).rejects.toThrow("The default cluster was not changed");
  });

  it("proves a default cluster with a trial login in its own project, limited to that cluster, then removes it", async () => {
    await assertClusterAcceptsNewSiteLogins(cluster.host);

    expect(methods()).toEqual(["POST", "DELETE"]);
    const [atlas, , path, body] = state.request.firstCall.args;
    expect(atlas.projectId).toBe("cluster-project");
    expect(path).toBe("/groups/cluster-project/databaseUsers");
    expect(body.scopes).toEqual([{name: cluster.name, type: "CLUSTER"}]);
    expect(state.request.secondCall.args[2]).toBe(`/groups/cluster-project/databaseUsers/admin/${body.username}`);
    expect(state.wait.firstCall.args[0]).toBe(cluster.host);
  });

  it("refuses the default and still removes the trial login when it cannot connect", async () => {
    state.wait.rejects(new Error("not activated"));
    await expect(assertClusterAcceptsNewSiteLogins(cluster.host)).rejects.toThrow("could not connect with it");
    expect(methods()).toEqual(["POST", "DELETE"]);
  });

  it("refuses a paused, unready or unmanaged cluster without creating a login", async () => {
    state.cluster.resolves(null);
    await expect(assertClusterAcceptsNewSiteLogins("elsewhere.abc123")).rejects.toThrow("is not in any MongoDB Atlas project this platform manages");
    state.cluster.resolves({...cluster, stateName: AtlasClusterState.PAUSED});
    await expect(assertClusterAcceptsNewSiteLogins(cluster.host)).rejects.toThrow("Atlas has paused ngx-shared-sites-08");
    state.cluster.resolves({...cluster, stateName: AtlasClusterState.CREATING});
    await expect(assertClusterAcceptsNewSiteLogins(cluster.host)).rejects.toThrow("still working on ngx-shared-sites-08");
    expect(state.request.called).toBe(false);
  });
});
