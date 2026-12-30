import expect from "expect";
import sinon from "sinon";
import { afterEach, describe, it } from "mocha";
import * as messageHandlers from "../shared/message-handlers";
import { fetchRamblersWalkSummaries } from "./list-events";

const sandbox = sinon.createSandbox();
const CONFIG: any = {
  group: {groupCode: "XX01"},
  national: {mainSite: {href: "https://www.example.org.uk"}, walksManager: {href: "https://walks.example.org.uk", apiKey: "test"}}
};

function page(count: number, total: number, apiStatusCode = 200): any {
  const data = Array.from({length: count}, (_, index) => ({id: `${index}`, url: `https://www.example.org.uk/${index}`, title: "Hill walk", start_date_time: "2030-08-02T10:00:00+01:00", media: []}));
  return {apiStatusCode, response: {summary: {total}, data}};
}

describe("fetchRamblersWalkSummaries", () => {
  afterEach(() => sandbox.restore());

  it("reads every page", async () => {
    const request = sandbox.stub(messageHandlers, "httpRequest") as sinon.SinonStub;
    request.onFirstCall().resolves(page(300, 301));
    request.onSecondCall().resolves(page(1, 301));
    expect(await fetchRamblersWalkSummaries(CONFIG)).toHaveLength(301);
  });

  it("fails when a later page cannot be read, so published walks are not taken as missing", async () => {
    const request = sandbox.stub(messageHandlers, "httpRequest") as sinon.SinonStub;
    request.onFirstCall().resolves(page(300, 301));
    request.onSecondCall().resolves(page(0, 301, 500));
    await expect(fetchRamblersWalkSummaries(CONFIG)).rejects.toThrow("status 500");
  });

  it("fails when Ramblers returns fewer walks than it says it has", async () => {
    (sandbox.stub(messageHandlers, "httpRequest") as sinon.SinonStub).resolves(page(3, 10));
    await expect(fetchRamblersWalkSummaries(CONFIG)).rejects.toThrow("only part of its list");
  });
});
