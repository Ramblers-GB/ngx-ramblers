import { Db, MongoClient } from "mongodb";
import createMigrationLogger from "../migrations-logger";
import { MEMBER_UPDATE_AUDIT_COLLECTION, MEMBERS_COLLECTION } from "../shared/collection-names";
import { dateTimeNowAsValue } from "../../../shared/dates";
import { pluraliseWithCount } from "../../../shared/string-utils";
import { MemberAction } from "../../../../../projects/ngx-ramblers/src/app/models/member.model";

const debugLog = createMigrationLogger("unique-member-email");
const EMAIL_INDEX_NAME = "email_1";
const UPDATED_BY = "unique-member-email-migration";

async function removeBlankEmails(db: Db): Promise<void> {
  const result = await db.collection(MEMBERS_COLLECTION).updateMany({$or: [{email: {$type: "null"}}, {email: /^\s*$/}]}, {$unset: {email: ""}});
  debugLog(`Removed the blank email from ${pluraliseWithCount(result.modifiedCount, "member")}`);
}

async function keepEachEmailOnOneMember(db: Db): Promise<void> {
  const members = db.collection(MEMBERS_COLLECTION);
  const shared = await members.aggregate([
    {$match: {email: {$type: "string"}}},
    {$addFields: {hasMembershipNumber: {$cond: [{$gt: ["$membershipNumber", ""]}, 1, 0]}}},
    {$sort: {hasMembershipNumber: -1, _id: 1}},
    {$group: {_id: "$email", holders: {$push: {_id: "$_id", displayName: "$displayName"}}}},
    {$match: {"holders.1": {$exists: true}}}
  ], {allowDiskUse: true}).toArray();
  const now = dateTimeNowAsValue();
  const withheld = shared.flatMap(({_id: email, holders: [keeper, ...others]}) => others.map(other => ({email, keeper, other})));
  if (withheld.length > 0) {
    await db.collection(MEMBER_UPDATE_AUDIT_COLLECTION).insertMany(withheld.map(({email, keeper, other}) => ({
      updateTime: now,
      memberMatch: MemberAction.found,
      memberAction: MemberAction.updated,
      changes: 1,
      fieldChanges: [{fieldName: "email", from: email, to: "(none)", resolution: `Removed: ${keeper.displayName || "another member"} already has this email address`}],
      memberId: other._id.toString(),
      updatedBy: UPDATED_BY,
      updatedDate: now
    })));
    await members.updateMany({_id: {$in: withheld.map(({other}) => other._id)}}, {$unset: {email: ""}});
  }
  debugLog(`Removed a shared email from ${pluraliseWithCount(withheld.length, "member")}`);
}

export async function up(db: Db, _client: MongoClient) {
  await removeBlankEmails(db);
  await keepEachEmailOnOneMember(db);
  await db.collection(MEMBERS_COLLECTION).createIndex({email: 1}, {unique: true, sparse: true, name: EMAIL_INDEX_NAME});
  debugLog(`Unique index ${EMAIL_INDEX_NAME} is in place`);
}

export async function down(db: Db, _client: MongoClient) {
  const members = db.collection(MEMBERS_COLLECTION);
  if (await members.indexExists(EMAIL_INDEX_NAME)) {
    await members.dropIndex(EMAIL_INDEX_NAME);
    debugLog(`Dropped index ${EMAIL_INDEX_NAME}`);
  }
}
