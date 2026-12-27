import express from "express";
import { renderPdfForSite } from "./integration-worker-pdf-controllers";

const router = express.Router();

router.post("/render", renderPdfForSite);

export const integrationWorkerPdfRoutes = router;
