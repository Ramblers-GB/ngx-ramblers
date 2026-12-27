import { Db, MongoClient } from "mongodb";
import createMigrationLogger from "../migrations-logger";
import { CONFIG_COLLECTION } from "../shared/collection-names";
import { addAnnualReviewsMenuItem } from "../../../annual-review/annual-review-setup";
import { ConfigKey } from "../../../../../projects/ngx-ramblers/src/app/models/config.model";
import { areaSite } from "../../../../../projects/ngx-ramblers/src/app/functions/site-membership";

const debugLog = createMigrationLogger("add-annual-reviews-menu-item");

export async function up(db: Db, _client: MongoClient) {
  const systemConfig = await db.collection(CONFIG_COLLECTION).findOne({key: ConfigKey.SYSTEM});
  if (areaSite(systemConfig?.value)) {
    await addAnnualReviewsMenuItem(db, debugLog);
  } else {
    debugLog("Not an area site - Annual Reviews not added");
  }
}

export async function down(_db: Db, _client: MongoClient) {
  debugLog("No down migration - Annual Reviews menu item is intentionally left in place");
}
