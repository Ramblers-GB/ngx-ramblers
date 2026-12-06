import expect from "expect";
import sinon from "sinon";
import { afterEach, describe, it } from "mocha";
import { fetchAllPages, fetchPagesUnder } from "./cms-client";

const auth = {baseUrl: "https://example.org", authToken: "token"};

function requestedParameters(fetched: sinon.SinonStub, call: number): URLSearchParams {
  return new URL(fetched.getCall(call).args[0] as string).searchParams;
}

function pageResponse(paths: string[], page: number, totalPages: number): Response {
  return new Response(JSON.stringify({
    response: paths.map(path => ({path, rows: []})),
    pagination: {total: totalPages * 300, page, limit: 300, totalPages}
  }), {status: 200});
}

describe("cms-client page queries", () => {
  const sandbox = sinon.createSandbox();
  afterEach(() => sandbox.restore());

  it("fetches every page under a path in batches so a long list is never cut short", async () => {
    const fetched = sandbox.stub(globalThis, "fetch");
    fetched.onCall(0).resolves(pageResponse(["a/1", "a/2"], 1, 3));
    fetched.onCall(1).resolves(pageResponse(["a/3"], 2, 3));
    fetched.onCall(2).resolves(pageResponse(["a/4"], 3, 3));
    const pages = await fetchPagesUnder(auth, "a/");
    expect(pages.map(page => page.path)).toEqual(["a/1", "a/2", "a/3", "a/4"]);
    expect(fetched.callCount).toEqual(3);
    expect([0, 1, 2].map(call => requestedParameters(fetched, call).get("page"))).toEqual(["1", "2", "3"]);
    expect(requestedParameters(fetched, 0).get("limit")).toEqual("300");
    expect(requestedParameters(fetched, 0).get("sort")).toEqual(JSON.stringify({path: 1}));
  });

  it("makes one request when the caller asks for a limit", async () => {
    const fetched = sandbox.stub(globalThis, "fetch").resolves(new Response(JSON.stringify({response: [{path: "a/9", rows: []}]}), {status: 200}));
    const pages = await fetchPagesUnder(auth, "a/", {limit: 1, sort: {path: -1}});
    expect(pages.map(page => page.path)).toEqual(["a/9"]);
    expect(fetched.callCount).toEqual(1);
    expect(requestedParameters(fetched, 0).get("limit")).toEqual("1");
    expect(requestedParameters(fetched, 0).has("page")).toBe(false);
  });

  it("fetches all pages in batches too", async () => {
    const fetched = sandbox.stub(globalThis, "fetch");
    fetched.onCall(0).resolves(pageResponse(["x"], 1, 2));
    fetched.onCall(1).resolves(pageResponse(["y"], 2, 2));
    const pages = await fetchAllPages(auth);
    expect(pages.map(page => page.path)).toEqual(["x", "y"]);
  });
});
