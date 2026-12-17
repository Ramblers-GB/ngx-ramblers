import { Db, MongoClient } from "mongodb";
import createMigrationLogger from "../migrations-logger";
import { CONFIG_COLLECTION } from "../shared/collection-names";
import { ConfigKey } from "../../../../../projects/ngx-ramblers/src/app/models/config.model";
import { CommitteeMember } from "../../../../../projects/ngx-ramblers/src/app/models/committee.model";
import { supportRoleIn } from "../../../../../projects/ngx-ramblers/src/app/functions/admin-alert-sender";
import { vacantTechnicalSupportRole } from "../../../../../projects/ngx-ramblers/src/app/functions/committee-ramblers-roles";
import { apexHostFromUrl } from "../../../../../projects/ngx-ramblers/src/app/functions/hosts";

const debugLog = createMigrationLogger("add-technical-support-committee-role");

export function rolesWithTechnicalSupport(roles: CommitteeMember[], siteHref: string | null): CommitteeMember[] | null {
  if (supportRoleIn(roles)) {
    return null;
  } else {
    return [...roles, vacantTechnicalSupportRole(roles, apexHostFromUrl(siteHref) || null)];
  }
}

export async function up(db: Db, _client: MongoClient): Promise<void> {
  const configs = db.collection(CONFIG_COLLECTION);
  const committee = await configs.findOne({key: ConfigKey.COMMITTEE});
  const system = await configs.findOne({key: ConfigKey.SYSTEM});
  const roles: CommitteeMember[] = committee?.value?.roles ?? [];
  const updated = committee ? rolesWithTechnicalSupport(roles, system?.value?.group?.href ?? null) : null;
  if (!committee) {
    debugLog("No committee configuration, so no role added");
  } else if (!updated) {
    debugLog("A support role already exists");
  } else {
    await configs.updateOne({_id: committee._id}, {$set: {"value.roles": updated}});
    debugLog("Added a vacant Technical Support role:", updated[updated.length - 1].email);
  }
}

export async function down(_db: Db, _client: MongoClient): Promise<void> {
  debugLog("The Technical Support role is kept; it may now be held or used for alerts");
}
