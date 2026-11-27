import mongoose from "mongoose";
import { ensureModel } from "../utils/model-utils";
import { InboxSenderRule } from "../../../../projects/ngx-ramblers/src/app/models/inbox.model";
import { INBOX_SENDER_RULES_COLLECTION } from "../migrations/shared/collection-names";

const inboxSenderRuleSchema = new mongoose.Schema({
  tenantSlug: {type: String, required: true, index: true},
  scope: {type: String, required: true},
  value: {type: String, required: true},
  decision: {type: String, required: true},
  updatedAt: {type: Number, required: true},
  updatedByMemberId: {type: String, default: null}
}, {collection: INBOX_SENDER_RULES_COLLECTION});

inboxSenderRuleSchema.index({tenantSlug: 1, scope: 1, value: 1}, {unique: true, name: "tenantSlug_1_scope_1_value_1"});

export const inboxSenderRule: mongoose.Model<InboxSenderRule> = ensureModel<InboxSenderRule>("inbox-sender-rule", inboxSenderRuleSchema);
