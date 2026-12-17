import mongoose from "mongoose";
import { ensureModel } from "../utils/model-utils";
import { ScheduledTaskClaim } from "../../../../projects/ngx-ramblers/src/app/models/scheduled-task.model";

const scheduledTaskClaimSchema = new mongoose.Schema({
  _id: {type: String, required: true},
  slot: {type: String, required: true},
  holder: {type: String, required: true},
  running: {type: Boolean, required: true},
  expiresAt: {type: Number, required: true}
}, {collection: "scheduledTaskClaims", versionKey: false});

export const scheduledTaskClaim: mongoose.Model<ScheduledTaskClaim> = ensureModel<ScheduledTaskClaim>("scheduled-task-claim", scheduledTaskClaimSchema);
