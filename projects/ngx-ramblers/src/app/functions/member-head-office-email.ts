import { RamblersMember } from "../models/member.model";

export function membershipNumbersWithoutEmail(members: Partial<RamblersMember>[] | null | undefined): string[] {
  return (members ?? [])
    .filter(member => !!member?.membershipNumber && !(member.email ?? "").trim())
    .map(member => member.membershipNumber);
}
