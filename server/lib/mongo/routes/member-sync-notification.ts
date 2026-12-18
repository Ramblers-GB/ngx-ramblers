import express from "express";
import * as authConfig from "../../auth/auth-config";
import * as controller from "../controllers/member-sync-notification";

const router = express.Router();

router.post("/reconcile", authConfig.authenticate(), authConfig.requireMemberAdmin, controller.reconcile);
router.post("/send", authConfig.authenticate(), authConfig.requireMemberAdmin, controller.send);
router.get("/preview/:memberId", authConfig.authenticate(), authConfig.requireMemberAdmin, controller.preview);
router.get("", authConfig.authenticate(), authConfig.requireMemberAdmin, controller.findByConditions);
router.get("/all", authConfig.authenticate(), authConfig.requireMemberAdmin, controller.all);
router.put("/:id", authConfig.authenticate(), authConfig.requireMemberAdmin, controller.update);
router.delete("/:id", authConfig.authenticate(), authConfig.requireMemberAdmin, controller.deleteOne);

export const memberSyncNotificationRoutes = router;
