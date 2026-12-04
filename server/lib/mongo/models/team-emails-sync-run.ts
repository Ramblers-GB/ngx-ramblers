import mongoose from "mongoose";
import { ensureModel } from "../utils/model-utils";
import { TeamEmailsSyncRun } from "../../../../projects/ngx-ramblers/src/app/models/team-emails-member-sync.model";

const schema = new mongoose.Schema({
  startedAt: {type: Number},
  completedAt: {type: Number},
  welcomeBaselineAt: {type: Number, default: null},
  outcome: {type: String},
  uploadSessionId: {type: String, default: null},
  supporterCount: {type: Number},
  teamCounts: {type: mongoose.Schema.Types.Mixed},
  safeguard: {type: String, default: null},
  reason: {type: String, default: null},
  emailed: {type: Number, default: 0},
  removed: {type: Number, default: 0}
}, {collection: "teamEmailsSyncRuns", minimize: false});

schema.index({outcome: 1, startedAt: -1});

export const teamEmailsSyncRun: mongoose.Model<TeamEmailsSyncRun> = ensureModel<TeamEmailsSyncRun>("team-emails-sync-run", schema);
