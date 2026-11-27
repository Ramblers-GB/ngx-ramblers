import { Db, MongoClient } from "mongodb";
import { isArray, isObject } from "es-toolkit/compat";
import createMigrationLogger from "../migrations-logger";
import { CONFIG_COLLECTION } from "../shared/collection-names";
import { ConfigKey } from "../../../../../projects/ngx-ramblers/src/app/models/config.model";

const debugLog = createMigrationLogger("built-in-role-mappings-list");
debugLog.enabled = true;

type StoredRole = Record<string, unknown>;

export function roleWithMappingList(role: StoredRole): StoredRole {
  if (!isObject(role) || !("builtInRoleMapping" in role)) {
    return role;
  } else {
    const {builtInRoleMapping, ...rest} = role;
    const existing = isArray(role["builtInRoleMappings"]) ? role["builtInRoleMappings"] as string[] : [];
    const merged = builtInRoleMapping && !existing.includes(builtInRoleMapping as string) ? existing.concat(builtInRoleMapping as string) : existing;
    return {...rest, builtInRoleMappings: merged};
  }
}

export function roleWithSingleMapping(role: StoredRole): StoredRole {
  if (!isObject(role) || !("builtInRoleMappings" in role)) {
    return role;
  } else {
    const {builtInRoleMappings, ...rest} = role;
    const first = isArray(builtInRoleMappings) ? builtInRoleMappings[0] : undefined;
    return first ? {...rest, builtInRoleMapping: first} : rest;
  }
}

export function convertCommittee(value: StoredRole, convert: (role: StoredRole) => StoredRole): StoredRole {
  const roles = isArray(value?.["roles"]) ? {roles: (value["roles"] as StoredRole[]).map(convert)} : {};
  const contactUsValue = value?.["contactUs"];
  const contactUs = isObject(contactUsValue)
    ? {contactUs: Object.fromEntries(Object.entries(contactUsValue as Record<string, StoredRole>).map(([key, role]) => [key, convert(role)]))}
    : {};
  return {...value, ...roles, ...contactUs};
}

async function convertAll(db: Db, convert: (role: StoredRole) => StoredRole): Promise<void> {
  const config = await db.collection(CONFIG_COLLECTION).findOne({key: ConfigKey.COMMITTEE});
  if (!config?.value) {
    debugLog("No committee configuration found");
  } else {
    const result = await db.collection(CONFIG_COLLECTION).updateOne({_id: config._id}, {$set: {value: convertCommittee(config.value, convert)}});
    debugLog("Updated built-in role mappings on %d committee configuration", result.modifiedCount);
  }
}

export async function up(db: Db, _client: MongoClient) {
  await convertAll(db, roleWithMappingList);
}

export async function down(db: Db, _client: MongoClient) {
  await convertAll(db, roleWithSingleMapping);
}
