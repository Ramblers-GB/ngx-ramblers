import expect from "expect";
import sinon from "sinon";
import {afterEach, beforeEach, describe, it} from "mocha";
import * as environmentsConfig from "../environments/environments-config";
import {flyRuntimeConfig} from "./fly-runtime-config";
import {FlyTargetApp} from "../../../projects/ngx-ramblers/src/app/models/health.model";

describe("flyRuntimeConfig for a named environment", () => {
  const sandbox = sinon.createSandbox();
  const original = {token: process.env.FLY_API_TOKEN, app: process.env.FLY_APP_NAME};

  beforeEach(() => {
    process.env.FLY_API_TOKEN = "fictional-site-token";
    process.env.FLY_APP_NAME = "fictional-group-site";
  });

  afterEach(() => {
    sandbox.restore();
    process.env.FLY_API_TOKEN = original.token;
    process.env.FLY_APP_NAME = original.app;
  });

  it("uses the site's own Fly config on a group site that cannot read the list of environments", async () => {
    sandbox.stub(environmentsConfig, "configuredEnvironments").rejects(new Error("No environments configuration found"));
    const config = await flyRuntimeConfig(FlyTargetApp.ENVIRONMENT, "fictional-group");
    expect(config.apiToken).toEqual("fictional-site-token");
    expect(config.appName).toEqual("fictional-group-site");
  });

  it("uses the named environment's Fly config where the list of environments is readable", async () => {
    sandbox.stub(environmentsConfig, "configuredEnvironments").resolves({
      environments: [{environment: "fictional-other", flyio: {appName: "fictional-other-app", apiKey: "fictional-other-token"}}]
    } as never);
    const config = await flyRuntimeConfig(FlyTargetApp.ENVIRONMENT, "fictional-other");
    expect(config.apiToken).toEqual("fictional-other-token");
    expect(config.appName).toEqual("fictional-other-app");
  });
});
