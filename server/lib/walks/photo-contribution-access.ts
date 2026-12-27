import { NextFunction, Request, Response } from "express";
import debug from "debug";
import { isArray } from "es-toolkit/compat";
import { envConfig } from "../env-config/env-config";
import { queryKey } from "../mongo/controllers/config";
import { ConfigKey } from "../../../projects/ngx-ramblers/src/app/models/config.model";
import { WalksConfig } from "../../../projects/ngx-ramblers/src/app/models/walks-config.model";
import { AccessLevel } from "../../../projects/ngx-ramblers/src/app/models/member-resource.model";
import { DEFAULT_PHOTO_DROP_BOX_ALBUM_NAME, RootFolder, SystemConfig } from "../../../projects/ngx-ramblers/src/app/models/system.model";
import { isEventPhotoAlbumName, navbarPageContentCriteria } from "../../../projects/ngx-ramblers/src/app/functions/walks/walk-album-lookup";
import { PageContent } from "../../../projects/ngx-ramblers/src/app/models/content-text.model";
import { pageContent } from "../mongo/models/page-content";
import { systemConfig } from "../config/system-config";
import { AlbumContributor, ContentMetadata, ContentMetadataItem, contributorOwnsItem, dropBoxFileRejection } from "../../../projects/ngx-ramblers/src/app/models/content-metadata.model";
import { UploadedFile } from "../../../projects/ngx-ramblers/src/app/models/aws-object.model";
import * as fs from "fs";
import { WalkPhotosAddedNotificationRequest } from "../../../projects/ngx-ramblers/src/app/models/mail.model";
import { contentMetadata } from "../mongo/models/content-metadata";
import * as transforms from "../mongo/controllers/transforms";
import { dateTimeNowAsValue } from "../shared/dates";
import { MemberCookie } from "../../../projects/ngx-ramblers/src/app/models/member.model";
import { memberFromRequest } from "../auth/request-member";

const debugLog: debug.Debugger = debug(envConfig.logNamespace("photo-contribution-access"));
debugLog.enabled = true;

function withoutSurroundingSlashes(value: string): string {
  return (value || "").replace(/^\/+|\/+$/g, "");
}

export function photoDropBoxAlbumName(config: SystemConfig | null | undefined): string {
  return withoutSurroundingSlashes(config?.photoDropBox?.albumName?.trim() || DEFAULT_PHOTO_DROP_BOX_ALBUM_NAME);
}

export function walkPhotoContributionPublic(walksConfig: WalksConfig | null | undefined): boolean {
  return walksConfig?.walkPhotoContributionAccessLevel === AccessLevel.PUBLIC;
}

export function photoDropBoxContributionPublic(walksConfig: WalksConfig | null | undefined, config: SystemConfig | null | undefined): boolean {
  const accessLevel = config?.photoDropBox?.accessLevel || walksConfig?.walkPhotoContributionAccessLevel;
  return accessLevel === AccessLevel.PUBLIC;
}

export function isPhotoDropBoxAlbumName(config: SystemConfig | null | undefined, albumName: string): boolean {
  return withoutSurroundingSlashes(albumName) === photoDropBoxAlbumName(config);
}

export function publicContributionAllowedForAlbum(walksConfig: WalksConfig | null | undefined, config: SystemConfig | null | undefined, navbarPages: PageContent[], albumName: string): boolean {
  if (isPhotoDropBoxAlbumName(config, albumName)) {
    return photoDropBoxContributionPublic(walksConfig, config);
  } else {
    return walkPhotoContributionPublic(walksConfig) && isEventPhotoAlbumName(config, navbarPages, albumName);
  }
}

export function albumNameFromUploadFolder(rootFolder: string): string | null {
  const folder = withoutSurroundingSlashes(rootFolder);
  const prefix = `${RootFolder.carousels}/`;
  return folder.startsWith(prefix) ? folder.substring(prefix.length) : null;
}

async function navbarPageContents(config: SystemConfig): Promise<PageContent[]> {
  const criteria = navbarPageContentCriteria(config?.group?.pages);
  return criteria ? pageContent.find(criteria).lean<PageContent[]>().exec() : [];
}

async function publicContributionAllowed(albumName: string): Promise<boolean> {
  const config = await systemConfig();
  return publicContributionAllowedForAlbum(await walksConfig(), config, await navbarPageContents(config), albumName);
}

