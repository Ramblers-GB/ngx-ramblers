import * as crypto from "crypto";
import debug from "debug";
import { envConfig } from "../env-config/env-config";
import { putBufferDirect, S3ClientAndBucket } from "../aws/aws-controllers";
import { RootFolder } from "../../../projects/ngx-ramblers/src/app/models/system.model";
import { PdfImageUploader } from "./document-conversion";

const debugLog = debug(envConfig.logNamespace("converted-image-upload"));
debugLog.enabled = false;

const CONVERTED_IMAGES_FOLDER = "converted-images";

export function convertedImageUploader(rootFolder: RootFolder, target?: S3ClientAndBucket, onFailure: (message: string) => void = () => undefined): PdfImageUploader {
  const folder = `${rootFolder}/${CONVERTED_IMAGES_FOLDER}`;
  return async image => {
    const fileName = `${crypto.createHash("sha256").update(image.buffer.toString("base64")).digest("hex").slice(0, 32)}.png`;
    const result = await putBufferDirect(folder, fileName, image.buffer, "image/png", target);
    if ("error" in result) {
      debugLog("image upload failed:", result.error);
      onFailure(`Could not save a photo from the document: ${result.error}`);
      return null;
    } else {
      return `${folder}/${fileName}`;
    }
  };
}
