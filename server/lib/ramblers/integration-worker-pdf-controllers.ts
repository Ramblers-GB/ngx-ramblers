import { isString } from "es-toolkit/compat";
import { Request, Response } from "express";
import { verifySignedJsonRequest } from "./integration-worker-crypto";
import { renderPdfInBrowser } from "../shared/pdf-renderer";
import { PDF_FAILURE_STATUS, PdfFailure, PdfRenderError } from "../models/pdf-render.model";

export async function renderPdfForSite(req: Request, res: Response): Promise<void> {
  const {url, readySelector} = req.body || {};
  if (!verifySignedJsonRequest(req)) {
    res.status(401).json({error: "Invalid integration worker request signature"});
  } else if (!isString(url) || !/^https?:\/\//.test(url) || !URL.canParse(url) || !isString(readySelector) || !readySelector) {
    res.status(400).json({error: "url and readySelector are required"});
  } else {
    try {
      const pdf = await renderPdfInBrowser(url, readySelector);
      res.type("application/pdf").send(pdf);
    } catch (error) {
      const problem = error instanceof PdfRenderError ? error : new PdfRenderError(PdfFailure.FAILED);
      res.status(PDF_FAILURE_STATUS[problem.failure]).json({error: problem.message, places: problem.places});
    }
  }
}
