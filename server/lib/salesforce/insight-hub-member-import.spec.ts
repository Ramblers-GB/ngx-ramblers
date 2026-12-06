import expect from "expect";
import { describe, it } from "mocha";
import { insightHubMemberImportTurnedOff, SalesforceConfig } from "../../../projects/ngx-ramblers/src/app/models/salesforce.model";

function salesforceConfig(overrides: Partial<SalesforceConfig>): SalesforceConfig {
  return {endpointBaseUrl: "https://example.org", apiKeysByGroupCode: {}, enabled: true, ...overrides};
}

describe("insightHubMemberImportTurnedOff", () => {
  it("keeps the Insight Hub member import until it is turned off", () => {
    expect(insightHubMemberImportTurnedOff(salesforceConfig({}))).toBe(false);
  });

  it("turns the Insight Hub member import off once members load from Ramblers Team Emails", () => {
    expect(insightHubMemberImportTurnedOff(salesforceConfig({insightHubMemberImportOff: true}))).toBe(true);
  });

  it("keeps the Insight Hub member import while Ramblers Team Emails itself is disabled", () => {
    expect(insightHubMemberImportTurnedOff(salesforceConfig({enabled: false, insightHubMemberImportOff: true}))).toBe(false);
  });

  it("keeps the Insight Hub member import on a site with no Ramblers Team Emails settings", () => {
    expect(insightHubMemberImportTurnedOff(null)).toBe(false);
  });
});
