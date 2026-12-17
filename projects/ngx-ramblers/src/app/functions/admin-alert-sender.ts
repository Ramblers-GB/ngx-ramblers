import { CommitteeMember, EmailDerivation } from "../models/committee.model";
import { EmailAddress, Sender } from "../models/mail.model";
import { sendingDomainAuthenticated } from "./committee-senders";
import { normaliseEmail } from "./strings";

export const PLATFORM_ALERT_SENDER_EMAIL = "backup@ngx-ramblers.org.uk";
export const ALERT_SENDER_NAME = "NGX-Ramblers Alerts";
const SUPPORT_ROLE_PATTERNS: RegExp[] = [/ngx.?support|technical.?support|system.?administrator/i, /^\s*support\b/i];
const ALERT_SENDER_ROLE_PATTERNS: RegExp[] = [...SUPPORT_ROLE_PATTERNS, /technical/i, /web.?master|website/i];

function emailDomain(email: string): string {
  return (email.split("@")[1] || "").trim().toLowerCase();
}

export function platformAlertSender(): EmailAddress {
  return {email: PLATFORM_ALERT_SENDER_EMAIL, name: ALERT_SENDER_NAME};
}

export function brevoAcceptsSender(email: string, senders: Sender[], domains: {domainName: string; authenticated?: boolean}[]): boolean {
  return sendingDomainAuthenticated(emailDomain(email), domains)
    || (senders || []).some(sender => sender?.active && normaliseEmail(sender.email) === normaliseEmail(email));
}

function roleText(role: CommitteeMember): string {
  return `${role.type || ""} ${role.description || ""}`;
}

function roleMatching(roles: CommitteeMember[], patterns: RegExp[]): CommitteeMember | null {
  return patterns
    .map(pattern => roles.find(candidate => pattern.test(roleText(candidate))))
    .find(candidate => !!candidate) ?? null;
}

export function supportRoleIn(roles: CommitteeMember[]): CommitteeMember | null {
  return roleMatching(roles || [], SUPPORT_ROLE_PATTERNS);
}

function sendableRole(role: CommitteeMember): boolean {
  return !!role.email && (!role.vacant || role.emailDerivation === EmailDerivation.ROLE);
}

export function adminAlertSender(roles: CommitteeMember[], senders: Sender[], domains: {domainName: string; authenticated?: boolean}[]): EmailAddress {
  const usableRoles = (roles || []).filter(role => sendableRole(role) && brevoAcceptsSender(role.email, senders, domains));
  const role = roleMatching(usableRoles, ALERT_SENDER_ROLE_PATTERNS);
  return role ? {email: role.email, name: ALERT_SENDER_NAME} : platformAlertSender();
}
