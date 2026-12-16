import { Request } from "express";
import AdmZip from "adm-zip";
import { BREVO_SUPPORTED_ATTACHMENT_EXTENSIONS, EmailAttachment } from "../../../../projects/ngx-ramblers/src/app/models/mail.model";
import { S3_BASE_URL } from "../../../../projects/ngx-ramblers/src/app/models/content-metadata.model";
import { RootFolder } from "../../../../projects/ngx-ramblers/src/app/models/system.model";
import { objectBufferForKey, putBufferDirect } from "../../aws/aws-controllers";
import { contentTypeFrom, isAwsUploadErrorResponse } from "../../aws/aws-utils";
import { meetingCalendarFile, meetingRoomFromAttachmentUrl } from "../../calendar/calendar-controllers";
import { systemConfig } from "../../config/system-config";
import { publicImageBaseUrl } from "../../social/public-base-url";
import { stripTrailingSlash } from "../../../../projects/ngx-ramblers/src/app/functions/strings";
import { generateUid } from "../../shared/string-utils";
import {
  campaignAttachmentFileName,
  zipEntryNames,
  campaignAttachmentsZipFileName
} from "../../../../projects/ngx-ramblers/src/app/functions/email-attachment-names";

const READABLE_ATTACHMENT_FOLDERS: string[] = [RootFolder.emailAttachments, RootFolder.inboxAttachments];

export interface CampaignAttachmentFile {
  name: string;
  content: Buffer;
}

export function attachmentExtensionFromUrl(url: string): string {
  try {
    const pathname = new URL(url).pathname;
    const lastSegment = pathname.split("/").pop() || "";
    const dot = lastSegment.lastIndexOf(".");
    return dot >= 0 ? lastSegment.slice(dot + 1).toLowerCase() : "";
  } catch {
    return "";
  }
}

export function storedAttachmentKeyFromUrl(url: string): string | null {
  try {
    const pathname = new URL(url, "https://attachment.invalid").pathname;
    const marker = `/${S3_BASE_URL}/`;
    const index = pathname.indexOf(marker);
    if (index < 0) {
      return null;
    } else {
      const key = decodeURIComponent(pathname.slice(index + marker.length)).replace(/^\/+/, "");
      return READABLE_ATTACHMENT_FOLDERS.some(folder => key.startsWith(`${folder}/`)) && !key.split("/").includes("..") ? key : null;
    }
  } catch {
    return null;
  }
}

export function campaignAttachmentsToSend(attachments: EmailAttachment[] | null | undefined, attachmentUrl: string | null | undefined): EmailAttachment[] {
  const listed = (attachments || []).filter(attachment => !!attachment?.url);
  if (listed.length > 0) {
    return listed;
  } else if (attachmentUrl) {
    const lastSegment = decodeURIComponent(new URL(attachmentUrl, "https://attachment.invalid").pathname.split("/").pop() || "");
    return [{name: lastSegment, url: attachmentUrl}];
  } else {
    return [];
  }
}

export function zippedAttachments(files: CampaignAttachmentFile[]): Buffer {
  const zip = new AdmZip();
  const entryNames = zipEntryNames(files.map(file => file.name));
  files.forEach((file, index) => zip.addFile(entryNames[index], file.content));
  return zip.toBuffer();
}

export function brevoCanFetchAttachment(url: string): boolean {
  try {
    const hostname = new URL(url).hostname.toLowerCase();
    const localHost = hostname === "localhost" || hostname === "127.0.0.1" || hostname === "0.0.0.0";
    return !localHost && BREVO_SUPPORTED_ATTACHMENT_EXTENSIONS.includes(attachmentExtensionFromUrl(url));
  } catch {
    return false;
  }
}

function readableAttachment(attachment: EmailAttachment): boolean {
  return !!meetingRoomFromAttachmentUrl(attachment.url) || !!storedAttachmentKeyFromUrl(attachment.url);
}

async function attachmentFile(attachment: EmailAttachment, req: Request): Promise<CampaignAttachmentFile> {
  const room = meetingRoomFromAttachmentUrl(attachment.url);
  if (room) {
    const calendar = await meetingCalendarFile(room, req);
    if (!calendar) {
      throw new Error("The meeting calendar attachment could not be generated.");
    } else {
      return {name: campaignAttachmentFileName(attachment.name || calendar.fileName, "ics"), content: Buffer.from(calendar.document, "utf8")};
    }
  } else {
    const key = storedAttachmentKeyFromUrl(attachment.url);
    return {name: campaignAttachmentFileName(attachment.name, attachmentExtensionFromUrl(attachment.url)), content: await objectBufferForKey(key)};
  }
}

async function storedCampaignFile(file: CampaignAttachmentFile, req: Request): Promise<string> {
  const folder = `${RootFolder.emailAttachments}/${generateUid()}`;
  const uploaded = await putBufferDirect(folder, file.name, file.content, contentTypeFrom(file.name));
  if (isAwsUploadErrorResponse(uploaded)) {
    throw new Error(`The attachment ${file.name} could not be stored for sending.`);
  } else {
    const config = await systemConfig();
    const base = stripTrailingSlash(publicImageBaseUrl(req, config));
    return `${base}/${S3_BASE_URL}/${folder}/${encodeURIComponent(file.name)}`;
  }
}

export async function campaignAttachmentUrl(attachments: EmailAttachment[] | null | undefined, attachmentUrl: string | null | undefined, subject: string, req: Request): Promise<string | undefined> {
  const toSend = campaignAttachmentsToSend(attachments, attachmentUrl);
  const unreadable = toSend.filter(attachment => !readableAttachment(attachment));
  if (toSend.length === 0) {
    return undefined;
  } else if (toSend.length === 1 && unreadable.length === 1 && brevoCanFetchAttachment(toSend[0].url)) {
    return toSend[0].url;
  } else if (unreadable.length > 0) {
    throw new Error(toSend.length === 1
      ? `Attach ${toSend[0].name} from your computer so it can be sent.`
      : `Attach ${unreadable.map(attachment => attachment.name).join(", ")} from your computer so it can be sent with the other attachments.`);
  } else {
    const files = await Promise.all(toSend.map(attachment => attachmentFile(attachment, req)));
    if (files.length === 1) {
      return storedCampaignFile(files[0], req);
    } else {
      return storedCampaignFile({name: campaignAttachmentsZipFileName(subject), content: zippedAttachments(files)}, req);
    }
  }
}
