import debug from "debug";
import { envConfig } from "../../env-config/env-config";
import { dateTimeFromMillis, dateTimeNowAsValue } from "../../shared/dates";
import { memberBulkLoadAudit } from "../models/member-bulk-load-audit";
import { memberUpdateAudit } from "../models/member-update-audit";
import { MemberAction, MemberAuditFieldChange, SYSTEM_MEMBER_ID } from "../../../../projects/ngx-ramblers/src/app/models/member.model";
import {
  MemberLoadHistoryCleanupResult,
  MemberLoadHistorySettings,
  MemberLoadSessionSummary
} from "../../../../projects/ngx-ramblers/src/app/models/member-load-history.model";
import { differenceKey, lastLoadOfEachMonth } from "../../../../projects/ngx-ramblers/src/app/functions/member-load-history";

const debugLog = debug(envConfig.logNamespace("member-load-history"));
debugLog.enabled = true;

const DAY_MILLIS = 24 * 60 * 60 * 1000;

export function memberLoadMonth(createdDate: number): string {
  return dateTimeFromMillis(createdDate).toFormat("yyyy-MM");
}

export async function previousRecordedDifferences(memberIds: string[]): Promise<Map<string, MemberAuditFieldChange>> {
  if (memberIds.length === 0) {
    return new Map();
  } else {
    const rows: {_id: {memberId: string; fieldName: string}; change: MemberAuditFieldChange}[] = await memberUpdateAudit.aggregate([
      {$match: {memberId: {$in: memberIds}, "fieldChanges.0": {$exists: true}}},
      {$project: {memberId: 1, updateTime: 1, fieldChanges: 1}},
      {$unwind: "$fieldChanges"},
      {$sort: {updateTime: -1}},
      {$group: {_id: {memberId: "$memberId", fieldName: "$fieldChanges.fieldName"}, change: {$first: "$fieldChanges"}}}
    ]).allowDiskUse(true).exec();
    return new Map(rows.map(row => [differenceKey(row._id.memberId, row._id.fieldName), row.change]));
  }
}

async function trimMemberRecords(settings: MemberLoadHistorySettings, now: number): Promise<number> {
  const latest = await memberBulkLoadAudit.findOne({"members.0": {$exists: true}}, {_id: 1}).sort({createdDate: -1}).lean().exec();
  const result = await memberBulkLoadAudit.collection.updateMany(
    {
      ...(latest ? {_id: {$ne: latest._id}} : {}),
      createdDate: {$lt: now - settings.keepMemberRecordsDays * DAY_MILLIS},
      membersTrimmedAt: {$exists: false},
      "members.0": {$exists: true},
      $or: [{appliedAt: {$exists: true}}, {createdBy: SYSTEM_MEMBER_ID}]
    },
    [{
      $set: {
        memberCount: {$ifNull: ["$memberCount", {$size: "$members"}]},
        members: {$map: {input: "$members", as: "member", in: {membershipNumber: "$$member.membershipNumber", email: "$$member.email"}}},
        membersTrimmedAt: now
      }
    }]
  );
  return result.modifiedCount || 0;
}

async function deleteOldAutomaticLoads(settings: MemberLoadHistorySettings, now: number): Promise<{deletedLoads: number; deletedAudits: number}> {
  const sessions: MemberLoadSessionSummary[] = (await memberBulkLoadAudit.aggregate([
    {$match: {createdDate: {$lt: now - settings.keepLoadsDays * DAY_MILLIS}}},
    {$project: {createdDate: 1, createdBy: 1, memberCount: {$size: {$ifNull: ["$members", []]}}}}
  ]).exec()).map(session => ({id: session._id.toString(), createdDate: session.createdDate, memberCount: session.memberCount, createdBy: session.createdBy}));
  const kept = lastLoadOfEachMonth(sessions, memberLoadMonth);
  const deletable = sessions
    .filter(session => !kept.has(session.id))
    .filter(session => session.createdBy === SYSTEM_MEMBER_ID)
    .map(session => session.id);
  if (deletable.length === 0) {
    return {deletedLoads: 0, deletedAudits: 0};
  } else {
    const audits = await memberUpdateAudit.deleteMany({uploadSessionId: {$in: deletable}, memberAction: MemberAction.skipped}).exec();
    const loads = await memberBulkLoadAudit.deleteMany({_id: {$in: deletable}}).exec();
    return {deletedLoads: loads.deletedCount || 0, deletedAudits: audits.deletedCount || 0};
  }
}

export async function cleanUpMemberLoadHistory(settings: MemberLoadHistorySettings, now: number = dateTimeNowAsValue()): Promise<MemberLoadHistoryCleanupResult> {
  const trimmedLoads = await trimMemberRecords(settings, now);
  const deleted = await deleteOldAutomaticLoads(settings, now);
  const result: MemberLoadHistoryCleanupResult = {trimmedLoads, ...deleted};
  debugLog("cleanUpMemberLoadHistory:", result);
  return result;
}