async function walksConfig(): Promise<WalksConfig> {
  return (await queryKey(ConfigKey.WALKS))?.value;
}

export async function requirePhotoContributionAccess(req: Request, res: Response, next: NextFunction): Promise<void> {
  if (req.user) {
    next();
  } else {
    const config = await walksConfig();
    if (walkPhotoContributionPublic(config) || photoDropBoxContributionPublic(config, await systemConfig())) {
      debugLog("allowing public photo contribution request to", req.originalUrl);
      next();
    } else {
      res.status(401).json({error: "Please log in"});
    }
  }
}

export async function restrictPublicUploadToAlbums(req: Request, res: Response, next: NextFunction): Promise<void> {
  if (req.user) {
    next();
  } else {
    const albumName = albumNameFromUploadFolder(req.query["root-folder"]?.toString() || "");
    if (!albumName) {
      res.status(403).json({error: "Public uploads are limited to photo albums"});
    } else if (!(await publicContributionAllowed(albumName))) {
      res.status(401).json({error: "Please log in"});
    } else {
      next();
    }
  }
}

export function uploadedFileRejections(files: Pick<UploadedFile, "originalname" | "size">[]): string[] {
  return (files || []).map(file => dropBoxFileRejection(file.originalname, file.size)).filter(Boolean);
}

export async function uploadedFileRejectionsForFolder(rootFolder: string, files: Pick<UploadedFile, "originalname" | "size">[]): Promise<string[]> {
  const albumName = albumNameFromUploadFolder(rootFolder);
  return !!albumName && isPhotoDropBoxAlbumName(await systemConfig(), albumName) ? uploadedFileRejections(files) : [];
}

export async function rejectBlockedContributionUploads(req: Request, res: Response, next: NextFunction): Promise<void> {
  const files = (req.files || []) as UploadedFile[];
  const rejections = req.user
    ? await uploadedFileRejectionsForFolder(req.query["root-folder"]?.toString() || "", files)
    : uploadedFileRejections(files);
  if (rejections.length > 0) {
    files.forEach(file => fs.promises.unlink(file.path).catch(() => undefined));
    debugLog("rejecting contribution upload:", rejections);
    res.status(400).json({responses: [], errors: rejections.map(message => ({responseData: {message}}))});
  } else {
    next();
  }
}

export async function restrictPublicNotificationToPublicDestination(req: Request, res: Response, next: NextFunction): Promise<void> {
  if (req.user) {
    next();
  } else {
    const request: WalkPhotosAddedNotificationRequest = req.body;
    const config = await walksConfig();
    const allowed = request?.walkId ? walkPhotoContributionPublic(config) : photoDropBoxContributionPublic(config, await systemConfig());
    if (allowed) {
      next();
    } else {
      res.status(401).json({error: "Please log in"});
    }
  }
}

function publicDraftItem(item: ContentMetadataItem, uploadedAt: number): ContentMetadataItem {
  const {_id, ...rest} = item as ContentMetadataItem & {_id?: unknown};
  return {...rest, draft: true, uploadedBy: null, uploadedAt: item.uploadedAt || uploadedAt};
}

export function photoAlbumCurator(member: Partial<MemberCookie> | null | undefined): boolean {
  return !!(member?.contentAdmin || member?.walkAdmin || member?.socialAdmin);
}

export function dropBoxFilesForReader(files: ContentMetadataItem[], contributor: AlbumContributor, contributedImages: string[]): ContentMetadataItem[] {
  return (files || []).filter(file => contributorOwnsItem(contributor, file) || contributedImages.includes(file.image));
}

export function dropBoxFilesForUpdate(existing: ContentMetadataItem[], requested: ContentMetadataItem[], contributor: AlbumContributor): ContentMetadataItem[] {
  const hidden = (existing || []).filter(file => !contributorOwnsItem(contributor, file));
  const hiddenImages = new Set(hidden.map(file => file.image));
  return [...(requested || []).filter(file => !hiddenImages.has(file.image)), ...hidden];
}

function albumIsPhotoDropBox(album: Partial<ContentMetadata>, config: SystemConfig): boolean {
  return album?.name ? isPhotoDropBoxAlbumName(config, album.name) : !("contentMetaDataType" in (album || {}));
}

