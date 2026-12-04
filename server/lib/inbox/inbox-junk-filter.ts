import { promises as dns } from "dns";
import debug from "debug";
import { uniq } from "es-toolkit/compat";
import { envConfig } from "../env-config/env-config";
import { dateTimeNow } from "../shared/dates";
import { createErrorDebugLog } from "../shared/error-debug-log";
import { emailDomain, normaliseEmail } from "../../../projects/ngx-ramblers/src/app/functions/strings";
import {
  InboxAddress,
  InboxJunkReason,
  InboxJunkSignals,
  InboxJunkVerdict,
  InboxMessage,
  InboxMessageDirection,
  InboxSenderDecision,
  InboxSenderRule,
  InboxSenderRuleScope,
  InboxThreadFolder
} from "../../../projects/ngx-ramblers/src/app/models/inbox.model";
import { inboxSenderRule } from "../mongo/models/inbox-sender-rule";
import { inboxMessage as inboxMessageModel } from "../mongo/models/inbox-message";
import { inboxThread as inboxThreadModel } from "../mongo/models/inbox-thread";
import { member } from "../mongo/models/member";
import { authenticationFailedFromHeaderValues } from "./inbox-message-authentication";

const debugLog = debug(envConfig.logNamespace("inbox:junk-filter"));
debugLog.enabled = true;

const DOMAIN_BLOCKLIST_ZONE = "dbl.spamhaus.org";
const DOMAIN_BLOCKLIST_LISTED_PREFIX = "127.0.1.";
const DOMAIN_BLOCKLIST_REFUSED_PREFIX = "127.255.255.";
const DOMAIN_LOOKUP_TIMEOUT_MILLIS = 2000;
const NOT_LISTED_ERROR_CODES = ["ENOTFOUND", "ENODATA"];
const DOMAIN_BLOCKLIST_REFUSAL_PAUSE_MILLIS = 60 * 60 * 1000;
const domainBlocklistState = {refusedAt: 0};
const errorDebugLog = createErrorDebugLog("inbox:junk-filter");

export const SHARED_MAILBOX_DOMAINS = [
  "aol.com",
  "blueyonder.co.uk",
  "btinternet.com",
  "gmail.com",
  "gmx.co.uk",
  "gmx.com",
  "googlemail.com",
  "hotmail.co.uk",
  "hotmail.com",
  "icloud.com",
  "live.co.uk",
  "live.com",
  "mac.com",
  "mail.com",
  "me.com",
  "msn.com",
  "ntlworld.com",
  "outlook.com",
  "proton.me",
  "protonmail.com",
  "sky.com",
  "talktalk.net",
  "tiscali.co.uk",
  "virginmedia.com",
  "yahoo.co.uk",
  "yahoo.com",
  "zoho.com"
];

const resolver = new dns.Resolver({timeout: DOMAIN_LOOKUP_TIMEOUT_MILLIS, tries: 1});

export function junkVerdict(signals: InboxJunkSignals): InboxJunkVerdict {
  if (signals.addressDecision === InboxSenderDecision.JUNK) {
    return {junk: true, reasons: [InboxJunkReason.DENIED_SENDER]};
  } else if (signals.addressDecision === InboxSenderDecision.NOT_JUNK) {
    return {junk: false, reasons: []};
  } else if (signals.trustedSender && !signals.authenticationFailed) {
    return {junk: false, reasons: []};
  } else if (signals.domainDenied) {
    return {junk: true, reasons: [InboxJunkReason.DENIED_DOMAIN]};
  } else if (signals.authenticationFailed || signals.domainListed) {
    const reasons = [
      signals.blindCopy ? InboxJunkReason.BLIND_COPY : null,
      signals.authenticationFailed ? InboxJunkReason.AUTHENTICATION_FAILED : null,
      signals.domainListed ? InboxJunkReason.DOMAIN_LISTED : null
    ].filter(reason => reason !== null);
    return {junk: true, reasons};
  } else if (signals.blindCopy && signals.catchAllRecipient) {
    return {junk: true, reasons: [InboxJunkReason.BLIND_COPY, InboxJunkReason.CATCH_ALL_RECIPIENT]};
  } else {
    return {junk: false, reasons: []};
  }
}

