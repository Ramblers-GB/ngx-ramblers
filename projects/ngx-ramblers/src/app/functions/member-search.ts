import { escapeRegExp } from "es-toolkit/compat";
import { Member } from "../models/member.model";
import { memberDisambiguatedLabel, memberFullName } from "./member-names";

export const MEMBER_TYPEAHEAD_LIMIT = 40;

export function memberSearchHaystack(member: Member): string {
  return [
    memberFullName(member),
    memberDisambiguatedLabel(member),
    member.email,
    member.membershipNumber,
    member.nameAlias
  ].filter(Boolean).join(" ").toLowerCase();
}

function searchWords(term: string): string[] {
  return (term || "").trim().toLowerCase().split(/\s+/).filter(Boolean);
}

export function memberMatchesSearch(member: Member, term: string): boolean {
  const haystack = memberSearchHaystack(member);
  return searchWords(term).every(word => haystack.includes(word));
}

export function limitedMemberMatches<T extends {id?: string}>(
  members: T[],
  term: string,
  selectedIds: string[],
  matches: (item: T) => boolean,
  limit: number = MEMBER_TYPEAHEAD_LIMIT
): T[] {
  const selected = new Set(selectedIds);
  const chosen = members.filter(item => item.id && selected.has(item.id));
  const hits = members.filter(item => (!item.id || !selected.has(item.id)) && matches(item)).slice(0, limit);
  return [...chosen, ...hits];
}

function mongoWordCriteria(word: string): Record<string, unknown> {
  const matcher = {$regex: escapeRegExp(word), $options: "i"};
  return {
    $or: [
      {firstName: matcher},
      {lastName: matcher},
      {displayName: matcher},
      {nameAlias: matcher},
      {email: matcher},
      {membershipNumber: matcher}
    ]
  };
}

export function mongoMemberSearchCriteria(term: string, extras: Record<string, unknown> = {}): Record<string, unknown> {
  const words = searchWords(term);
  if (words.length === 0) {
    return extras;
  } else if (words.length === 1) {
    return {...extras, ...mongoWordCriteria(words[0])};
  } else {
    return {...extras, $and: words.map(word => mongoWordCriteria(word))};
  }
}
