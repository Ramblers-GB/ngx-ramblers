import { AddressObject, ParsedMail } from "mailparser";
import { isArray } from "es-toolkit/compat";
import { InboxAddress } from "../../../projects/ngx-ramblers/src/app/models/inbox.model";
import { ParsedMailMessage } from "../../../projects/ngx-ramblers/src/app/models/inbox-import.model";

export function addressesOf(field: AddressObject | AddressObject[] | undefined): InboxAddress[] {
  if (!field) {
    return [];
  } else {
    const objects = isArray(field) ? field : [field];
    return objects.flatMap(object => (object.value ?? [])
      .filter(entry => Boolean(entry.address && entry.address.includes("@")))
      .map(entry => ({name: entry.name?.trim() ? entry.name.trim() : null, email: (entry.address ?? "").trim()})));
  }
}

export function firstAddress(field: AddressObject | AddressObject[] | undefined): InboxAddress | null {
  return addressesOf(field)[0] ?? null;
}

function headerString(value: string | string[] | undefined): string | null {
  if (!value) {
    return null;
  } else if (isArray(value)) {
    return value[0] ?? null;
  } else {
    return value;
  }
}

function referencesOf(value: string | string[] | undefined): string[] {
  if (!value) {
    return [];
  } else if (isArray(value)) {
    return value;
  } else {
    return value.split(/\s+/).filter(Boolean);
  }
}

function dateMillis(date: Date | undefined): number | null {
  const millis = date instanceof Date ? date.getTime() : NaN;
  return Number.isFinite(millis) ? millis : null;
}

export function parsedMailMessage(parsed: ParsedMail, messageId: string | null = parsed.messageId || null): ParsedMailMessage {
  return {
    messageId,
    inReplyTo: headerString(parsed.inReplyTo),
    references: referencesOf(parsed.references),
    from: firstAddress(parsed.from),
    to: addressesOf(parsed.to),
    cc: addressesOf(parsed.cc),
    bcc: addressesOf(parsed.bcc),
    subject: parsed.subject || null,
    html: parsed.html ? String(parsed.html) : null,
    text: parsed.text || null,
    date: dateMillis(parsed.date),
    attachmentCount: parsed.attachments?.length ?? 0
  };
}