export function inboundJunkFolder(verdict: InboxJunkVerdict, roleType: string, privateRoleTypes: string[], junkReadable: boolean): InboxThreadFolder {
  return verdict.junk && junkReadable && !privateRoleTypes.includes(roleType) ? InboxThreadFolder.JUNK : InboxThreadFolder.INBOX;
}

export function isWithinDomains(domain: string, domains: Set<string>): boolean {
  return Boolean(domain) && Array.from(domains).some(candidate => domain === candidate || domain.endsWith(`.${candidate}`));
}

export function isBlindCopy(message: InboxMessage, internalEmails: Set<string>, internalDomains: Set<string>): boolean {
  const visibleRecipients: InboxAddress[] = [...(message.to ?? []), ...(message.cc ?? [])];
  return !visibleRecipients
    .map(address => normaliseEmail(address.email))
    .filter(email => email.length > 0)
    .some(email => internalEmails.has(email) || isWithinDomains(emailDomain(email), internalDomains));
}

export function domainWithParents(domain: string): string[] {
  const labels = domain.split(".").filter(label => label.length > 0);
  return labels.slice(0, Math.max(labels.length - 1, 0)).map((_label, index) => labels.slice(index).join("."));
}

export function domainBlocklistListed(addresses: string[]): boolean {
  return addresses.some(address => address.startsWith(DOMAIN_BLOCKLIST_LISTED_PREFIX));
}

export function senderRuleRefusal(scope: InboxSenderRuleScope, value: string, internalEmails: Set<string>, internalDomains: Set<string>): string | null {
  if (!value) {
    return "no sender address";
  } else if (scope === InboxSenderRuleScope.ADDRESS && (internalEmails.has(value) || isWithinDomains(emailDomain(value), internalDomains))) {
    return `${value} is one of this site's own addresses`;
  } else if (scope === InboxSenderRuleScope.DOMAIN && isWithinDomains(value, internalDomains)) {
    return `${value} is this site's own domain`;
  } else if (scope === InboxSenderRuleScope.DOMAIN && SHARED_MAILBOX_DOMAINS.includes(value)) {
    return `${value} is shared by many people, so only the sender's own address can be marked as junk`;
  } else {
    return null;
  }
}

export function senderRuleValue(scope: InboxSenderRuleScope, senderEmail: string): string {
  const email = normaliseEmail(senderEmail);
  return scope === InboxSenderRuleScope.DOMAIN ? emailDomain(email) : email;
}

export async function rememberSenderDecision(tenantSlug: string, scope: InboxSenderRuleScope, value: string, decision: InboxSenderDecision, memberId: string | null): Promise<void> {
  await inboxSenderRule.updateOne(
    {tenantSlug, scope, value},
    {$set: {decision, updatedAt: dateTimeNow().toMillis(), updatedByMemberId: memberId}},
    {upsert: true}
  );
  debugLog("remembered %s %s as %s", scope, value, decision);
}

export function domainBlocklistRefused(addresses: string[]): boolean {
  return addresses.some(address => address.startsWith(DOMAIN_BLOCKLIST_REFUSED_PREFIX));
}

function domainBlocklistPaused(): boolean {
  return domainBlocklistState.refusedAt > 0 && dateTimeNow().toMillis() - domainBlocklistState.refusedAt < DOMAIN_BLOCKLIST_REFUSAL_PAUSE_MILLIS;
}

