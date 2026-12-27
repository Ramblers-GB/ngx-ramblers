import { isArray, isBoolean, isString, maxBy } from "es-toolkit/compat";
import {
  EMAIL_SIGNATURE_MAX_LENGTH,
  EMAIL_SIGNATURE_NAME_MAX_LENGTH,
  EMAIL_SIGNATURES_MAX,
  EmailSignature
} from "../models/member.model";

const QUOTE_HEADING = /^(?:>[ \t]*On .+ wrote:|[\\\- \t]*Forwarded message[\\\- \t]*$)/m;

function quoteStart(text: string, quotedMarkdown: string | null): number {
  const exact = quotedMarkdown ? text.indexOf(quotedMarkdown) : -1;
  return exact >= 0 ? exact : text.search(QUOTE_HEADING);
}

export function markdownWithSignature(body: string, signature: string | null | undefined, quotedMarkdown: string | null = null): string {
  const trimmedSignature = (signature ?? "").trim();
  const text = body ?? "";
  if (!trimmedSignature) {
    return text;
  } else {
    const quoteIndex = quoteStart(text, quotedMarkdown);
    if (quoteIndex >= 0) {
      return `${text.substring(0, quoteIndex)}${trimmedSignature}\n\n${text.substring(quoteIndex)}`;
    } else if (!text.trim()) {
      return `\n\n${trimmedSignature}`;
    } else {
      return `${text.trimEnd()}\n\n${trimmedSignature}`;
    }
  }
}

export function markdownWithChosenSignature(body: string, signature: string, saved: EmailSignature[], quotedMarkdown: string | null = null): string {
  const text = body ?? "";
  const quoteIndex = quoteStart(text, quotedMarkdown);
  const written = quoteIndex >= 0 ? text.substring(0, quoteIndex) : text;
  const quoted = quoteIndex >= 0 ? text.substring(quoteIndex) : "";
  const present = maxBy(saved.map(item => item.markdown?.trim()).filter(markdown => markdown && written.trimEnd().endsWith(`\n${markdown}`)), markdown => markdown.length);
  const withoutPresent = present ? written.trimEnd().slice(0, -present.length) : written;
  return markdownWithSignature(`${withoutPresent}${quoted}`, signature, quotedMarkdown);
}

export function signatureForNewEmails(signatures: EmailSignature[] | null | undefined): EmailSignature | null {
  return (signatures ?? []).find(signature => signature.addToNewEmails && !!signature.markdown?.trim()) ?? null;
}

export function withSignatureForNewEmails(signatures: EmailSignature[], id: string, addToNewEmails: boolean): EmailSignature[] {
  return signatures.map(signature => ({
    ...signature,
    addToNewEmails: signature.id === id ? addToNewEmails : addToNewEmails ? false : signature.addToNewEmails
  }));
}

function validSignature(input: unknown): EmailSignature | null {
  const candidate = input as Partial<EmailSignature>;
  const id = isString(candidate?.id) ? candidate.id.trim() : "";
  const name = isString(candidate?.name) ? candidate.name.trim() : "";
  const markdown = isString(candidate?.markdown) ? candidate.markdown.trim() : null;
  const valid = id.length > 0
    && name.length > 0
    && name.length <= EMAIL_SIGNATURE_NAME_MAX_LENGTH
    && markdown !== null
    && markdown.length <= EMAIL_SIGNATURE_MAX_LENGTH
    && (candidate?.addToNewEmails === undefined || isBoolean(candidate.addToNewEmails));
  return valid ? {id, name, markdown, addToNewEmails: !!candidate.addToNewEmails} : null;
}

export function validEmailSignatures(input: unknown): EmailSignature[] | null {
  if (!isArray(input) || input.length > EMAIL_SIGNATURES_MAX) {
    return null;
  } else {
    const signatures = input.map(validSignature);
    const ids = signatures.map(signature => signature?.id);
    const allValid = signatures.every(signature => !!signature) && new Set(ids).size === ids.length;
    const defaults = signatures.filter(signature => signature?.addToNewEmails).length;
    return allValid && defaults <= 1 ? signatures as EmailSignature[] : null;
  }
}

export function signaturesSavedAs(signatures: EmailSignature[], savedSignatures: EmailSignature[], id: string, newId: string): EmailSignature[] {
  const edited = signatures.find(signature => signature.id === id);
  if (!edited) {
    return signatures;
  } else {
    const original = savedSignatures.find(signature => signature.id === id) ?? edited;
    const copy: EmailSignature = {...edited, id: newId, name: `${edited.name} (copy)`, addToNewEmails: false};
    return [...signatures.map(signature => signature.id === id ? original : signature), copy];
  }
}
