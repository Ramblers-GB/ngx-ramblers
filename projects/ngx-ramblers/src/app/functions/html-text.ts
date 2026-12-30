import he from "he";

function fullyDecoded(value: string): string {
  const decoded = he.decode(value);
  return decoded === value ? decoded : fullyDecoded(decoded);
}

export function htmlToPlainText(value: string): string {
  const withoutTags = (value || "")
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<\/(p|div|li|ul|ol|h[1-6]|tr|table)>/gi, " ")
    .replace(/<[^>]+>/g, "");
  return fullyDecoded(withoutTags).replace(/\s+/g, " ").trim();
}
