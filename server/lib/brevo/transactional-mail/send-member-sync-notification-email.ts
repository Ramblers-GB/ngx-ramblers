import debug from "debug";
import { envConfig } from "../../env-config/env-config";
import * as config from "../../mongo/controllers/config";
import * as transforms from "../../mongo/controllers/transforms";
import { ConfigKey } from "../../../../projects/ngx-ramblers/src/app/models/config.model";
import { EmailAddress, EmailTemplateName, NotificationConfig, SendPurpose, SendSmtpEmailRequest } from "../../../../projects/ngx-ramblers/src/app/models/mail.model";
import { bannerImageSource } from "./send-member-bulk-load-digest-email";
import { emailAddressForRole } from "../../../../projects/ngx-ramblers/src/app/functions/committee-senders";
import { resolveAccentColor } from "../../../../projects/ngx-ramblers/src/app/models/email-accent-palette.model";
import { CommitteeConfig, CommitteeMember } from "../../../../projects/ngx-ramblers/src/app/models/committee.model";

import { SystemConfig } from "../../../../projects/ngx-ramblers/src/app/models/system.model";
import { BannerConfig } from "../../../../projects/ngx-ramblers/src/app/models/banner-configuration.model";
import { banner } from "../../mongo/models/banner";
import { Member } from "../../../../projects/ngx-ramblers/src/app/models/member.model";
import {
  MemberSyncNotification,
  MemberSyncNotificationEmailOutcome,
  MemberSyncNotificationEmailPreview,
  MemberSyncNotificationResolution
} from "../../../../projects/ngx-ramblers/src/app/models/member-sync-notification.model";
import { sendTransactionalEmailRequest } from "./send-transactional-mail";
import { performTemplateSubstitution } from "../common/messages";
import { signoffHtmlForConfig } from "./signoff-names";
import { logBrevoError } from "../common/error-log";
import { ramblersAccountMergeFields } from "../../../../projects/ngx-ramblers/src/app/models/ramblers-legal.model";
import { configuredBrevo } from "../brevo-config";
import { notificationConfig } from "../../mongo/models/notification-config";
import { AdminProfilePath } from "../../../../projects/ngx-ramblers/src/app/models/admin-route-paths.model";
import { appliedFromHeadOfficeHelpHtml } from "../../../../projects/ngx-ramblers/src/app/models/ramblers-account.model";
import { joinNotificationSubject } from "../../../../projects/ngx-ramblers/src/app/functions/notification-subject";

const messageType = "brevo:send-member-sync-notification-email";
const debugLog: debug.Debugger = debug(envConfig.logNamespace(messageType));
debugLog.enabled = false;

const TEMPLATE_NAME = EmailTemplateName.MEMBER_SYNC_NOTIFICATION;

