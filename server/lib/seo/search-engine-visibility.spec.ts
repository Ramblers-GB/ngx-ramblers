import expect from "expect";
import express from "express";
import fs from "fs";
import os from "os";
import path from "path";
import { Server } from "http";
import { AddressInfo } from "net";
import { after, afterEach, before, beforeEach, describe, it } from "mocha";
import sinon from "sinon";
import * as systemConfigModule from "../config/system-config";
import { dateTimeNowAsValue } from "../shared/dates";
import { SystemConfig } from "../../../projects/ngx-ramblers/src/app/models/system.model";
import { forgetSearchEngineVisibility, noIndexWhenHidden } from "./search-engine-visibility";

describe("hiding a site from search engines", () => {
  const sandbox = sinon.createSandbox();
  const files = fs.mkdtempSync(path.join(os.tmpdir(), "search-engine-visibility-"));
  let server: Server;
  let address: string;

  before(done => {
    fs.writeFileSync(path.join(files, "minutes.pdf"), "minutes");
    const app = express();
    app.use(noIndexWhenHidden);
    app.get("/walks", (req, res) => {
      res.send("<html></html>");
    });
    app.use(express.static(files));
    server = app.listen(0, () => {
      address = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
      done();
    });
  });

  beforeEach(() => forgetSearchEngineVisibility());

  afterEach(() => sandbox.restore());

  after(done => {
    fs.rmSync(files, {recursive: true, force: true});
    server.close(done);
  });

  async function robotsTag(requestPath: string): Promise<string> {
    const response = await fetch(`${address}${requestPath}`);
    expect(response.status).toEqual(200);
    return response.headers.get("x-robots-tag");
  }

  function siteHidden(hidden: boolean): sinon.SinonStub {
    return sandbox.stub(systemConfigModule, "systemConfig").resolves({searchEngines: {hidden}} as SystemConfig);
  }

  ["/walks", "/minutes.pdf"].forEach(requestPath => {
    it(`marks ${requestPath} noindex on a hidden site`, async () => {
      siteHidden(true);
      expect(await robotsTag(requestPath)).toEqual("noindex");
    });

    it(`leaves ${requestPath} alone on a site that is not hidden`, async () => {
      siteHidden(false);
      expect(await robotsTag(requestPath)).toBeNull();
    });
  });

  it("reads the setting once, not on every request", async () => {
    const read = siteHidden(true);
    await robotsTag("/walks");
    await robotsTag("/minutes.pdf");
    expect(read.callCount).toEqual(1);
  });

  it("makes simultaneous first requests wait for the one read in progress", async () => {
    const read = sandbox.stub(systemConfigModule, "systemConfig").callsFake(() =>
      new Promise(resolve => setTimeout(() => resolve({searchEngines: {hidden: true}} as SystemConfig), 50)));
    expect(await Promise.all([robotsTag("/walks"), robotsTag("/minutes.pdf")])).toEqual(["noindex", "noindex"]);
    expect(read.callCount).toEqual(1);
  });

  it("reads again a few seconds after a failed first read, rather than five minutes later", async () => {
    const clock = sandbox.useFakeTimers({now: dateTimeNowAsValue(), toFake: ["Date"]});
    const read = sandbox.stub(systemConfigModule, "systemConfig");
    read.onFirstCall().rejects(new Error("database unavailable"));
    read.resolves({searchEngines: {hidden: true}} as SystemConfig);
    expect(await robotsTag("/walks")).toBeNull();
    clock.setSystemTime(dateTimeNowAsValue() + 6000);
    expect(await robotsTag("/walks")).toEqual("noindex");
  });

  it("serves the site, without hiding it, when the setting cannot be read", async () => {
    sandbox.stub(systemConfigModule, "systemConfig").rejects(new Error("database unavailable"));
    expect(await robotsTag("/walks")).toBeNull();
  });
});
