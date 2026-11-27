import { escapeRegExp, isString, uniq } from "es-toolkit/compat";
import {
  InboxAddressSearch,
  InboxAddressSearchConditions,
  InboxAddressSearchField,
  InboxAddressSearchScope
} from "../../../projects/ngx-ramblers/src/app/models/inbox.model";
import { normaliseEmail } from "../../../projects/ngx-ramblers/src/app/functions/strings";
import { inboxMessage as inboxMessageModel } from "../mongo/models/inbox-message";
import { inboxThread as inboxThreadModel } from "../mongo/models/inbox-thread";
import { member as memberModel } from "../mongo/models/member";
import { siteInternalEmails } from "./inbox-aliases";

const EXTERNAL_ADDRESS = "externalAddress";

export function addressSearchPaths(field: InboxAddressSearchField): string[] {
  if (field === InboxAddressSearchField.FROM) {
    return ["from"];
  } else if (field === InboxAddressSearchField.TO) {
    return ["to", "cc"];
  } else {
    return ["from", "to", "cc"];
  }
}

export function exactEmailRegex(email: string): RegExp {
  return new RegExp(`^\\s*${escapeRegExp(email)}\\s*$`, "i");
}

export function domainEmailRegex(domain: string): RegExp {
  return new RegExp(`@(?:[^@]+\\.)?${escapeRegExp(domain)}\\s*$`, "i");
}

export function personNameRegex(name: string): RegExp {
  const words = name.split(/\s+/).filter(word => word.length > 0).map(word => escapeRegExp(word)).join("\\s+");
  return new RegExp(`^\\s*["']?\\s*${words}\\s*["']?\\s*$`, "i");
}

export function addressSearchConditionsFor(search: InboxAddressSearch, personEmails: string[]): InboxAddressSearchConditions {
  const paths = addressSearchPaths(search.field);
  const external = search.field !== InboxAddressSearchField.TO;
  if (search.scope === InboxAddressSearchScope.NAME) {
    const nameRegex = personNameRegex(search.value);
    const emailMatches = personEmails.length > 0 ? [{ $in: personEmails.map(email => exactEmailRegex(email)) }] : [];
    const conditionsAt = (path: string): Record<string, unknown>[] => [
      { [`${path}.name`]: nameRegex },
      ...emailMatches.map(match => ({ [`${path}.email`]: match }))
    ];
    return { messages: paths.flatMap(conditionsAt), external: external ? conditionsAt(EXTERNAL_ADDRESS) : [] };
  } else {
    const regex = search.scope === InboxAddressSearchScope.DOMAIN ? domainEmailRegex(search.value) : exactEmailRegex(search.value);
    return {
      messages: paths.map(path => ({ [`${path}.email`]: regex })),
      external: external ? [{ [`${EXTERNAL_ADDRESS}.email`]: regex }] : []
    };
  }
}

export function personEmailsFrom(candidates: unknown[], internalEmails: Set<string>): string[] {
  return uniq(candidates
    .map(candidate => normaliseEmail(isString(candidate) ? candidate : ""))
    .filter(email => email?.includes("@") && !internalEmails.has(email)));
}

export async function personEmails(name: string): Promise<string[]> {
  const nameRegex = personNameRegex(name);
  const [messageRows, threadEmails, members, internalEmails] = await Promise.all([
    inboxMessageModel.aggregate<{ _id: string }>([
      { $match: { $or: addressSearchPaths(InboxAddressSearchField.ANY).map(path => ({ [`${path}.name`]: nameRegex })) } },
      { $project: { addresses: { $concatArrays: [{ $cond: [{ $ifNull: ["$from", false] }, ["$from"], []] }, { $ifNull: ["$to", []] }, { $ifNull: ["$cc", []] }] } } },
      { $unwind: "$addresses" },
      { $match: { "addresses.name": nameRegex } },
      { $group: { _id: { $toLower: "$addresses.email" } } }
    ]),
    inboxThreadModel.distinct(`${EXTERNAL_ADDRESS}.email`, { [`${EXTERNAL_ADDRESS}.name`]: nameRegex }),
    memberModel.find({ $expr: { $regexMatch: { input: { $concat: ["$firstName", " ", "$lastName"] }, regex: nameRegex } } }).select("email").lean(),
    siteInternalEmails()
  ]);
  return personEmailsFrom([...messageRows.map(row => row._id), ...threadEmails, ...members.map(found => found.email)], internalEmails);
}

export async function addressSearchConditions(search: InboxAddressSearch): Promise<InboxAddressSearchConditions> {
  const emails = search.scope === InboxAddressSearchScope.NAME ? await personEmails(search.value) : [];
  return addressSearchConditionsFor(search, emails);
}
