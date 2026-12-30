import debug from "debug";
import { Brevo } from "@getbrevo/brevo";
import { isArray, isString, uniqBy, values } from "es-toolkit/compat";
import { escapeHtml, validEmail } from "../../../projects/ngx-ramblers/src/app/functions/strings";
import { UIDateFormat } from "../../../projects/ngx-ramblers/src/app/models/date-format.model";
import { dateTimeNow } from "../shared/dates";
import {
  ADMIN_ALERT_AUDIENCES,
  AdminAlertAudience,
  AdminAlertRecipient,
  AdminAlertAudienceRecipients,
  AdminAlertsConfiguration
} from "../../../projects/ngx-ramblers/src/app/models/admin-alerts.model";
import { RecipientAddressMode } from "../../../projects/ngx-ramblers/src/app/models/email-composer.model";
import { ConfigKey } from "../../../projects/ngx-ramblers/src/app/models/config.model";
import { envConfig } from "../env-config/env-config";
import { systemConfig } from "../config/system-config";
import { siteBaseUrl } from "../config/site-base-url";
import * as config from "../mongo/controllers/config";
import { brevoClient } from "../brevo/brevo-config";
import { scheduleBrevo } from "../brevo/common/rate-limiting";
import { assertSendAllowed } from "../brevo/send-permission";
import { EmailAddress, Sender, SendPurpose } from "../../../projects/ngx-ramblers/src/app/models/mail.model";
import { BrevoClient } from "@getbrevo/brevo";
import { CommitteeConfig } from "../../../projects/ngx-ramblers/src/app/models/committee.model";
import { listDomains } from "../brevo/domains/domain-management";
import { adminAlertSender, platformAlertSender } from "../../../projects/ngx-ramblers/src/app/functions/admin-alert-sender";
const debugLog = debug(envConfig.logNamespace("admin-alerts"));
debugLog.enabled = true;

export interface AdminAlertEmailRequest {
  subject: string;
  htmlContent: string;
  category?: string;
  audiences?: AdminAlertAudience[];
  recipients?: AdminAlertRecipient[];
}

export interface AdminIncidentEmail {
  site?: string;
  title: string;
  intro: string;
  items: { label: string; value: string }[];
  message: string;
  details?: string | null;
  actionUrl?: string | null;
  actionLabel?: string;
  actionHint?: string;
  actionFooter?: string;
}

export function buildAdminIncidentHtml(incident: AdminIncidentEmail): string {
  const detectedAt = dateTimeNow().toFormat(UIDateFormat.DISPLAY_DATE_AND_TIME);
  const detailsBlock = incident.details
    ? `<h3>Details</h3><pre style="background-color:#fee2e2;padding:10px;border-radius:4px;overflow-x:auto;white-space:pre-wrap;">${escapeHtml(incident.details)}</pre>`
    : "";
  const actionLabel = incident.actionLabel || "Open admin";
  const actionHint = incident.actionHint || "the admin page";
  const actionFooter = incident.actionFooter || "for more.";
  const actionsBlock = incident.actionUrl
    ? `<p style="margin-top:1.25em;">
         <a href="${escapeHtml(incident.actionUrl)}" style="display:inline-block;background:#c05711;color:#fff;text-decoration:none;padding:10px 16px;border-radius:4px;font-weight:600;">
           ${escapeHtml(actionLabel)}
         </a>
       </p>
       <p style="color:#666;font-size:0.9em;">
         Or go to
         <a href="${escapeHtml(incident.actionUrl)}" style="color:#c05711;">${escapeHtml(actionHint)}</a>
         ${escapeHtml(actionFooter)}
       </p>`
    : `<p style="color:#666;font-size:0.9em;">Check ${escapeHtml(actionHint)} ${escapeHtml(actionFooter)}</p>`;
  const siteItem = incident.site ? [{label: "Site", value: incident.site}] : [];
  const items = [...siteItem, ...incident.items].map(item => `<li><strong>${escapeHtml(item.label)}:</strong> ${escapeHtml(item.value)}</li>`).join("");
  return `
    <html>
      <body style="font-family: Arial, sans-serif; color: #333;">
        <h2 style="color: #dc2626;">${escapeHtml(incident.title)}</h2>
        <p>${escapeHtml(incident.intro)}</p>
        <ul>
          ${items}
          <li><strong>Detected:</strong> ${escapeHtml(detectedAt)} (Europe/London)</li>
        </ul>
        <p>${escapeHtml(incident.message)}</p>
        ${detailsBlock}
        ${actionsBlock}
      </body>
    </html>
  `;
}

