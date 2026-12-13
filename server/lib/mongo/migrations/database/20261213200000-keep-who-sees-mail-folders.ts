import { Db, MongoClient } from "mongodb";
import { CommitteeMember } from "../../../../../projects/ngx-ramblers/src/app/models/committee.model";
import { ConfigKey } from "../../../../../projects/ngx-ramblers/src/app/models/config.model";
import { InboxPrivacyMode, InboxUserFolder } from "../../../../../projects/ngx-ramblers/src/app/models/inbox.model";
import { inboxFolderStartingAccess } from "../../../../../projects/ngx-ramblers/src/app/functions/inbox-readership";
import createMigrationLogger from "../migrations-logger";
import { CONFIG_COLLECTION, INBOX_FOLDERS_COLLECTION } from "../shared/collection-names";

const debugLog = createMigrationLogger("keep-who-sees-mail-folders");

export async function up(db: Db, _client: MongoClient): Promise<void> {
  const [committee, system] = await Promise.all([
    db.collection(CONFIG_COLLECTION).findOne({key: ConfigKey.COMMITTEE}),
    db.collection(CONFIG_COLLECTION).findOne({key: ConfigKey.SYSTEM})
  ]);
  const roles: CommitteeMember[] = committee?.value?.roles ?? [];
  const privacyMode: InboxPrivacyMode = system?.value?.inbox?.privacyMode ?? InboxPrivacyMode.CONFIGURABLE;
  const folders = db.collection<InboxUserFolder>(INBOX_FOLDERS_COLLECTION);
  const oneRoleFolders = await folders.find({roleType: {$nin: [null, ""]}, sharedRoleTypes: {$exists: false}}).toArray();
  if (oneRoleFolders.length === 0) {
    debugLog("No mail folders to update");
  } else {
    await folders.bulkWrite(oneRoleFolders.map(folder => ({
      updateOne: {filter: {_id: folder._id}, update: {$set: inboxFolderStartingAccess(folder.roleType, roles, privacyMode)}}
    })));
    debugLog("Kept who can see", oneRoleFolders.length, "mail folders");
  }
}

export async function down(_db: Db, _client: MongoClient): Promise<void> {
  debugLog("Mail folders stay shared with the same people");
}
