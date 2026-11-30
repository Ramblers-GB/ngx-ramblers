import { Resolver } from "dns/promises";
import debug from "debug";
import { envConfig } from "../env-config/env-config";
import {
  INBOX_IMPORT_DEFAULT_PORT,
  INBOX_IMPORT_MAIL_PROVIDERS,
  InboxImportDetectionSource,
  InboxImportHostDetection,
  InboxImportMailProvider,
  InboxImportSignIn
} from "../../../projects/ngx-ramblers/src/app/models/inbox-import.model";

const debugLog = debug(envConfig.logNamespace("inbox-import-host-detection"));
debugLog.enabled = false;

const LOOKUP_TIMEOUT_MS = 4000;
const MAIL_DIRECTORY_URL = "https://autoconfig.thunderbird.net/v1.1/";

interface FoundServer {
  host: string;
  port: number;
}

export function mailDomain(addressOrDomain: string): string | null {
  const domain = (addressOrDomain ?? "").trim().toLowerCase().split("@").pop() ?? "";
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(domain) ? domain : null;
}

function withoutTrailingDot(hostname: string): string {
  return hostname.toLowerCase().replace(/\.$/, "");
}

function matchesSuffix(hostname: string, suffix: string): boolean {
  return hostname === suffix || hostname.endsWith(`.${suffix}`);
}

export function providerForDomain(domain: string): InboxImportMailProvider | null {
  return INBOX_IMPORT_MAIL_PROVIDERS.find(provider => provider.domains.includes(domain)) ?? null;
}

export function providerForMailServers(mailServers: string[]): InboxImportMailProvider | null {
  const hostnames = mailServers.map(withoutTrailingDot);
  return INBOX_IMPORT_MAIL_PROVIDERS.find(provider => provider.mailServerSuffixes
    .some(suffix => hostnames.some(hostname => matchesSuffix(hostname, suffix)))) ?? null;
}

function providerForHost(host: string): InboxImportMailProvider | null {
  return INBOX_IMPORT_MAIL_PROVIDERS.find(provider => provider.host === host) ?? null;
}

function xmlValue(block: string, tag: string): string | null {
  return block.match(new RegExp(`<${tag}>\\s*([^<]+?)\\s*</${tag}>`))?.[1] ?? null;
}

export function serverFromMailDirectory(xml: string, domain: string): FoundServer | null {
  const blocks = xml.match(/<incomingServer\s+type="imap">[\s\S]*?<\/incomingServer>/g) ?? [];
  const secure = blocks.find(block => xmlValue(block, "socketType") === "SSL");
  const hostname = secure ? xmlValue(secure, "hostname") : null;
  return hostname
    ? {host: hostname.replace(/%EMAILDOMAIN%/g, domain).toLowerCase(), port: Number(xmlValue(secure, "port")) || INBOX_IMPORT_DEFAULT_PORT}
    : null;
}

function withTimeout<T>(promise: Promise<T>): Promise<T | null> {
  return Promise.race([
    promise.catch(() => null),
    new Promise<null>(resolve => setTimeout(() => resolve(null), LOOKUP_TIMEOUT_MS))
  ]);
}

async function mailServersFor(domain: string): Promise<string[]> {
  const records = await withTimeout(new Resolver().resolveMx(domain));
  return (records ?? []).sort((first, second) => first.priority - second.priority).map(record => record.exchange);
}

async function serviceRecordServer(domain: string): Promise<FoundServer | null> {
  const records = await withTimeout(new Resolver().resolveSrv(`_imaps._tcp.${domain}`));
  const record = (records ?? [])
    .filter(item => withoutTrailingDot(item.name) !== "")
    .sort((first, second) => first.priority - second.priority)[0];
  return record ? {host: withoutTrailingDot(record.name), port: record.port || INBOX_IMPORT_DEFAULT_PORT} : null;
}

async function mailDirectoryServer(domain: string): Promise<FoundServer | null> {
  const response = await withTimeout(fetch(`${MAIL_DIRECTORY_URL}${encodeURIComponent(domain)}`, {signal: AbortSignal.timeout(LOOKUP_TIMEOUT_MS)}));
  const xml = response?.ok ? await withTimeout(response.text()) : null;
  return xml ? serverFromMailDirectory(xml, domain) : null;
}

function detectionFor(domain: string, provider: InboxImportMailProvider | null, server: FoundServer | null, source: InboxImportDetectionSource | null): InboxImportHostDetection {
  return {
    domain,
    host: server?.host ?? provider?.host ?? null,
    port: server?.port ?? INBOX_IMPORT_DEFAULT_PORT,
    provider: provider?.label ?? null,
    signIn: provider?.signIn ?? InboxImportSignIn.PASSWORD,
    source
  };
}

export async function detectInboxImportHost(addressOrDomain: string): Promise<InboxImportHostDetection | null> {
  const domain = mailDomain(addressOrDomain);
  const knownProvider = domain ? providerForDomain(domain) : null;
  if (!domain) {
    return null;
  } else if (knownProvider) {
    return detectionFor(domain, knownProvider, null, InboxImportDetectionSource.KNOWN_ADDRESS);
  } else {
    const mailServers = await mailServersFor(domain);
    const mailServerProvider = providerForMailServers(mailServers);
    debugLog("domain", domain, "mail servers", mailServers, "provider", mailServerProvider?.label);
    if (mailServerProvider) {
      return detectionFor(domain, mailServerProvider, null, InboxImportDetectionSource.MAIL_SERVERS);
    } else {
      const serviceRecord = await serviceRecordServer(domain);
      if (serviceRecord) {
        return detectionFor(domain, providerForHost(serviceRecord.host), serviceRecord, InboxImportDetectionSource.SERVICE_RECORD);
      } else {
        const directory = await mailDirectoryServer(domain);
        return directory
          ? detectionFor(domain, providerForHost(directory.host), directory, InboxImportDetectionSource.MAIL_DIRECTORY)
          : detectionFor(domain, null, null, null);
      }
    }
  }
}
