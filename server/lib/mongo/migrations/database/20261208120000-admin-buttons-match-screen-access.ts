import { Db, MongoClient } from "mongodb";
import createMigrationLogger from "../migrations-logger";
import { PAGE_CONTENT_COLLECTION } from "../shared/collection-names";
import { AccessLevel } from "../../../../../projects/ngx-ramblers/src/app/models/member-resource.model";
import {
  AdminMembersPath,
  AdminPlatformPath,
  AdminSettingsPath
} from "../../../../../projects/ngx-ramblers/src/app/models/admin-route-paths.model";

const debugLog = createMigrationLogger("admin-buttons-match-screen-access");

export const SCREEN_ACCESS_LEVELS: Record<string, AccessLevel> = {
  [AdminMembersPath.MEMBER_ADMIN]: AccessLevel.MEMBER_ADMIN,
  [AdminMembersPath.MEMBER_BULK_LOAD]: AccessLevel.MEMBER_ADMIN,
  [AdminSettingsPath.COMMITTEE_SETTINGS]: AccessLevel.MEMBER_ADMIN,
  [AdminPlatformPath.ENVIRONMENT_MANAGEMENT_MIGRATION]: AccessLevel.ENVIRONMENT_ADMIN,
  [AdminPlatformPath.ENVIRONMENT_MANAGEMENT_REGISTRATIONS]: AccessLevel.ENVIRONMENT_ADMIN
};

const WIDER_ACCESS_LEVELS: string[] = [AccessLevel.PUBLIC, AccessLevel.NOT_LOGGED_IN, AccessLevel.LOGGED_IN_MEMBER, AccessLevel.COMMITTEE];

export interface AdminButtonColumn {
  href?: string;
  accessLevel?: string;
  title?: string;
}

export interface AdminButtonRow {
  columns?: AdminButtonColumn[];
}

function requiredAccessLevel(column: AdminButtonColumn): AccessLevel | null {
  const required = SCREEN_ACCESS_LEVELS[column?.href];
  const current = column?.accessLevel;
  return required && (!current || WIDER_ACCESS_LEVELS.includes(current)) ? required : null;
}

export function rowsWithScreenAccess(rows: AdminButtonRow[]): {rows: AdminButtonRow[]; changedTitles: string[]} {
  const changedTitles = (rows || []).flatMap(row => (row?.columns || []).filter(column => !!requiredAccessLevel(column)).map(column => column.title || column.href));
  const updated = (rows || []).map(row => row?.columns ? {
    ...row,
    columns: row.columns.map(column => {
      const required = requiredAccessLevel(column);
      return required ? {...column, accessLevel: required} : column;
    })
  } : row);
  return {rows: updated, changedTitles};
}

export async function up(db: Db, _client: MongoClient) {
  const collection = db.collection(PAGE_CONTENT_COLLECTION);
  const pages = await collection.find({path: {$regex: "^admin.*#action-buttons$"}}).toArray();
  const changes = await Promise.all(pages.map(async page => {
    const result = rowsWithScreenAccess(page.rows as AdminButtonRow[]);
    if (result.changedTitles.length > 0) {
      await collection.updateOne({_id: page._id}, {$set: {rows: result.rows}});
      debugLog("%s: limited %s to the people who can open them", page.path, result.changedTitles.join(", "));
    }
    return result.changedTitles.length;
  }));
  debugLog("updated %d admin buttons", changes.reduce((total, count) => total + count, 0));
}

export async function down(_db: Db, _client: MongoClient) {
  debugLog("No down migration: admin buttons keep the access level of the screen they open");
}