export function alertSiteName(group: { longName?: string; shortName?: string } | null | undefined, environmentName: string): string {
  return group?.longName?.trim() || group?.shortName?.trim() || environmentName;
}

export function siteTaggedSubject(subject: string, siteName: string): string {
  return `[NGX ${siteName}] ${subject}`;
}

async function currentSiteName(): Promise<string> {
  try {
    return alertSiteName((await systemConfig())?.group, envConfig.env);
  } catch (error: any) {
    debugLog("Could not read the site name for an alert:", error?.message || error);
    return envConfig.env;
  }
}

async function currentSiteDescription(): Promise<string> {
  const name = await currentSiteName();
  const url = await siteBaseUrl().catch(() => "");
  return url ? `${name} (${url})` : name;
}

export async function notifyAdminIncident(request: AdminIncidentEmail & { subject: string; category: string; audiences?: AdminAlertAudience[]; recipients?: AdminAlertRecipient[] }): Promise<boolean> {
  return sendAdminAlertEmail({
    subject: request.subject,
    htmlContent: buildAdminIncidentHtml({...request, site: request.site ?? await currentSiteDescription()}),
    category: request.category,
    audiences: request.audiences,
    recipients: request.recipients
  });
}

export function normalisedAlertRecipients(value: unknown): AdminAlertRecipient[] {
  const entries: Partial<AdminAlertRecipient>[] = isArray(value) ? value : [];
  return uniqBy(entries
    .map(entry => ({email: isString(entry?.email) ? entry.email.trim() : "", name: isString(entry?.name) ? entry.name.trim() : "", ...(entry?.exactAddress === true ? {exactAddress: true} : {})}))
    .filter(recipient => validEmail(recipient.email)), recipient => recipient.email.toLowerCase());
}

export function adminAlertAudience(value: unknown): AdminAlertAudience {
  return values(AdminAlertAudience).find(audience => audience === value) || AdminAlertAudience.OPERATIONS;
}

async function adminAlertsConfiguration(): Promise<Partial<AdminAlertsConfiguration>> {
  const document = await config.queryKey(ConfigKey.ADMIN_ALERTS);
  return (document?.value as AdminAlertsConfiguration | null) || {};
}

export async function configuredAdminAlertRecipients(audience: AdminAlertAudience = AdminAlertAudience.OPERATIONS): Promise<AdminAlertRecipient[]> {
  try {
    const value = await adminAlertsConfiguration();
    return normalisedAlertRecipients(value[ADMIN_ALERT_AUDIENCES[audience].field]);
  } catch (error: any) {
    debugLog(`Failed to load ${audience} alert recipients:`, error?.message || error);
    return [];
  }
}

export function adminAlertAddressMode(value: unknown): RecipientAddressMode {
  return value === RecipientAddressMode.PERSONAL ? RecipientAddressMode.PERSONAL : RecipientAddressMode.COMMITTEE_ROLE;
}

export async function configuredAdminAlertAudience(audience: AdminAlertAudience = AdminAlertAudience.OPERATIONS): Promise<AdminAlertAudienceRecipients> {
  const value = await adminAlertsConfiguration();
  return {
    recipients: normalisedAlertRecipients(value[ADMIN_ALERT_AUDIENCES[audience].field]),
    recipientAddressMode: adminAlertAddressMode(value.recipientAddressModes?.[audience])
  };
}

