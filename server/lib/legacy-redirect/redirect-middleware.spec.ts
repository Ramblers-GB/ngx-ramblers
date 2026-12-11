import expect from "expect";
import { afterEach, describe, it } from "mocha";
import vm from "vm";
import sinon from "sinon";
import { fragmentRedirectPage, initialiseRedirectMiddleware, normaliseFragment, redirectMiddleware } from "./redirect-middleware";
import { legacyUrlMapping } from "../mongo/models/legacy-url-mapping";
import * as configController from "../mongo/controllers/config";

function destinationFor(page: string, hash: string): string {
  const script = page.match(/<script>([\s\S]*?)<\/script>/)[1];
  const location = {hash, replaced: ""};
  vm.runInNewContext(script, {location: {...location, replace: (url: string) => { location.replaced = url; }}, JSON});
  return location.replaced;
}

describe("legacy redirect by part of an old page", () => {
  const targets = {"#twcw": "/publications/tunbridge-wells", "#3rv": "/publications/three-river-valley-walks"};

  it("sends each #part of an old page to its own page, whatever its case", () => {
    const page = fragmentRedirectPage(targets, "/publications");
    expect(destinationFor(page, "#TWCW")).toEqual("/publications/tunbridge-wells");
    expect(destinationFor(page, "#3RV")).toEqual("/publications/three-river-valley-walks");
  });

  it("sends an unknown or missing #part to the page the old address goes to", () => {
    const page = fragmentRedirectPage(targets, "/publications");
    expect(destinationFor(page, "#nothing")).toEqual("/publications");
    expect(destinationFor(page, "")).toEqual("/publications");
  });

  it("keeps a target containing markup from breaking out of the script", () => {
    expect(fragmentRedirectPage({"#x": "/a</script><script>alert(1)"}, "/")).not.toContain("</script><script>alert");
  });

  it("stores each #part the same way whether or not it has a hash or capitals", () => {
    expect(normaliseFragment("TWCW")).toEqual("#twcw");
    expect(normaliseFragment("#TWCW")).toEqual("#twcw");
    expect(normaliseFragment("  ")).toEqual("");
    expect(normaliseFragment(null)).toEqual("");
  });
});

describe("legacy redirect list on the live server", () => {
  const sandbox = sinon.createSandbox();
  afterEach(() => sandbox.restore());

  function mappingsFound(targetPath: string) {
    return {lean: async () => [{legacyPath: "/Books/index.htm", targetPath, status: "accepted", redirectType: 301}]};
  }

  async function redirectFor(path: string): Promise<string> {
    const redirect = sinon.spy();
    const response = {redirect, set: sinon.stub().returnsThis(), type: sinon.stub().returnsThis(), send: sinon.spy()};
    redirectMiddleware({path, query: {}, originalUrl: path, hostname: "kentramblers.org.uk"} as any, response as any, sinon.spy());
    await new Promise(resolve => setImmediate(resolve));
    return redirect.firstCall?.args[1];
  }

  it("picks up a changed redirect after the refresh interval, even when it was changed directly in the database", async () => {
    const clock = sandbox.useFakeTimers({now: 1_000_000, toFake: ["Date", "setInterval", "clearInterval"]});
    sandbox.stub(configController, "queryKey").resolves(null);
    const find = sandbox.stub(legacyUrlMapping, "find").returns(mappingsFound("migration/old-site/books") as any);
    await initialiseRedirectMiddleware();
    expect(await redirectFor("/Books/index.htm")).toEqual("/migration/old-site/books");
    find.returns(mappingsFound("publications") as any);
    clock.tick(6 * 60 * 1000);
    await redirectFor("/Books/index.htm");
    expect(await redirectFor("/Books/index.htm")).toEqual("/publications");
  });
});
