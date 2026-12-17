import { Db, MongoClient } from "mongodb";
import createMigrationLogger from "../migrations-logger";
import { MEMBER_BULK_LOAD_AUDIT_COLLECTION, MEMBER_UPDATE_AUDIT_COLLECTION } from "../shared/collection-names";
import { MemberAction, MemberBulkLoadApplySummary } from "../../../../../projects/ngx-ramblers/src/app/models/member.model";

const debugLog = createMigrationLogger("remove-unchanged-member-load-audits");

export const UNCHANGED_AUDIT_FILTER = {
  memberAction: MemberAction.skipped,
  "fieldChanges.0": {$exists: false},
  $or: [{auditErrorMessage: {$exists: false}}, {auditErrorMessage: null}]
};

interface ActionCount {
  _id: {uploadSessionId: string; memberAction: string};
  count: number;
}

export function applySummariesFromCounts(counts: ActionCount[]): Map<string, MemberBulkLoadApplySummary> {
  return counts.reduce((summaries, row) => {
    const summary = summaries.get(row._id.uploadSessionId) ?? {total: 0, created: 0, updated: 0, skipped: 0, failed: 0};
    const action = row._id.memberAction;
    return new Map(summaries).set(row._id.uploadSessionId, {
      total: summary.total + row.count,
      created: summary.created + (action === MemberAction.created ? row.count : 0),
      updated: summary.updated + (action === MemberAction.updated ? row.count : 0),
      skipped: summary.skipped + (action === MemberAction.skipped ? row.count : 0),
      failed: summary.failed + (action === MemberAction.error ? row.count : 0)
    });
  }, new Map<string, MemberBulkLoadApplySummary>());
}

export async function up(db: Db, _client: MongoClient): Promise<void> {
  const sessions = db.collection(MEMBER_BULK_LOAD_AUDIT_COLLECTION);
  const audits = db.collection(MEMBER_UPDATE_AUDIT_COLLECTION);
  const unsummarised = await sessions.find({applySummary: {$exists: false}}, {projection: {_id: 1}}).toArray();
  const sessionIds = unsummarised.map(session => session._id.toString());
  const counts = sessionIds.length > 0
    ? await audits.aggregate<ActionCount>([
      {$match: {uploadSessionId: {$in: sessionIds}}},
      {$group: {_id: {uploadSessionId: "$uploadSessionId", memberAction: "$memberAction"}, count: {$sum: 1}}}
    ], {allowDiskUse: true}).toArray()
    : [];
  const summaries = applySummariesFromCounts(counts);
  if (summaries.size > 0) {
    await sessions.bulkWrite(unsummarised
      .filter(session => summaries.has(session._id.toString()))
      .map(session => ({updateOne: {filter: {_id: session._id}, update: {$set: {applySummary: summaries.get(session._id.toString())}}}})));
  }
  const removed = await audits.deleteMany(UNCHANGED_AUDIT_FILTER);
  debugLog("Kept totals on", summaries.size, "member loads and removed", removed.deletedCount, "member audits with no changes");
}

export async function down(_db: Db, _client: MongoClient): Promise<void> {
  debugLog("Member audits with no changes are not restored");
}
