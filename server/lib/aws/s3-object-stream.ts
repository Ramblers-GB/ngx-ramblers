import { Response } from "express";
import { Readable } from "stream";
import { pipeline } from "stream/promises";

export function abortSignalForResponse(res: Response): AbortSignal {
  const controller = new AbortController();
  res.once("close", () => controller.abort());
  return controller.signal;
}

export async function streamToResponse(body: Readable, res: Response, headers: Record<string, string>): Promise<void> {
  if (res.destroyed) {
    body.destroy();
  } else {
    res.writeHead(200, headers);
    await pipeline(body, res);
  }
}
