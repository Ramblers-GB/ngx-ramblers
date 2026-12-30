import express from "express";
import { authenticate, requireWalkAdmin } from "../auth/auth-config";
import { pausePublishQueue, publishQueue, removeQueueEntryById, retryQueueEntry, walkPublishStatus } from "./ramblers-publish-queue-controllers";

const router = express.Router();

router.get("", authenticate(), requireWalkAdmin, publishQueue);
router.get("/walk-status/:walkId", authenticate(), walkPublishStatus);
router.post("/pause", authenticate(), requireWalkAdmin, pausePublishQueue);
router.post("/:id/retry", authenticate(), requireWalkAdmin, retryQueueEntry);
router.delete("/:id", authenticate(), requireWalkAdmin, removeQueueEntryById);

export const ramblersPublishQueueRoutes = router;
