export enum PdfFailure {
  BUSY = "busy",
  FAILED = "failed",
  NOT_STORED = "not-stored",
  OUT_OF_DATE = "out-of-date",
  PHOTOS_MISSING = "photos-missing",
  TOO_LONG = "too-long",
  UNREACHABLE = "unreachable"
}

export const PDF_FAILURE_MESSAGES: Record<PdfFailure, string> = {
  [PdfFailure.BUSY]: "Another PDF is being created. Please try again in a minute.",
  [PdfFailure.FAILED]: "The PDF could not be created. Please try again.",
  [PdfFailure.NOT_STORED]: "The PDF was created but could not be stored. Please try again.",
  [PdfFailure.OUT_OF_DATE]: "The service that creates PDFs needs to be updated before it can create this one.",
  [PdfFailure.PHOTOS_MISSING]: "The PDF was not created, because some photos did not load. Try again, and if it happens again, remove or replace the missing photos.",
  [PdfFailure.TOO_LONG]: "The PDF took too long to create. Check that the preview opens and its photos load, then try again.",
  [PdfFailure.UNREACHABLE]: "The service that creates PDFs could not be reached. Please try again in a few minutes."
};

export const PDF_FAILURE_STATUS: Partial<Record<PdfFailure, number>> = {
  [PdfFailure.BUSY]: 429,
  [PdfFailure.FAILED]: 502,
  [PdfFailure.OUT_OF_DATE]: 404,
  [PdfFailure.PHOTOS_MISSING]: 424,
  [PdfFailure.TOO_LONG]: 504
};

export class PdfRenderError extends Error {
  constructor(readonly failure: PdfFailure, readonly places: string[] = []) {
    super(places.length > 0 ? `${PDF_FAILURE_MESSAGES[failure]} Look in: ${places.join(", ")}.` : PDF_FAILURE_MESSAGES[failure]);
    this.name = "PdfRenderError";
  }
}