function humaniseFieldName(fieldName: string): string {
  const spaced = fieldName.replace(/([A-Z])/g, " $1").replace(/[_-]/g, " ").trim();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

function displayValue(value: string | null, fallback: string): string {
  return value === null || value === undefined || value === "" ? fallback : value;
}

function resolutionLabel(resolution: MemberSyncNotificationResolution): string {
  return resolution === MemberSyncNotificationResolution.APPLIED_FROM_HEAD_OFFICE
    ? "Applied locally (from Head office)"
    : "Kept (you may want to review)";
}

function buildSubject(notifConfig: NotificationConfig, params: any): string {
  const resolveParameter = (parameter: string): string | null =>
    parameter ? parameter.split(".").reduce((value: any, key: string) => value?.[key], params) : null;
  const prefix = resolveParameter(notifConfig.subject?.prefixParameter);
  const suffix = resolveParameter(notifConfig.subject?.suffixParameter);
  return joinNotificationSubject([prefix, notifConfig.subject?.text, suffix]);
}

function buildBodyHtml(notifications: MemberSyncNotification[], contactDetailsUrl: string): string {
  const rows = notifications.map(notification => `
    <tr>
      <td style="padding:6px 10px;border:1px solid #dddddd;">${humaniseFieldName(notification.fieldName)}</td>
      <td style="padding:6px 10px;border:1px solid #dddddd;">${displayValue(notification.localValue, "(not held)")}</td>
      <td style="padding:6px 10px;border:1px solid #dddddd;">${displayValue(notification.headOfficeValue, "(not provided)")}</td>
      <td style="padding:6px 10px;border:1px solid #dddddd;">${resolutionLabel(notification.resolution)}</td>
    </tr>`).join("");
  const appliedFields = notifications.filter(notification => notification.resolution === MemberSyncNotificationResolution.APPLIED_FROM_HEAD_OFFICE);
  const keptFields = notifications.filter(notification => notification.resolution === MemberSyncNotificationResolution.KEPT_LOCAL_DIVERGENCE);
  const appliedParagraph = appliedFields.length > 0
    ? appliedFromHeadOfficeHelpHtml()
    : "";
  const keptParagraph = keptFields.length > 0
    ? "<p>The fields marked <strong>Kept (you may want to review)</strong> still differ from what Head office holds. If our value is right, please update your details with Ramblers by logging in to your account at <a href=\"https://www.ramblers.org.uk\">ramblers.org.uk</a>, so both match. If Head office's value is right, update your details with us using the button below.</p>"
    : "";
  return `
    <p>We have compared your membership details with the records held at Ramblers Head office and found the following differences:</p>
    <table role="presentation" style="border-collapse:collapse;width:100%;margin:12px 0;">
      <thead>
        <tr>
          <th style="padding:6px 10px;border:1px solid #dddddd;text-align:left;">Field</th>
          <th style="padding:6px 10px;border:1px solid #dddddd;text-align:left;">What we held</th>
          <th style="padding:6px 10px;border:1px solid #dddddd;text-align:left;">What Head office says</th>
          <th style="padding:6px 10px;border:1px solid #dddddd;text-align:left;">Resolution</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
    ${appliedParagraph}
    ${keptParagraph}
    <p style="margin:18px 0;">
      <a href="${contactDetailsUrl}" style="display:inline-block;padding:10px 18px;background-color:#ec6a09;color:#ffffff;text-decoration:none;border-radius:4px;">Review your details</a>
    </p>`;
}

async function memberSyncNotificationConfig(configId: string | undefined): Promise<NotificationConfig | null> {
  return configId
    ? notificationConfig.findById(configId).lean().then(doc => doc ? transforms.toObjectWithId(doc) as NotificationConfig : null)
    : null;
}

function emailProblem(member: Member, notifications: MemberSyncNotification[], configId: string | undefined, notifConfig: NotificationConfig | null, sender: EmailAddress | null): string | null {
  if (!member || notifications.length === 0) {
    return "No differences to tell this member about";
  } else if (!member.email) {
    return "No email address on file";
  } else if (!configId) {
    return "No member sync notification email is chosen in Mail settings";
  } else if (!notifConfig) {
    return "The member sync notification email chosen in Mail settings no longer exists";
  } else if (!sender) {
    return `No email address for the sender role ${notifConfig.senderRole}`;
  } else {
    return null;
  }
}

async function emailRequestFor(member: Member, notifications: MemberSyncNotification[], notifConfig: NotificationConfig, committeeRoles: CommitteeMember[], sender: EmailAddress): Promise<SendSmtpEmailRequest> {
  const systemConfigDoc = await config.queryKey(ConfigKey.SYSTEM);
  const systemCfg: SystemConfig = systemConfigDoc?.value;
  const replyTo = emailAddressForRole(committeeRoles, notifConfig.replyToRole) || sender;
  const groupHref = systemCfg?.group?.href || "";
  const allBanners: BannerConfig[] = await banner.find({}).lean().then(docs => docs.map(transforms.toObjectWithId));
  const contactDetailsUrl = `${groupHref}/${AdminProfilePath.CONTACT_DETAILS}`;
  const firstName = member.firstName || member.displayName?.split(" ")?.[0] || "there";
  const params = {
    messageMergeFields: {
      subject: "",
      BANNER_IMAGE_SOURCE: bannerImageSource(allBanners, notifConfig.bannerId, groupHref),
      ADDRESS_LINE: `Hi ${firstName},`,
      BODY_CONTENT: buildBodyHtml(notifications, contactDetailsUrl),
      BODY_CONTENT_BOTTOM: signoffHtmlForConfig(notifConfig, committeeRoles, groupHref),
      ACCENT_COLOR: resolveAccentColor(notifConfig?.accentColor),
    },
    memberMergeFields: {
      FULL_NAME: `${member.firstName || ""} ${member.lastName || ""}`.trim() || member.displayName || "",
      EMAIL: member.email,
      FNAME: member.firstName || "",
      LNAME: member.lastName || "",
      MEMBER_NUM: member.membershipNumber || "",
      USERNAME: "",
      PW_RESET: "",
      MEMBER_EXP: "",
    },
    systemMergeFields: {
      APP_SHORTNAME: systemCfg?.group?.shortName || "",
      APP_LONGNAME: systemCfg?.group?.longName || "",
      APP_URL: groupHref,
      PW_RESET_LINK: "",
      FACEBOOK_URL: systemCfg?.externalSystems?.facebook?.groupUrl || "",
      TWITTER_URL: systemCfg?.externalSystems?.twitter?.groupUrl || "",
      INSTAGRAM_URL: systemCfg?.externalSystems?.instagram?.groupUrl || "",
    },
    accountMergeFields: ramblersAccountMergeFields(),
  };
  const subject = buildSubject(notifConfig, params);
  params.messageMergeFields.subject = subject;
  return {
    subject,
    sender,
    to: [{email: member.email, name: params.memberMergeFields.FULL_NAME}],
    replyTo,
    params,
    templateName: TEMPLATE_NAME
  };
}

export async function memberSyncNotificationEmailRequest(member: Member, notifications: MemberSyncNotification[]): Promise<MemberSyncNotificationEmailOutcome> {
  const brevoConfig = await configuredBrevo();
  const configId = brevoConfig?.memberSyncNotificationConfigId;
  const notifConfig = await memberSyncNotificationConfig(configId);
  const committeeConfigDoc = await config.queryKey(ConfigKey.COMMITTEE);
  const committeeRoles: CommitteeMember[] = (committeeConfigDoc?.value as CommitteeConfig)?.roles || [];
  const sender = notifConfig ? emailAddressForRole(committeeRoles, notifConfig.senderRole) : null;
  const problem = emailProblem(member, notifications, configId, notifConfig, sender);
  const request = problem ? null : await emailRequestFor(member, notifications, notifConfig, committeeRoles, sender);
  return {request, problem};
}

export async function sendMemberSyncNotificationEmail(member: Member, notifications: MemberSyncNotification[]): Promise<boolean> {
  const {request, problem} = await memberSyncNotificationEmailRequest(member, notifications);
  if (problem) {
    debugLog("not sending member sync notification email for", member?.id, ":", problem);
  }
  return request
    ? sendTransactionalEmailRequest(request, debugLog, undefined, SendPurpose.MEMBER_SYNC_NOTIFICATION)
      .then(() => {
        debugLog("member sync notification email sent to", member.email, "for", notifications.length, "fields");
        return true;
      })
      .catch((error: any) => {
        logBrevoError(messageType, error, {email: member.email});
        debugLog("error sending member sync notification email:", error?.body || error?.message || error);
        return false;
      })
    : false;
}

export async function previewMemberSyncNotificationEmail(member: Member, notifications: MemberSyncNotification[]): Promise<MemberSyncNotificationEmailPreview> {
  const {request, problem} = await memberSyncNotificationEmailRequest(member, notifications);
  const rendered = request ? await performTemplateSubstitution(request, {}, debugLog, false, true) : null;
  return {
    memberId: member?.id ?? null,
    subject: request?.subject ?? null,
    toEmail: member?.email ?? null,
    toName: request?.to?.[0]?.name ?? null,
    senderEmail: request?.sender?.email ?? null,
    replyToEmail: request?.replyTo?.email ?? null,
    htmlContent: rendered?.htmlContent ?? null,
    problem,
    fieldCount: notifications.length
  };
}
