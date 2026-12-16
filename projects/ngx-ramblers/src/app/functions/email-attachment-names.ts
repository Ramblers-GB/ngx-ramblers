import {EmailAttachment} from "../models/mail.model";

const DEFAULT_ZIP_NAME = "Attachments";

const FILE_TYPE = /^(?=.*[a-z])[a-z0-9]{1,5}$/;

function extensionOf(name: string): string {
  const dot = name.lastIndexOf(".");
  const extension = dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
  return FILE_TYPE.test(extension) ? extension : "";
}

function sentExtensionFromUrl(url: string): string {
  try {
    const pathname = new URL(url, "https://attachment.invalid").pathname;
    const lastSegment = pathname.split("/").pop() || "";
    const dot = lastSegment.lastIndexOf(".");
    return dot >= 0 ? lastSegment.slice(dot + 1).toLowerCase() : /^\/api\/calendar\/meeting\//i.test(pathname) ? "ics" : "";
  } catch {
    return "";
  }
}

function safeStem(text: string): string {
  return (text || "")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9._()-]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^[-.]+|[-.]+$/g, "");
}

export function campaignAttachmentFileName(name: string, storedFileType = ""): string {
  const trimmed = (name || "").trim();
  const storedType = storedFileType.toLowerCase();
  const ownType = extensionOf(trimmed);
  const extension = storedType || ownType;
  const nameEndsWithType = !!ownType && (!storedType || ownType === storedType);
  const stem = safeStem(nameEndsWithType ? trimmed.slice(0, trimmed.lastIndexOf(".")) : trimmed) || DEFAULT_ZIP_NAME;
  return extension ? `${stem}.${extension}` : stem;
}

function numberedName(name: string, number: number): string {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? `${name.slice(0, dot)} (${number})${name.slice(dot)}` : `${name} (${number})`;
}

function unusedEntryName(name: string, used: Set<string>): string {
  const candidates = Array.from({length: used.size + 1}, (_, index) => index === 0 ? name : numberedName(name, index + 1));
  return candidates.find(candidate => !used.has(candidate));
}

export function zipEntryNames(names: string[]): string[] {
  return names.reduce((entries, name) => [...entries, unusedEntryName(name, new Set(entries))], [] as string[]);
}

export function campaignAttachmentZipEntryNames(attachments: EmailAttachment[]): string[] {
  return zipEntryNames((attachments || [])
    .filter(attachment => !!attachment?.url)
    .map(attachment => campaignAttachmentFileName(attachment.name, sentExtensionFromUrl(attachment.url))));
}

export function campaignAttachmentsZipFileName(subject: string): string {
  return `${safeStem(subject) || DEFAULT_ZIP_NAME}.zip`;
}

export function campaignAttachmentSentName(attachments: EmailAttachment[], subject: string): string | null {
  const listed = (attachments || []).filter(attachment => !!attachment?.url);
  if (listed.length === 0) {
    return null;
  } else if (listed.length === 1) {
    return campaignAttachmentFileName(listed[0].name, sentExtensionFromUrl(listed[0].url));
  } else {
    return campaignAttachmentsZipFileName(subject);
  }
}
