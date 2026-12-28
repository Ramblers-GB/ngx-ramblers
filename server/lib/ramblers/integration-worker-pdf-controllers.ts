import { isString, values } from "es-toolkit/compat";
import { Request, Response } from "express";
import { verifySignedJsonRequest } from "./integration-worker-crypto";
import { renderPdfInBrowser } from "../shared/pdf-renderer";
import { BookletSize } from "../../../projects/ngx-ramblers/src/app/models/annual-review.model";
import { BOOKLET_SUMMARY_HEADER, BookletRequest } from "../models/booklet.model";
import { PDF_FAILURE_STATUS, PdfFailure, PdfRenderError } from "../models/pdf-render.model";

const MOST_PHOTOS_LISTED = 30;

function bookletRequest(booklet: any): BookletRequest | null {
  const size = values(BookletSize).find(candidate => candidate === booklet?.size);
  return size ? {size, forPrinters: booklet.forPrinters === true} : null;
}

export async function renderPdfForSite(req: Request, res: Response): Promise<void> {
  const {url, readySelector, booklet} = req.body || {};
  if (!verifySignedJsonRequest(req)) {
    res.status(401).json({error: "Invalid integration worker request signature"});
  } else if (!isString(url) || !/^https?:\/\//.test(url) || !URL.canParse(url) || !isString(readySelector) || !readySelector) {
    res.status(400).json({error: "url and readySelector are required"});
  } else {
    try {
      const {pdf, summary} = await renderPdfInBrowser(url, readySelector, bookletRequest(booklet));
      if (summary) {
        res.setHeader(BOOKLET_SUMMARY_HEADER, encodeURIComponent(JSON.stringify({...summary, lowResolution: summary.lowResolution.slice(0, MOST_PHOTOS_LISTED)})));
      }
      res.type("application/pdf").send(pdf);
    } catch (error) {
      const problem = error instanceof PdfRenderError ? error : new PdfRenderError(PdfFailure.FAILED);
      res.status(PDF_FAILURE_STATUS[problem.failure]).json({error: problem.message, places: problem.places});
    }
  }
}
