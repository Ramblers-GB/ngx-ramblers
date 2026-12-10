import debug from "debug";
import { Attachment } from "mailparser";
import { envConfig } from "../env-config/env-config";
import { InboxAttachment } from "../../../projects/ngx-ramblers/src/app/models/inbox.model";
import type { S3ClientAndBucket } from "../aws/aws-controllers";

const debugLog = debug(envConfig.logNamespace("inbox-attachment-store"));
debugLog.enabled = true;

export async function storeInboxAttachmentBuffer(filename: string, contentType: string, buffer: Buffer, contentId: string | null, sizeBytes?: number, target?: S3ClientAndBucket): Promise<InboxAttachment> {
  const safeName = filename || "attachment";
  const size = sizeBytes || buffer.length;
  const metadataOnly: InboxAttachment = {filename: safeName, contentType, sizeBytes: size, s3Key: "", contentId};
  const [
    {RootFolder},
    {putBufferDirect},
    {generateAwsFileName, isAwsUploadErrorResponse}
  ] = await Promise.all([
    import("../../../projects/ngx-ramblers/src/app/models/system.model"),
    import("../aws/aws-controllers"),
    import("../aws/aws-utils")
  ]);
  const awsFileName = generateAwsFileName(safeName);
  const uploadResult = await putBufferDirect(RootFolder.inboxAttachments, awsFileName, buffer, contentType, target);
  if (isAwsUploadErrorResponse(uploadResult)) {
    debugLog("attachment upload to S3 failed for", safeName, "->", uploadResult.error);
    return metadataOnly;
  }
  return {filename: safeName, contentType, sizeBytes: size, s3Key: `${RootFolder.inboxAttachments}/${awsFileName}`, contentId};
}

export async function storeParsedAttachments(attachments: Attachment[], target?: S3ClientAndBucket): Promise<InboxAttachment[]> {
  return attachments.reduce<Promise<InboxAttachment[]>>(async (accumulatorPromise, attachment) => {
    const accumulator = await accumulatorPromise;
    const stored = await storeInboxAttachmentBuffer(
      attachment.filename ?? "attachment",
      attachment.contentType ?? "application/octet-stream",
      attachment.content,
      attachment.cid ?? null,
      attachment.size,
      target
    );
    if (!stored.s3Key) {
      throw new Error("An attachment could not be stored");
    } else {
      return accumulator.concat(stored);
    }
  }, Promise.resolve([]));
}
