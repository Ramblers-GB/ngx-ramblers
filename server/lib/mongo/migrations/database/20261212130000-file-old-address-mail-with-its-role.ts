import { Db, MongoClient } from "mongodb";
import { fileUnassignedThreadsWithTheirRole } from "../../../inbox/inbox-former-domain-threads";
import { pluraliseWithCount } from "../../../shared/string-utils";
import createMigrationLogger from "../migrations-logger";

const debugLog = createMigrationLogger("file-old-address-mail-with-its-role");

export async function up(db: Db, client: MongoClient): Promise<void> {
  const moved = await fileUnassignedThreadsWithTheirRole(db, client);
  debugLog(`Moved ${pluraliseWithCount(moved, "unassigned conversation")} to the committee role they were sent to`);
}

export async function down(_db: Db, _client: MongoClient): Promise<void> {
  debugLog("Conversations stay with their committee role");
}
