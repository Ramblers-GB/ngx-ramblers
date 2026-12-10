import mongoose from "mongoose";
import { ensureModel } from "../utils/model-utils";
import { InboxImport } from "../../../../projects/ngx-ramblers/src/app/models/inbox-import.model";
import { INBOX_IMPORTS_COLLECTION } from "../migrations/shared/collection-names";

const inboxImportFolderSchema = new mongoose.Schema({
  path: {type: String, required: true},
  delimiter: {type: String, default: "/"},
  specialUse: {type: String, default: null},
  noSelect: {type: Boolean, default: false},
  messageCount: {type: Number, default: 0},
  uidValidity: {type: String, default: null},
  sizeBytes: {type: Number, default: null},
  action: {type: String, required: true},
  destinationPath: {type: String, default: null},
  alreadyInNgx: {type: Number, default: 0},
  copied: {type: Number, default: 0},
  skipped: {type: Number, default: 0},
  failed: {type: Number, default: 0},
  lastUid: {type: Number, default: 0},
  failedUids: {type: [Number], default: []}
}, {_id: false});

const inboxImportSchema = new mongoose.Schema({
  tenantSlug: {type: String, required: true, index: true},
  roleType: {type: String, required: true, index: true},
  source: {
    host: {type: String, required: true},
    port: {type: Number, required: true},
    secure: {type: Boolean, default: true},
    username: {type: String, required: true}
  },
  passwordEncrypted: {type: String, default: null},
  status: {type: String, required: true, index: true},
  folders: {type: [inboxImportFolderSchema], default: []},
  destinationFolderId: {type: String, default: null},
  totals: {
    messages: {type: Number, default: 0},
    toCopy: {type: Number, default: 0},
    alreadyInNgx: {type: Number, default: 0},
    copied: {type: Number, default: 0},
    skipped: {type: Number, default: 0},
    failed: {type: Number, default: 0},
    sizeBytes: {type: Number, default: 0}
  },
  currentFolderPath: {type: String, default: null},
  createdAt: {type: Number, required: true},
  createdByMemberId: {type: String, default: null},
  updatedAt: {type: Number, required: true},
  rehearsedAt: {type: Number, default: null},
  startedAt: {type: Number, default: null},
  finishedAt: {type: Number, default: null},
  error: {type: String, default: null},
  lastErrors: {type: [String], default: []}
}, {collection: INBOX_IMPORTS_COLLECTION});

export const inboxImport: mongoose.Model<InboxImport> = ensureModel<InboxImport>("inbox-import", inboxImportSchema);