export async function setAdminAlertRecipients(value: unknown, audience: AdminAlertAudience = AdminAlertAudience.OPERATIONS, addressMode?: unknown): Promise<AdminAlertAudienceRecipients> {
  const recipients = normalisedAlertRecipients(value);
  const recipientAddressMode = adminAlertAddressMode(addressMode);
  const existing = await adminAlertsConfiguration();
  await config.createOrUpdateKey(ConfigKey.ADMIN_ALERTS, {
    ...existing,
    recipients: existing.recipients || [],
    [ADMIN_ALERT_AUDIENCES[audience].field]: recipients,
    recipientAddressModes: {...existing.recipientAddressModes, [audience]: recipientAddressMode}
  } satisfies AdminAlertsConfiguration);
  return {recipients, recipientAddressMode};
}

async function audienceRecipients(audience: AdminAlertAudience): Promise<AdminAlertRecipient[]> {
  const recipients = await configuredAdminAlertRecipients(audience);
  const fallback = ADMIN_ALERT_AUDIENCES[audience].fallback;
  return recipients.length === 0 && fallback ? audienceRecipients(fallback) : recipients;
}

export async function alertRecipientsFor(audiences: AdminAlertAudience[]): Promise<AdminAlertRecipient[]> {
  const recipients = await Promise.all(audiences.map(audience => audienceRecipients(audience)));
  return uniqBy(recipients.flat(), recipient => recipient.email.toLowerCase());
}

async function alertSenderFor(client: BrevoClient): Promise<EmailAddress> {
  try {
    const [senderResponse, domains] = await Promise.all([
      scheduleBrevo(() => client.senders.getSenders()),
      listDomains(client)
    ]);
    const committee = (await config.queryKey(ConfigKey.COMMITTEE))?.value as CommitteeConfig | null;
    return adminAlertSender(committee?.roles || [], (senderResponse.senders ?? []) as Sender[], domains);
  } catch (error: any) {
    debugLog("Could not read the Brevo senders for an alert, using the platform sender:", error?.message || error);
    return platformAlertSender();
  }
}

async function adminAlertRecipients(request: AdminAlertEmailRequest): Promise<Brevo.SendTransacEmailRequest["to"]> {
  const recipients = request.recipients?.length ? request.recipients : await alertRecipientsFor(request.audiences?.length ? request.audiences : [AdminAlertAudience.OPERATIONS]);
  return recipients.map(recipient => recipient.name ? {email: recipient.email, name: recipient.name} : {email: recipient.email});
}

export async function sendAdminAlertEmail(request: AdminAlertEmailRequest): Promise<boolean> {
  const category = request.category || "general";
  try {
    const subject = siteTaggedSubject(request.subject, await currentSiteName());
    const recipients = await adminAlertRecipients(request);
    if (!envConfig.production) {
      debugLog(`Skipping admin alert (${category}) - ${envConfig.env} server, alerts are only emailed from deployed environments: ${subject}`);
      return false;
    } else if (recipients.length === 0) {
      debugLog(`No admin alert emails configured - not emailing (${category}): ${subject}`);
      return false;
    } else {
      await assertSendAllowed(SendPurpose.ADMIN_ALERT, {subject, recipientCount: recipients.length});
      const client = await brevoClient();
      const sendSmtpEmail: Brevo.SendTransacEmailRequest = {
        subject,
        sender: await alertSenderFor(client),
        to: recipients,
        htmlContent: request.htmlContent
      };
      await scheduleBrevo(() => client.transactionalEmails.sendTransacEmail(sendSmtpEmail));
      debugLog(`Admin alert emailed to ${recipients.map(recipient => recipient.email).join(", ")} (${category}): ${subject}`);
      return true;
    }
  } catch (error: any) {
    debugLog(`Failed to email admin alert (${category}):`, error?.message || error);
    return false;
  }
}
