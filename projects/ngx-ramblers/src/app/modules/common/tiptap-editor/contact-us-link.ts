import { isNil, keys, toPairs } from "es-toolkit/compat";
import { CommitteeMember } from "../../../models/committee.model";
import { BuiltInPath } from "../../../models/content-text.model";
import { StoredValue } from "../../../models/ui-actions.model";
import { DefaultUrlSerializer } from "@angular/router";
import { encodedQueryParams, QUERY_BOOLEAN, QUERY_ID, QUERY_TEXT, QueryParamSpecs, queryValueFrom } from "../../../functions/query-params";

export const CONTACT_US_QUERY_SPECS: QueryParamSpecs = {
  [StoredValue.CONTACT_US]: QUERY_BOOLEAN,
  [StoredValue.REDIRECT]: QUERY_ID,
  [StoredValue.ROLE]: QUERY_ID,
  [StoredValue.SUBJECT]: QUERY_TEXT
};

export interface ContactUsLinkParts {
  role: string;
  redirect: string;
}

export function buildContactUsHref(roleType: string, redirectPath: string, subject?: string): string {
  const role = (roleType || "").trim();
  const redirect = (redirectPath || "").trim().replace(/^\/+/, "");
  const queryParams = encodedQueryParams({
    [StoredValue.CONTACT_US]: true,
    [StoredValue.ROLE]: role,
    [StoredValue.REDIRECT]: redirect && redirect !== BuiltInPath.HOME ? redirect : null,
    [StoredValue.SUBJECT]: (subject || "").trim() || null
  }, CONTACT_US_QUERY_SPECS);
  return `?${toPairs(queryParams).filter(([, value]) => !isNil(value)).map(([key, value]) => `${key}=${encodeURIComponent(value).replace(/%2F/gi, "/")}`).join("&")}`;
}

export function parseContactUsHref(href: string): ContactUsLinkParts | null {
  const raw = (href || "").trim();
  let result: ContactUsLinkParts | null = null;
  if (raw && raw.includes("contact-us")) {
    const query = raw.includes("?") ? raw.slice(raw.indexOf("?") + 1) : raw;
    const params = new DefaultUrlSerializer().parse(`/?${query}`).queryParamMap;
    const role = (queryValueFrom(params, StoredValue.ROLE, CONTACT_US_QUERY_SPECS[StoredValue.ROLE]) || "").trim();
    if (role) {
      result = {
        role,
        redirect: (queryValueFrom(params, StoredValue.REDIRECT, CONTACT_US_QUERY_SPECS[StoredValue.REDIRECT]) || "").trim()
      };
    }
  }
  return result;
}

export function isContactUsHref(href: string): boolean {
  return !!parseContactUsHref(href);
}

export function contactUsRequested(params: Record<string, unknown> | null | undefined): boolean {
  if (!params) {
    return false;
  } else {
    return keys(params).includes(StoredValue.CONTACT_US);
  }
}

export function defaultContactUsLabel(member: CommitteeMember | null, firstNameFromFullName: (fullName: string) => string | null): string {
  let result: string;
  if (!member) {
    result = "Contact us";
  } else {
    const description = (member.description || "").trim().toLowerCase();
    const fullName = (member.fullName || "").trim().toLowerCase();
    const isGenericContactUs = description === "contact us" || fullName === "contact us" || member.type === "contact-us";
    if (isGenericContactUs && !member.contactUsLabel) {
      result = "Contact us";
    } else {
      const fromFullName = member.fullName ? firstNameFromFullName(member.fullName) : null;
      const name = (fromFullName || member.contactUsLabel || member.description || "us").trim();
      if (name.toLowerCase().startsWith("contact ")) {
        result = name;
      } else {
        result = `Contact ${name}`;
      }
    }
  }
  return result;
}

export function contactUsRoleOptionLabel(member: CommitteeMember): string {
  const description = (member.description || "").trim();
  const fullName = (member.fullName || "").trim();
  let result: string;
  if (description && fullName && description !== fullName) {
    result = `${description} (${fullName})`;
  } else {
    result = description || fullName || member.type;
  }
  return result;
}
