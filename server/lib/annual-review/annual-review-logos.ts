import debug from "debug";
import sharp from "sharp";
import { envConfig } from "../env-config/env-config";
import { systemConfig } from "../config/system-config";
import { annualReviewSection } from "../mongo/models/annual-review-section";
import { toObjectWithId } from "../mongo/controllers/transforms";
import { putBufferDirect } from "../aws/aws-controllers";
import { isAwsUploadErrorResponse } from "../aws/aws-utils";
import { generateUid } from "../shared/string-utils";
import { fetchPublicSiteDocument } from "../site-registration/public-site-fetch";
import { ConfigKey } from "../../../projects/ngx-ramblers/src/app/models/config.model";
import { ENVIRONMENT_SUBDOMAIN_BASE } from "../../../projects/ngx-ramblers/src/app/models/environment-setup.model";
import { RamblersDirectoryLogo } from "../../../projects/ngx-ramblers/src/app/models/site-registration.model";
import { AreaGroup, RootFolder, SystemConfig } from "../../../projects/ngx-ramblers/src/app/models/system.model";
import { AnnualReviewSection } from "../../../projects/ngx-ramblers/src/app/models/annual-review.model";
import { groupForSection } from "../../../projects/ngx-ramblers/src/app/functions/annual-review-groups";

const debugLog: debug.Debugger = debug(envConfig.logNamespace("annual-review-logos"));
debugLog.enabled = true;

const PLATFORM_SITE = `https://www.${ENVIRONMENT_SUBDOMAIN_BASE}`;
const LOGO_WIDTH = 900;
const LOGO_HEIGHT = 400;
const REQUEST_TIMEOUT = 15000;

async function platformResponse(path: string): Promise<Response> {
  const response = await fetch(`${PLATFORM_SITE}${path}`, {signal: AbortSignal.timeout(REQUEST_TIMEOUT)});
  if (response.ok) {
    return response;
  } else {
    throw new Error(`The logo directory returned HTTP ${response.status}`);
  }
}

async function directoryLogo(group: AreaGroup): Promise<Buffer | null> {
  const query = new URLSearchParams({groupName: group.name, areaName: ""});
  const logo = await (await platformResponse(`/api/site-registration/logo?${query}`)).json() as RamblersDirectoryLogo | null;
  return logo?.awsFileName ? Buffer.from(await (await platformResponse(`/api/aws/s3/${logo.awsFileName}`)).arrayBuffer()) : null;
}

export function selectedLogoFrom(config: SystemConfig | null | undefined): string | null {
  const images = config?.logos?.images || [];
  return images.find(image => image.originalFileName === config?.header?.selectedLogo)?.awsFileName || null;
}

async function websiteLogo(group: AreaGroup): Promise<Buffer | null> {
  if (group.externalUrl) {
    const site = new URL(group.externalUrl).origin;
    const text = (await fetchPublicSiteDocument(`${site}/api/database/config?key=${ConfigKey.SYSTEM}`)).toString("utf8");
    const logo = text.startsWith("{") ? selectedLogoFrom(JSON.parse(text)?.response) : null;
    return logo ? await fetchPublicSiteDocument(`${site}/api/aws/s3/${logo}`) : null;
  } else {
    return null;
  }
}

async function logoOrNull(source: (group: AreaGroup) => Promise<Buffer | null>, group: AreaGroup): Promise<Buffer | null> {
  try {
    return await source(group);
  } catch (error) {
    debugLog("logo not available for %s: %s", group.name, (error as Error).message);
    return null;
  }
}

export async function reviewLogo(source: Buffer): Promise<Buffer> {
  return sharp(source)
    .trim()
    .resize({width: LOGO_WIDTH, height: LOGO_HEIGHT, fit: "inside", withoutEnlargement: true})
    .png({compressionLevel: 9, palette: true})
    .toBuffer();
}

async function storedLogo(group: AreaGroup): Promise<string | null> {
  const source = await logoOrNull(directoryLogo, group) || await logoOrNull(websiteLogo, group);
  if (source) {
    const fileName = `annual-review-${generateUid()}.png`;
    const stored = await putBufferDirect(RootFolder.logos, fileName, await reviewLogo(source), "image/png");
    return isAwsUploadErrorResponse(stored) ? null : `${RootFolder.logos}/${fileName}`;
  } else {
    return null;
  }
}

async function sectionWithLogo(section: AnnualReviewSection, groups: AreaGroup[]): Promise<AnnualReviewSection> {
  const group = section.logo ? null : groupForSection(section, groups);
  const logo = group ? await storedLogo(group).catch(error => {
    debugLog("logo could not be stored for %s: %s", group.name, (error as Error).message);
    return null;
  }) : null;
  if (group) {
    const updated = await annualReviewSection.findByIdAndUpdate(section.id, {$set: {groupCode: group.groupCode, ...(logo ? {logo} : {})}}, {new: true}).exec();
    return updated ? toObjectWithId(updated) as AnnualReviewSection : section;
  } else {
    return section;
  }
}

export async function sectionsWithLogos(sections: AnnualReviewSection[]): Promise<AnnualReviewSection[]> {
  const groups = (await systemConfig())?.area?.groups || [];
  return Promise.all(sections.map(section => sectionWithLogo(section, groups)));
}
