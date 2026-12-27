import { describe, expect, it } from "vitest";
import { annualReviewAdminAllowed, annualReviewsEnabled, annualReviewsHref, pageContentTypesAvailable } from "./annual-review-access";
import { SystemConfig } from "../models/system.model";
import { PageContentType } from "../models/content-text.model";

function config(groupCode: string): SystemConfig {
  return {
    group: {groupCode},
    area: {groupCode: "XX", groups: [{groupCode: "XX01"}, {groupCode: "XX02"}]}
  } as SystemConfig;
}

describe("annual review access", () => {
  it("is available on every area site and nowhere else", () => {
    expect(annualReviewsEnabled(config("XX"))).toBe(true);
    expect(annualReviewsEnabled(config("XX01"))).toBe(false);
    expect(annualReviewsEnabled(null)).toBe(false);
  });

  it("lets annual review admins and content admins run it, and nobody else", () => {
    expect(annualReviewAdminAllowed({annualReviewAdmin: true})).toBe(true);
    expect(annualReviewAdminAllowed({contentAdmin: true})).toBe(true);
    expect(annualReviewAdminAllowed({memberAdmin: true, committee: true})).toBe(false);
    expect(annualReviewAdminAllowed(null)).toBe(false);
  });

  it("recognises the menu button with or without a leading slash", () => {
    expect(annualReviewsHref("admin/content/annual-reviews")).toBe(true);
    expect(annualReviewsHref("/admin/content/annual-reviews")).toBe(true);
    expect(annualReviewsHref("admin/content/legacy-redirects")).toBe(false);
    expect(annualReviewsHref(null)).toBe(false);
  });

  it("offers the row type only on an area site, but keeps it for rows that already use it", () => {
    const offered = (siteConfig: SystemConfig, current: PageContentType) => pageContentTypesAvailable(siteConfig, current).map(type => type.value);
    expect(offered(config("XX"), PageContentType.TEXT)).toContain(PageContentType.ANNUAL_REVIEW);
    expect(offered(config("XX01"), PageContentType.TEXT)).not.toContain(PageContentType.ANNUAL_REVIEW);
    expect(offered(config("XX01"), PageContentType.TEXT)).toContain(PageContentType.TEXT);
    expect(offered(config("XX01"), PageContentType.ANNUAL_REVIEW)).toContain(PageContentType.ANNUAL_REVIEW);
  });
});
