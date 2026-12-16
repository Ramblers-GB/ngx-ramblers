import { Db, MongoClient } from "mongodb";
import createMigrationLogger from "../migrations-logger";
import { NOTIFICATION_CONFIG_COLLECTION } from "../shared/collection-names";

const debugLog = createMigrationLogger("login-details-email-without-brevo-link");

const OLD_SENTENCE = /This is the first email sent to you via our website, using \[Brevo\]\([^)]*\), the email automation system behind every \[NGX-Ramblers\]\([^)]*\) website\./g;
const NEW_SENTENCE = "This is the first email sent to you from our website.";

export function bodyWithoutBrevoLink(body: string): string {
  return body.replace(OLD_SENTENCE, NEW_SENTENCE);
}

export async function up(db: Db, _client: MongoClient): Promise<void> {
  const configs = db.collection(NOTIFICATION_CONFIG_COLLECTION);
  const stored = await configs.find({body: {$regex: "behind every \\[NGX-Ramblers\\]"}}).toArray();
  const changed = stored
    .map(config => ({id: config._id, body: bodyWithoutBrevoLink(config.body)}))
    .filter((config, index) => config.body !== stored[index].body);
  if (changed.length === 0) {
    debugLog("No stored email bodies mention Brevo");
  } else {
    await configs.bulkWrite(changed.map(config => ({updateOne: {filter: {_id: config.id}, update: {$set: {body: config.body}}}})));
    debugLog("Removed the Brevo link from", changed.length, "stored email bodies");
  }
}

export async function down(_db: Db, _client: MongoClient): Promise<void> {
  debugLog("Stored email bodies keep the new wording");
}
