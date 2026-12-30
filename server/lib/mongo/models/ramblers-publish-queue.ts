import mongoose from "mongoose";
import { ensureModel } from "../utils/model-utils";
import { RamblersPublishQueueEntry } from "../../../../projects/ngx-ramblers/src/app/models/ramblers-publish-queue.model";

const ramblersPublishQueueSchema = new mongoose.Schema({
  walkId: {type: String, required: true, unique: true},
  title: {type: String},
  walkDate: {type: String},
  status: {type: String, required: true},
  dueAt: {type: Number, required: true},
  savedAt: {type: Number},
  savedByMemberId: {type: String},
  savedByName: {type: String},
  attempts: {type: Number, default: 0},
  problems: {type: [String], default: []},
  fileName: {type: String, default: null},
  uploadStartedAt: {type: Number, default: null},
  completedAt: {type: Number, default: null},
  linkPending: {type: Boolean, default: false},
  uploadedTitle: {type: String, default: null},
  uploadedWalkDate: {type: String, default: null},
  uploadAgain: {type: Boolean, default: false},
  ramblersEmptySince: {type: Number, default: null},
  ramblersEmptyCheckedAt: {type: Number, default: null}
}, {collection: "ramblersPublishQueue", versionKey: false});

ramblersPublishQueueSchema.index({status: 1, dueAt: 1});

export const ramblersPublishQueue: mongoose.Model<RamblersPublishQueueEntry> = ensureModel<RamblersPublishQueueEntry>("ramblers-publish-queue", ramblersPublishQueueSchema);
