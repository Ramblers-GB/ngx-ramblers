import { InboxRoleVisibility, InboxSettingsConfig } from "../../../projects/ngx-ramblers/src/app/models/system.model";
import { InboxPrivacyMode } from "../../../projects/ngx-ramblers/src/app/models/inbox.model";

export function specialVisibilityGrants(entry: InboxRoleVisibility | undefined, assignedRoleTypes: string[]): boolean {
  return entry?.inboxVisibleToAllRoles === true
    || (entry?.inboxVisibleToRoleTypes ?? []).some(roleType => assignedRoleTypes.includes(roleType));
}

export function junkHasReaders(inbox: Pick<InboxSettingsConfig, "privacyMode" | "specialVisibility"> | undefined): boolean {
  const junk = inbox?.specialVisibility?.junk;
  return (inbox?.privacyMode ?? InboxPrivacyMode.CONFIGURABLE) !== InboxPrivacyMode.PRIVATE
    && (junk?.inboxVisibleToAllRoles === true || (junk?.inboxVisibleToRoleTypes ?? []).length > 0);
}
