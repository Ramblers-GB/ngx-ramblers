import { describe, expect, it } from "vitest";
import { legacyMemberAuditQueryParams } from "./member-audit-links";

describe("legacyMemberAuditQueryParams", () => {
  it("sends an old subscription audit link to the Subscription changes sub-tab", () => {
    expect(legacyMemberAuditQueryParams({"modal-tab": "brevo", "brevo-section": "audit-log"}))
      .toEqual({"modal-tab": "audit", "audit-sub-tab": "subscription-changes", "brevo-section": null});
  });

  it("sends an old Brevo activity link to the Email activity sub-tab", () => {
    expect(legacyMemberAuditQueryParams({"modal-tab": "brevo", "brevo-section": "brevo-activity"}))
      .toEqual({"modal-tab": "audit", "audit-sub-tab": "email-activity", "brevo-section": null});
  });

  it("sends an old Member Raw Data link to the Member raw data sub-tab", () => {
    expect(legacyMemberAuditQueryParams({"modal-tab": "member-raw-data"}))
      .toEqual({"modal-tab": "audit", "audit-sub-tab": "raw-data", "brevo-section": null});
  });

  it("drops a stray old section when another tab is open", () => {
    expect(legacyMemberAuditQueryParams({"modal-tab": "contact", "brevo-section": "audit-log"}))
      .toEqual({"brevo-section": null});
  });

  it("leaves current links alone", () => {
    expect(legacyMemberAuditQueryParams({"modal-tab": "audit", "audit-sub-tab": "raw-data"})).toBeNull();
  });
});
