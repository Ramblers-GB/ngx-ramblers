import { requireCommitteeAttachmentAccess } from "./committee-file-access";
import { requireRouteFileAccess } from "../os-maps/os-maps-route-access";
import express from "express";
import * as authConfig from "../auth/auth-config";
import * as controller from "./aws-controllers";
import { receiveFileUpload, uploadFile } from "./file-upload";
import { abortChunkedUpload, completeChunkedUpload, receiveChunk, startChunkedUpload, uploadChunk } from "./chunked-upload-controllers";
import { rejectBlockedContributionUploads, requirePhotoContributionAccess, restrictPublicUploadToAlbums } from "../walks/photo-contribution-access";

const router = express.Router();

router.post("/s3/file-upload", authConfig.optionalAuthenticate(), requirePhotoContributionAccess, restrictPublicUploadToAlbums, receiveFileUpload, rejectBlockedContributionUploads, uploadFile);
router.post("/s3/chunked-upload/start", authConfig.authenticate(), startChunkedUpload);
router.post("/s3/chunked-upload/part", authConfig.authenticate(), receiveChunk, uploadChunk);
router.post("/s3/chunked-upload/complete", authConfig.authenticate(), completeChunkedUpload);
router.delete("/s3/chunked-upload", authConfig.authenticate(), abortChunkedUpload);
router.get("/list-buckets", controller.listBuckets);
router.get("/metadata/list-objects", authConfig.optionalAuthenticate(), controller.listObjects);
router.get("/metadata/list-prefixes", controller.listPrefixes);
router.get("/report/:bucket/*", controller.reportObject);
router.get("/s3/:bucket*", authConfig.optionalAuthenticate(), requireRouteFileAccess, requireCommitteeAttachmentAccess, controller.objectData);
router.get("/url-to-file", controller.urlToFile);

export const awsRoutes = router;
