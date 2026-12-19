import { InboxThread, InboxThreadFolder } from "../../../projects/ngx-ramblers/src/app/models/inbox.model";
import { isInboxThreadMongoId } from "../../../projects/ngx-ramblers/src/app/functions/inbox-thread";
import { readableThreadConditions } from "./inbox-access";
import { inboxThread as inboxThreadModel } from "../mongo/models/inbox-thread";

export async function inboxThreadByIdOrSlug(tenantSlug: string, idOrSlug: string, roleTypes: string[], junkHiddenRoleTypes: string[] | null, roleType: string | null = null, sharedFolderIds: string[] = []): Promise<InboxThread | null> {
  const conditions = roleType
    ? readableThreadConditions(roleTypes.filter(allowed => allowed === roleType), [])
    : [...readableThreadConditions(roleTypes, sharedFolderIds), ...(junkHiddenRoleTypes ? [{folder: InboxThreadFolder.JUNK, roleType: {$nin: junkHiddenRoleTypes}}] : [])];
  const visibilityFilter = conditions.length === 1 ? conditions[0] : {$or: conditions};
  const found = {thread: null as InboxThread | null};
  if (isInboxThreadMongoId(idOrSlug)) {
    found.thread = await inboxThreadModel.findOne({_id: idOrSlug, tenantSlug}).lean() as InboxThread | null;
  }
  if (!found.thread && idOrSlug) {
    found.thread = await inboxThreadModel.findOne({tenantSlug, ...visibilityFilter, slug: idOrSlug}).sort({lastSeenAt: -1}).lean() as InboxThread | null;
  }
  if (!found.thread && idOrSlug) {
    found.thread = await inboxThreadModel.findOne({
      tenantSlug,
      ...visibilityFilter,
      normalisedSubject: idOrSlug.replace(/-/g, " ")
    }).sort({lastSeenAt: -1}).lean() as InboxThread | null;
  }
  return found.thread;
}
