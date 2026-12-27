import { MemberCookie } from "../models/member.model";
import { SystemConfig } from "../models/system.model";
import { PageContentType } from "../models/content-text.model";
import { AdminContentPath } from "../models/admin-route-paths.model";
import { enumKeyValues, KeyValue } from "./enums";
import { areaSite } from "./site-membership";
import { accessLevelPermitted } from "./access-level";
import { AccessLevel } from "../models/member-resource.model";

export function annualReviewsEnabled(config: SystemConfig | null | undefined): boolean {
  return accessLevelPermitted(AccessLevel.AREA_SITE, null, false, false, areaSite(config));
}

export function annualReviewAdminAllowed(member: Partial<MemberCookie> | null | undefined): boolean {
  return !!(member?.annualReviewAdmin || member?.contentAdmin);
}

export function annualReviewsHref(href: string | null | undefined): boolean {
  return (href || "").replace(/^\/+/, "") === AdminContentPath.ANNUAL_REVIEWS;
}

export function leadsToAnnualReviews(href: string | null | undefined): boolean {
  return (href || "").replace(/^\/+/, "") === AdminContentPath.ROOT;
}

export function pageContentTypesAvailable(config: SystemConfig | null | undefined, currentType: PageContentType): KeyValue<string>[] {
  return enumKeyValues(PageContentType)
    .filter(type => type.value !== PageContentType.ANNUAL_REVIEW || currentType === PageContentType.ANNUAL_REVIEW || annualReviewsEnabled(config));
}