async function domainListed(domain: string): Promise<boolean> {
  return domain && !domainBlocklistPaused()
    ? resolver.resolve4(`${domain}.${DOMAIN_BLOCKLIST_ZONE}`)
      .then(addresses => {
        if (domainBlocklistRefused(addresses)) {
          domainBlocklistState.refusedAt = dateTimeNow().toMillis();
          errorDebugLog("the public spam list refused a lookup for %s (answer %o), so that check is off for the next hour. Spamhaus refuses lookups made through public DNS resolvers.", domain, addresses);
        }
        return domainBlocklistListed(addresses);
      })
      .catch(error => {
        const code = (error as NodeJS.ErrnoException).code ?? "";
        if (!NOT_LISTED_ERROR_CODES.includes(code)) {
          debugLog("domain blocklist lookup failed for %s: %s", domain, (error as Error).message);
        }
        return false;
      })
    : false;
}

async function senderRules(tenantSlug: string, sender: string, domain: string): Promise<{addressDecision: InboxSenderDecision | null; domainDenied: boolean}> {
  const domains = domainWithParents(domain);
  const rules = await inboxSenderRule.find({
    tenantSlug,
    $or: [
      {scope: InboxSenderRuleScope.ADDRESS, value: sender},
      {scope: InboxSenderRuleScope.DOMAIN, value: {$in: domains}}
    ]
  }).lean() as InboxSenderRule[];
  const addressRule = rules.find(rule => rule.scope === InboxSenderRuleScope.ADDRESS);
  return {
    addressDecision: addressRule?.decision ?? null,
    domainDenied: rules.some(rule => rule.scope === InboxSenderRuleScope.DOMAIN && rule.decision === InboxSenderDecision.JUNK)
  };
}

async function trustedSender(message: InboxMessage, sender: string, internalEmails: Set<string>, internalDomains: Set<string>): Promise<boolean> {
  if (!sender) {
    return false;
  } else if (internalEmails.has(sender) || isWithinDomains(emailDomain(sender), internalDomains)) {
    return true;
  } else {
    const senderAddresses = {$in: uniq([sender, (message.from?.email ?? "").trim()].filter(address => address.length > 0))};
    const referencedMessageIds = [message.inReplyTo, ...(message.references ?? [])].filter(messageId => Boolean(messageId));
    const [isMember, writtenTo, continuesConversation] = await Promise.all([
      member.exists({email: senderAddresses}),
      inboxMessageModel.exists({direction: InboxMessageDirection.OUTBOUND, $or: [{"to.email": senderAddresses}, {"cc.email": senderAddresses}]}),
      referencedMessageIds.length > 0
        ? inboxThreadModel.exists({messageIds: {$in: referencedMessageIds}, folder: {$ne: InboxThreadFolder.JUNK}})
        : null
    ]);
    return Boolean(isMember || writtenTo || continuesConversation);
  }
}

export async function inboundJunkVerdict(tenantSlug: string, message: InboxMessage, authenticationHeaderValues: string[], internalEmails: Set<string>, internalDomains: Set<string>, catchAllRecipient: boolean): Promise<InboxJunkVerdict> {
  const sender = normaliseEmail(message.from?.email ?? "");
  const domain = emailDomain(sender);
  const authenticationFailed = authenticationFailedFromHeaderValues(authenticationHeaderValues);
  const [rules, trusted] = await Promise.all([
    senderRules(tenantSlug, sender, domain),
    trustedSender(message, sender, internalEmails, internalDomains)
  ]);
  const settled = rules.addressDecision !== null || (trusted && !authenticationFailed) || rules.domainDenied;
  const signals: InboxJunkSignals = {
    addressDecision: rules.addressDecision,
    domainDenied: rules.domainDenied,
    trustedSender: trusted,
    blindCopy: isBlindCopy(message, internalEmails, internalDomains),
    catchAllRecipient,
    authenticationFailed,
    domainListed: settled ? false : await domainListed(domain)
  };
  const verdict = junkVerdict(signals);
  debugLog("junk verdict for %s from %s: %o (signals %o)", message.messageId, sender, verdict, signals);
  return verdict;
}
