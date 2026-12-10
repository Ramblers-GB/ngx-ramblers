import express from "express";
import { inboxImportPage } from "./integration-worker-inbox-import-controllers";

const router = express.Router();

router.post("/page", inboxImportPage);

export const integrationWorkerInboxImportRoutes = router;
