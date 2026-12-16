import { Db, MongoClient } from "mongodb";
import { ConfigKey } from "../../../../../projects/ngx-ramblers/src/app/models/config.model";
import { HEAD_OFFICE_ALWAYS_LOCKED_FIELDS, MemberSyncPolicyMode } from "../../../../../projects/ngx-ramblers/src/app/models/member-sync-policy.model";
import { AUDIT_FIELDS } from "../../../../../projects/ngx-ramblers/src/app/models/ramblers-insight-hub.model";
import createMigrationLogger from "../migrations-logger";
import { CONFIG_COLLECTION } from "../shared/collection-names";

const debugLog = createMigrationLogger("keep-member-sync-field-choices");

interface StoredMemberSyncPolicy {
  defaultMode?: MemberSyncPolicyMode;
  overrides?: Record<string, MemberSyncPolicyMode>;
  rules?: Record<string, string>;
}

export function overridesKeepingFieldChoices(policy: StoredMemberSyncPolicy): Record<string, MemberSyncPolicyMode> {
  const overrides = policy.overrides ?? {};
  const keptFields = policy.defaultMode === MemberSyncPolicyMode.SKIP
    ? AUDIT_FIELDS.map(field => field.fieldName).filter(fieldName => !HEAD_OFFICE_ALWAYS_LOCKED_FIELDS.includes(fieldName))
    : policy.defaultMode === MemberSyncPolicyMode.USE_LEGACY_RULES
      ? Object.keys(policy.rules ?? {})
      : [];
  const kept = keptFields
    .filter(fieldName => !overrides[fieldName])
    .map(fieldName => [fieldName, policy.defaultMode as MemberSyncPolicyMode]);
  return {...Object.fromEntries(kept), ...overrides};
}

export async function up(db: Db, _client: MongoClient): Promise<void> {
  const configs = db.collection(CONFIG_COLLECTION);
  const stored = await configs.findOne({key: ConfigKey.MEMBER_SYNC_POLICY});
  const policy: StoredMemberSyncPolicy | undefined = stored?.value;
  if (!policy?.defaultMode) {
    debugLog("No overall member sync setting to replace");
  } else {
    const overrides = overridesKeepingFieldChoices(policy);
    await configs.updateOne({key: ConfigKey.MEMBER_SYNC_POLICY}, {$set: {"value.overrides": overrides}, $unset: {"value.defaultMode": ""}});
    debugLog("Replaced overall member sync setting", policy.defaultMode, "with choices for", Object.keys(overrides).length, "fields");
  }
}

export async function down(_db: Db, _client: MongoClient): Promise<void> {
  debugLog("Each field keeps its own member sync choice");
}
