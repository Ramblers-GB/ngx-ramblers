import expect from "expect";
import sinon from "sinon";
import { afterEach, beforeEach, describe, it } from "mocha";
import { Request, Response } from "express";
import * as environmentsConfig from "../environments/environments-config";
import * as atlasClusters from "./atlas-clusters";
import * as siteDatabaseLogin from "./site-database-login";
import { saveAtlasProvisioningRequest } from "./atlas-clusters-controllers";

describe("saveAtlasProvisioningRequest", () => {
  const sandbox = sinon.createSandbox();

  beforeEach(() => {
    sandbox.stub(environmentsConfig, "configuredEnvironments").resolves({environments: [], atlas: {projectId: "project-1", defaultCluster: "current.abc123"}} as never);
  });

  afterEach(() => sandbox.restore());

  function response(): {res: Response; json: sinon.SinonStub; status: sinon.SinonStub} {
    const json = sandbox.stub();
    const status = sandbox.stub().returns({json});
    return {res: {json, status} as unknown as Response, json, status};
  }

  it("does not save a default cluster that fails its login check", async () => {
    sandbox.stub(siteDatabaseLogin, "assertClusterAcceptsNewSiteLogins").rejects(new Error("Atlas has paused group-sites."));
    const save = sandbox.stub(atlasClusters, "saveAtlasProvisioning");
    const {res, json, status} = response();
    await saveAtlasProvisioningRequest({body: {defaultCluster: "group-sites.abc123"}} as Request, res);
    expect(save.called).toBe(false);
    expect(status.firstCall.args[0]).toBe(400);
    expect(json.firstCall.args[0]).toEqual({error: "Atlas has paused group-sites."});
  });

  it("tests the current default again when it is saved unchanged, but not when only the project changes", async () => {
    const check = sandbox.stub(siteDatabaseLogin, "assertClusterAcceptsNewSiteLogins").resolves();
    const save = sandbox.stub(atlasClusters, "saveAtlasProvisioning").resolves({});
    await saveAtlasProvisioningRequest({body: {projectId: "project-2", defaultCluster: "current.abc123"}} as Request, response().res);
    expect(check.called).toBe(false);
    await saveAtlasProvisioningRequest({body: {projectId: "project-1", defaultCluster: "current.abc123"}} as Request, response().res);
    expect(check.calledOnce).toBe(true);
    expect(save.calledTwice).toBe(true);
  });

  it("checks the cluster against the project being saved with it, then saves both", async () => {
    const check = sandbox.stub(siteDatabaseLogin, "assertClusterAcceptsNewSiteLogins").resolves();
    const save = sandbox.stub(atlasClusters, "saveAtlasProvisioning").resolves({});
    const {res} = response();
    await saveAtlasProvisioningRequest({body: {projectId: "project-2", defaultCluster: "group-sites.abc123"}} as Request, res);
    expect(check.firstCall.args).toEqual(["group-sites.abc123", "project-2"]);
    expect(save.firstCall.args[0]).toEqual({projectId: "project-2", defaultCluster: "group-sites.abc123"});
  });
});
