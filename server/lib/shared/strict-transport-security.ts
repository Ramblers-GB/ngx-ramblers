import { NextFunction, Request, Response } from "express";

export const STRICT_TRANSPORT_SECURITY_HEADER = "Strict-Transport-Security";
export const STRICT_TRANSPORT_SECURITY_VALUE = `max-age=${180 * 24 * 60 * 60}`;

export function strictTransportSecurity(req: Request, res: Response, next: NextFunction): void {
  if (req.secure) {
    res.setHeader(STRICT_TRANSPORT_SECURITY_HEADER, STRICT_TRANSPORT_SECURITY_VALUE);
  }
  next();
}
