import express from "express";
import * as authConfig from "../../auth/auth-config";
import { contentMetadata } from "../models/content-metadata";
import * as crudController from "../controllers/crud-controller";
import { ContentMetadata } from "../../../../projects/ngx-ramblers/src/app/models/content-metadata.model";
import {copyImageToAlbum} from "../controllers/content-metadata-copy";
import { ensurePhotoDropBoxAlbum, redactPhotoDropBoxForReader, requirePhotoContributionAccess, restrictPublicMetadataUpdateToDraftAdditions } from "../../walks/photo-contribution-access";

const controller = crudController.create<ContentMetadata>(contentMetadata);
const router = express.Router();

router.post("", authConfig.authenticate(), controller.create);
router.post("/copy-image", authConfig.authenticate(), copyImageToAlbum);
router.post("/photo-drop-box", authConfig.optionalAuthenticate(), redactPhotoDropBoxForReader, ensurePhotoDropBoxAlbum);
router.put("/:id", authConfig.optionalAuthenticate(), requirePhotoContributionAccess, restrictPublicMetadataUpdateToDraftAdditions, redactPhotoDropBoxForReader, controller.update);
router.get("", redactPhotoDropBoxForReader, controller.findByConditions);
router.get("/all", redactPhotoDropBoxForReader, controller.all);
router.delete("/:id", authConfig.authenticate(), controller.deleteOne);

export const contentMetadataRoutes = router;
