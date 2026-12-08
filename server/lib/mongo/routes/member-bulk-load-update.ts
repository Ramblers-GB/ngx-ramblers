import express from "express";
import * as authConfig from "../../auth/auth-config";
import { memberBulkLoadAudit } from "../models/member-bulk-load-audit";
import * as crudController from "../controllers/crud-controller";
import { apply } from "../controllers/member-bulk-apply";
import { requireEmailComposer } from "../controllers/email-composer-audience";
import { MemberBulkLoadAudit } from "../../../../projects/ngx-ramblers/src/app/models/member.model";
import {
  clearAllMemberBulkLoadAudits,
  deleteMemberBulkLoadAudit,
  deleteMemberBulkLoadAuditsByDateRange,
  deleteMemberBulkLoadAuditsByIds,
  memberBulkLoadDateMap,
  previewCommitteeSummary,
  queryMemberBulkLoadUploadSessions,
  sendCommitteeSummary,
} from "../controllers/member-bulk-load-audit";

const controller = crudController.create<MemberBulkLoadAudit>(memberBulkLoadAudit, false);
const router = express.Router();

router.post("", authConfig.authenticate(), authConfig.requireMemberAdmin, controller.create);
router.get("/member/:id", authConfig.authenticate(), authConfig.requireMemberAdmin, controller.all);
router.get("/upload-sessions", authConfig.authenticate(), authConfig.requireMemberAdmin, queryMemberBulkLoadUploadSessions);
router.get("/all", authConfig.authenticate(), authConfig.requireMemberAdmin, controller.all);
router.get("/member-bulk-load-date-map", authConfig.authenticate(), requireEmailComposer, memberBulkLoadDateMap);
router.get("/:id/committee-summary-preview", authConfig.authenticate(), authConfig.requireMemberAdmin, previewCommitteeSummary);
router.post("/:id/send-committee-summary", authConfig.authenticate(), authConfig.requireMemberAdmin, sendCommitteeSummary);
router.post("/:id/apply", authConfig.authenticate(), authConfig.requireMemberAdmin, apply);
router.get("/:id", authConfig.authenticate(), authConfig.requireMemberAdmin, controller.findById);
router.post("/clear-all", authConfig.authenticate(), authConfig.requireMemberAdmin, clearAllMemberBulkLoadAudits);
router.post("/delete-by-date-range", authConfig.authenticate(), authConfig.requireMemberAdmin, deleteMemberBulkLoadAuditsByDateRange);
router.post("/delete-by-ids", authConfig.authenticate(), authConfig.requireMemberAdmin, deleteMemberBulkLoadAuditsByIds);
router.delete("/:id", authConfig.authenticate(), authConfig.requireMemberAdmin, deleteMemberBulkLoadAudit);

export const memberBulkLoadAuditRoutes = router;
