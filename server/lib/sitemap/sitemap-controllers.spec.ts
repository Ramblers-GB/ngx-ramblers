import expect from "expect";
import { afterEach, beforeEach, describe, it } from "mocha";
import sinon from "sinon";
import * as siteBaseUrlModule from "../config/site-base-url";
import * as systemConfigModule from "../config/system-config";
import { SystemConfig } from "../../../projects/ngx-ramblers/src/app/models/system.model";
import { forgetSearchEngineVisibility } from "../seo/search-engine-visibility";
import { robotsTxt, sitemapXml } from "./sitemap-controllers";

describe("sitemap controllers", () => {
  const sandbox = sinon.createSandbox();

  beforeEach(() => {
    forgetSearchEngineVisibility();
    sandbox.stub(siteBaseUrlModule, "siteBaseUrl").resolves("https://group.example.org.uk");
  });

  afterEach(() => sandbox.restore());

  function siteHiddenFromSearchEngines(hidden: boolean): void {
    sandbox.stub(systemConfigModule, "systemConfig").resolves({searchEngines: {hidden}} as SystemConfig);
  }

  async function responseFrom(handler: typeof robotsTxt): Promise<{status: number; body: string}> {
    const response = {status: 200, body: ""};
    const res: any = {
      status: (status: number) => {
        response.status = status;
        return res;
      },
      type: () => res,
      setHeader: () => res,
      send: (body: string) => {
        response.body = body;
        return res;
      }
    };
    await handler({} as any, res);
    return response;
  }

  it("invites search engines in and names the sitemap by default", async () => {
    siteHiddenFromSearchEngines(false);
    const {body} = await responseFrom(robotsTxt);
    expect(body).toContain("Allow: /");
    expect(body).toContain("Sitemap: https://group.example.org.uk/sitemap.xml");
  });

  it("keeps crawlers off the map tiles, which count against the Ordnance Survey allowance", async () => {
    siteHiddenFromSearchEngines(false);
    const {body} = await responseFrom(robotsTxt);
    expect(body.split("\n")).toContain("Disallow: /api/os-maps/tiles/");
  });

  it("lets search engines read a hidden site, so they see it is not to be indexed, without naming a sitemap", async () => {
    siteHiddenFromSearchEngines(true);
    const {body} = await responseFrom(robotsTxt);
    expect(body).toContain("Allow: /");
    expect(body).not.toContain("Disallow: /\n");
    expect(body).not.toContain("Sitemap");
  });

  it("offers no sitemap for a hidden site", async () => {
    siteHiddenFromSearchEngines(true);
    const {status} = await responseFrom(sitemapXml);
    expect(status).toEqual(404);
  });
});
