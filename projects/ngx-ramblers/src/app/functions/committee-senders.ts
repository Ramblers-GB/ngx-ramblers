import { CommitteeConfig, CONTACT_US_TYPE, CommitteeMember, roleEmailAddresses, roleRecipientMemberIds } from "../models/committee.model";
import { EmailAddress, Sender } from "../models/mail.model";
import { isHostUnderDomain } from "./hosts";
import { emailIsOnDomain, normaliseEmail } from "./strings";
import { isString } from "es-toolkit/compat";

export interface CommitteeSenderPlan {
  name: string;
  email: string;
}

export function committeeSenderDisplayName(role: CommitteeMember, personName: string | null = role.fullName): string {
  const description = (role.description || "").trim();
  const fullName = (personName || "").trim();
  const alreadyInRoleFormat = !!description && fullName.toLowerCase().startsWith(`${description.toLowerCase()} (`);
  if (alreadyInRoleFormat) {
    return fullName;
  } else if (description && fullName && description.toLowerCase() !== fullName.toLowerCase()) {
    const fullNameAlreadyBracketed = fullName.startsWith("(") && fullName.endsWith(")");
    return fullNameAlreadyBracketed ? `${description} ${fullName}` : `${description} (${fullName})`;
  } else {
    return description || fullName;
  }
}

export function committeeSenderNameFor(role: CommitteeMember, requestedName: string | null | undefined, sendingMemberName: string): string {
  const requested = isString(requestedName) ? requestedName.trim() : null;
  const allowed = [committeeSenderDisplayName(role), committeeSenderDisplayName(role, sendingMemberName)];
  return requested !== null && allowed.includes(requested) ? requested : committeeSenderDisplayName(role);
}

export function registeredSenderFor(senders: Sender[], email: string, expectedName: string | null): Sender | null {
  const wanted = normaliseEmail(email);
  const matching = wanted ? (senders ?? []).filter(sender => normaliseEmail(sender?.email) === wanted) : [];
  return matching.find(sender => sender.name === expectedName) ?? matching[0] ?? null;
}

export function committeeSendingRoles(roles: CommitteeMember[], memberId: string | null, replyRoleType: string | null = null): CommitteeMember[] {
  if (!memberId) {
    return [];
  } else {
    const addressed = (roles ?? []).filter(role => !!role.email);
    const held = addressed.filter(role => role.memberId === memberId && !role.vacant);
    const others = addressed.filter(role => !held.includes(role) && ((!!replyRoleType && role.type === replyRoleType)
      || (!role.vacant && role.type !== CONTACT_US_TYPE && roleRecipientMemberIds(role).includes(memberId))));
    return held.concat(others);
  }
}

export function committeeSenderLabel(name: string, email: string): string {
  return name ? `${name} <${email}>` : email;
}

export function committeeRoleRecipientName(role: CommitteeMember, email: string): string {
  return role.description || role.fullName || email;
}

export function committeeRoleEmailAddress(role: CommitteeMember, email: string = role.email): EmailAddress {
  return {name: committeeSenderDisplayName(role), email};
}

export function emailAddressForRole(roles: CommitteeMember[], roleType: string): EmailAddress | null {
  const role = roleType?.trim() ? (roles ?? []).find(item => item?.type === roleType.trim()) : null;
  return role?.email ? committeeRoleEmailAddress(role) : null;
}

export function emailAddressesForRoles(roles: CommitteeMember[], roleTypes: string[]): EmailAddress[] {
  return (roleTypes || [])
    .map(roleType => emailAddressForRole(roles, roleType))
    .filter((address): address is EmailAddress => !!address?.email);
}

export function committeeSenderPlans(committee: CommitteeConfig, domain: string): CommitteeSenderPlan[] {
  const roles: CommitteeMember[] = committee?.roles || [];
  const host = (domain || "").trim().toLowerCase();
  const seen = new Set<string>();
  return roles.reduce<CommitteeSenderPlan[]>((plans, role) => {
    const name = committeeSenderDisplayName(role);
    roleEmailAddresses(role, host).forEach(email => {
      const key = normaliseEmail(email);
      if (key && emailIsOnDomain(email, host) && !seen.has(key)) {
        seen.add(key);
        plans.push({ email, name: name || email });
      }
    });
    return plans;
  }, []);
}

export function missingCommitteeSenders(plans: CommitteeSenderPlan[], existingEmails: string[]): CommitteeSenderPlan[] {
  const existing = new Set((existingEmails || []).map(email => normaliseEmail(email)).filter(Boolean));
  return (plans || []).filter(plan => !existing.has(normaliseEmail(plan.email)));
}

export function sendingDomainAuthenticated(host: string, domains: { domainName: string; authenticated?: boolean }[]): boolean {
  const wanted = (host || "").trim().toLowerCase();
  return (domains || []).some(domain => domain.authenticated && isHostUnderDomain(wanted, domain.domainName));
}

export function unregisteredCommitteeSenders(committee: CommitteeConfig, domain: string, existingEmails: string[]): CommitteeSenderPlan[] {
  const host = (domain || "").trim().toLowerCase();
  const existing = new Set((existingEmails || []).map(email => normaliseEmail(email)).filter(Boolean));
  const seen = new Set<string>();
  return (committee?.roles || []).reduce<CommitteeSenderPlan[]>((plans, role) => {
    if (role.vacant) {
      return plans;
    } else {
      const addresses = roleEmailAddresses(role, host).filter(email => emailIsOnDomain(email, host));
      const alreadyRegistered = addresses.some(email => existing.has(normaliseEmail(email)));
      const primary = addresses.find(email => normaliseEmail(email) === normaliseEmail(role.email)) || addresses[0];
      const key = normaliseEmail(primary);
      if (!alreadyRegistered && key && !seen.has(key)) {
        seen.add(key);
        plans.push({ email: primary, name: committeeSenderDisplayName(role) || primary });
      }
      return plans;
    }
  }, []);
}
