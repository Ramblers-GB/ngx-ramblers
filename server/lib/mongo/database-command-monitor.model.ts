export interface DatabaseCommandTally {
  startedAt: number;
  total: number;
  byCommand: Record<string, number>;
}

export interface DatabaseCommandCount {
  command: string;
  count: number;
}

export interface DatabaseCommandRateSummary {
  total: number;
  opsPerSecond: number;
  busiest: DatabaseCommandCount[];
  overThreshold: boolean;
}

export interface DatabaseCommandStartedEvent {
  commandName: string;
  command: Record<string, unknown>;
}
