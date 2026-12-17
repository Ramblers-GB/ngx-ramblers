export interface MemberLoadHistorySettings {
  keepMemberRecordsDays: number;
  keepLoadsDays: number;
}

export interface MemberLoadHistoryLimit {
  minimum: number;
  maximum: number;
}

export interface MemberLoadHistoryCleanupResult {
  trimmedLoads: number;
  deletedLoads: number;
  deletedAudits: number;
}

export interface MemberLoadSessionSummary {
  id: string;
  createdDate: number;
  memberCount: number;
  createdBy?: string;
}

export const DEFAULT_MEMBER_LOAD_HISTORY_SETTINGS: MemberLoadHistorySettings = {
  keepMemberRecordsDays: 7,
  keepLoadsDays: 90
};

export const MEMBER_LOAD_HISTORY_LIMITS: Record<keyof MemberLoadHistorySettings, MemberLoadHistoryLimit> = {
  keepMemberRecordsDays: {minimum: 1, maximum: 365},
  keepLoadsDays: {minimum: 30, maximum: 3650}
};