export function withPhotoDropBoxRedacted(body: any, config: SystemConfig, contributor: AlbumContributor, contributedImages: string[]): any {
  const redact = (album: ContentMetadata) => album?.files && albumIsPhotoDropBox(album, config)
    ? {...album, files: dropBoxFilesForReader(album.files, contributor, contributedImages)}
    : album;
  if (isArray(body?.response)) {
    return {...body, response: body.response.map(redact)};
  } else if (body?.response) {
    return {...body, response: redact(body.response)};
  } else {
    return body;
  }
}

export async function redactPhotoDropBoxForReader(req: Request, res: Response, next: NextFunction): Promise<void> {
  const member: Partial<MemberCookie> | null = (req.user as MemberCookie) ?? await memberFromRequest(req);
  if (photoAlbumCurator(member)) {
    next();
  } else {
    const config = await systemConfig();
    const json = res.json.bind(res);
    res.json = (body: any) => json(withPhotoDropBoxRedacted(body, config, {memberId: member?.memberId}, res.locals.contributedImages || []));
    next();
  }
}

async function keepHiddenDropBoxFiles(req: Request, res: Response, next: NextFunction): Promise<void> {
  const member = req.user as MemberCookie;
  if (photoAlbumCurator(member)) {
    next();
  } else {
    const existing: ContentMetadata = await contentMetadata.findById(req.params.id).lean().then(doc => doc ? transforms.toObjectWithId(doc) as ContentMetadata : null);
    if (existing && isPhotoDropBoxAlbumName(await systemConfig(), existing.name)) {
      const requested: ContentMetadata = req.body;
      req.body = {...existing, files: dropBoxFilesForUpdate(existing.files, requested?.files, {memberId: member?.memberId})};
      debugLog("member", member?.memberId, "updating own drop box files only");
    }
    next();
  }
}

export async function restrictPublicMetadataUpdateToDraftAdditions(req: Request, res: Response, next: NextFunction): Promise<void> {
  if (req.user) {
    await keepHiddenDropBoxFiles(req, res, next);
  } else {
    const existing: ContentMetadata = await contentMetadata.findById(req.params.id).lean().then(doc => doc ? transforms.toObjectWithId(doc) as ContentMetadata : null);
    const requested: ContentMetadata = req.body;
    const existingImages = new Set((existing?.files || []).map(file => file.image).filter(Boolean));
    const additions = (requested?.files || []).filter(file => !!file?.image && !existingImages.has(file.image));
    const unidentified = additions.filter(file => !file.uploadedByEmail);
    if (!existing) {
      res.status(404).json({error: "Album not found"});
    } else if (existing.rootFolder !== RootFolder.carousels) {
      res.status(403).json({error: "Public contributions are limited to photo albums"});
    } else if (!(await publicContributionAllowed(existing.name))) {
      res.status(401).json({error: "Please log in"});
    } else if (additions.length === 0) {
      res.status(403).json({error: "Public contributions may only add files"});
    } else if (unidentified.length > 0) {
      res.status(400).json({error: "Each file needs the contributor's email address"});
    } else {
      const uploadedAt = dateTimeNowAsValue();
      req.body = {...existing, files: [...additions.map(item => publicDraftItem(item, uploadedAt)), ...existing.files]};
      res.locals.contributedImages = additions.map(file => file.image);
      debugLog("public contribution adding", additions.length, "draft files to", existing.name);
      next();
    }
  }
}

export async function ensurePhotoDropBoxAlbum(req: Request, res: Response): Promise<void> {
  try {
    const config = await systemConfig();
    if (!req.user && !photoDropBoxContributionPublic(await walksConfig(), config)) {
      res.status(401).json({error: "Please log in"});
    } else {
      const name = photoDropBoxAlbumName(config);
      const existing = await contentMetadata.findOne({rootFolder: RootFolder.carousels, name}).lean();
      const album = existing ?? (await contentMetadata.create({rootFolder: RootFolder.carousels, name, files: [], imageTags: []})).toObject();
      if (!existing) {
        debugLog("created photo drop box album", name);
      }
      res.json({request: {messageType: "photo-drop-box"}, response: transforms.toObjectWithId(album)});
    }
  } catch (error) {
    debugLog("photo drop box album failed:", (error as Error).message);
    res.status(500).json({error: (error as Error).message});
  }
}
