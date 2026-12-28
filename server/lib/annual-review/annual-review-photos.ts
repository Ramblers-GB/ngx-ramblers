import debug from "debug";
import * as fs from "fs";
import multer from "multer";
import sharp from "sharp";
import { NextFunction, Request, Response } from "express";
import { envConfig } from "../env-config/env-config";
import { putBufferDirect } from "../aws/aws-controllers";
import { isAwsUploadErrorResponse } from "../aws/aws-utils";
import { generateUid } from "../shared/string-utils";
import { RootFolder } from "../../../projects/ngx-ramblers/src/app/models/system.model";
import { ANNUAL_REVIEW_MAX_PHOTO_BYTES, AnnualReviewPhoto } from "../../../projects/ngx-ramblers/src/app/models/annual-review.model";
import { UploadedFile } from "../../../projects/ngx-ramblers/src/app/models/aws-object.model";

const debugLog: debug.Debugger = debug(envConfig.logNamespace("annual-review-photos"));
debugLog.enabled = true;

const LONGEST_EDGE = 2560;
const LONGEST_PRINT_EDGE = 4300;
const JPEG_QUALITY = 86;
const photoUpload = multer({dest: envConfig.server.uploadDir, limits: {fileSize: ANNUAL_REVIEW_MAX_PHOTO_BYTES, files: 1}}).single("file");

export function receivePhoto(req: Request, res: Response, next: NextFunction): void {
  photoUpload(req, res, (error: unknown) => {
    if (error) {
      res.status(400).json({error: `The photo could not be received: ${(error as Error).message}`});
    } else {
      next();
    }
  });
}

export async function webPhoto(source: string | Buffer, longestEdge = LONGEST_EDGE): Promise<{buffer: Buffer; width: number; height: number}> {
  const {data, info} = await sharp(source)
    .rotate()
    .resize({width: longestEdge, height: longestEdge, fit: "inside", withoutEnlargement: true})
    .flatten({background: "#ffffff"})
    .toColourspace("srgb")
    .jpeg({quality: JPEG_QUALITY, mozjpeg: true, progressive: true})
    .toBuffer({resolveWithObject: true});
  return {buffer: data, width: info.width, height: info.height};
}

async function storedPhoto(buffer: Buffer): Promise<string | null> {
  const fileName = `${generateUid()}.jpeg`;
  const stored = await putBufferDirect(RootFolder.siteContent, fileName, buffer, "image/jpeg");
  return isAwsUploadErrorResponse(stored) ? null : `${RootFolder.siteContent}/${fileName}`;
}

async function printCopy(source: string): Promise<string | null> {
  const {width, height} = await sharp(source).metadata();
  return Math.max(width, height) > LONGEST_EDGE ? storedPhoto((await webPhoto(source, LONGEST_PRINT_EDGE)).buffer) : null;
}

export async function storePhoto(req: Request, res: Response): Promise<void> {
  const file = req.file as unknown as UploadedFile;
  if (!file) {
    res.status(400).json({error: "Choose a photo to add"});
  } else {
    try {
      const {buffer, width, height} = await webPhoto(file.path);
      const imageSource = await storedPhoto(buffer);
      if (!imageSource) {
        res.status(502).json({error: "The photo could not be stored. Please try again."});
      } else {
        const printSource = await printCopy(file.path);
        const photo: AnnualReviewPhoto = {imageSource, ...(printSource ? {printSource} : {}), caption: "", width, height};
        res.json({response: photo});
      }
    } catch (error) {
      debugLog("photo rejected:", (error as Error).message);
      res.status(400).json({error: "That file could not be read as a photo. Please use a JPEG or PNG."});
    } finally {
      await fs.promises.unlink(file.path).catch(error => debugLog("temporary file clean-up failed:", (error as Error).message));
    }
  }
}
