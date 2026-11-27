import { MessageAuthentication } from "./gmail-inbox.model";

export const AUTHENTICATION_RESULT_HEADERS = ["authentication-results", "arc-authentication-results"];

function combinedResults(headerValues: string[]): string {
  return headerValues.map(value => (value ?? "").toLowerCase()).join(" ; ");
}

function hasResult(combined: string, method: string, result: string): boolean {
  return new RegExp(`\\b${method}=${result}\\b`).test(combined);
}

export function authenticationFromHeaderValues(headerValues: string[]): MessageAuthentication {
  const combined = combinedResults(headerValues);
  return {dmarcPass: hasResult(combined, "dmarc", "pass"), dkimPass: hasResult(combined, "dkim", "pass"), spfPass: hasResult(combined, "spf", "pass")};
}

export function authenticationFailedFromHeaderValues(headerValues: string[]): boolean {
  const combined = combinedResults(headerValues);
  if (hasResult(combined, "dmarc", "pass")) {
    return false;
  } else if (hasResult(combined, "dmarc", "fail")) {
    return true;
  } else {
    return hasResult(combined, "spf", "fail") && !hasResult(combined, "dkim", "pass");
  }
}
