import { RamblersMember } from "../models/member.model";

function normalised(value: string | null | undefined): string {
  return (value || "").toString().trim().toLowerCase();
}

function sharedValue(first: string | null | undefined, second: string | null | undefined): boolean {
  return !!normalised(first) && normalised(first) === normalised(second);
}

function conflictingValue(first: string | null | undefined, second: string | null | undefined): boolean {
  return !!normalised(first) && !!normalised(second) && normalised(first) !== normalised(second);
}

export function sameEmailAndName(first: RamblersMember, second: RamblersMember): boolean {
  return sharedValue(first.email, second.email)
    && normalised(first.firstName) === normalised(second.firstName)
    && normalised(first.lastName) === normalised(second.lastName);
}

export function sameHeadOfficeRecord(first: RamblersMember, second: RamblersMember): boolean {
  if (sharedValue(first.salesforceMemberRef, second.salesforceMemberRef) || sharedValue(first.salesforceId, second.salesforceId) || sharedValue(first.membershipNumber, second.membershipNumber)) {
    return true;
  } else if (conflictingValue(first.salesforceMemberRef, second.salesforceMemberRef) || conflictingValue(first.salesforceId, second.salesforceId) || conflictingValue(first.membershipNumber, second.membershipNumber)) {
    return false;
  } else {
    return sameEmailAndName(first, second);
  }
}

export function samePerson(first: RamblersMember, second: RamblersMember): boolean {
  return sameHeadOfficeRecord(first, second)
    || (!conflictingValue(first.membershipNumber, second.membershipNumber) && sameEmailAndName(first, second));
}

export function samePersonMatchKeys(row: RamblersMember): string[] {
  return [
    ["ref", row.salesforceMemberRef],
    ["contact", row.salesforceId],
    ["membership", row.membershipNumber],
    ["email", row.email]
  ]
    .map(([kind, value]) => ({kind, value: normalised(value)}))
    .filter(key => !!key.value)
    .map(key => `${key.kind}:${key.value}`);
}

export function differentMemberships(first: RamblersMember, second: RamblersMember): boolean {
  return conflictingValue(first.membershipNumber, second.membershipNumber);
}
