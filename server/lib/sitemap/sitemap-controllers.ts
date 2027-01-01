import { Request, Response } from "express";
import debug from "debug";
import { envConfig } from "../env-config/env-config";
import { createErrorDebugLog } from "../shared/error-debug-log";
import { siteBaseUrl } from "../config/site-base-url";
import { hiddenFromSearchEngines } from "../seo/search-engine-visibility";
import { publicSitePaths } from "../mongo/controllers/site-search";
import { FOR_AI_PATH } from "../content-export/ai-discovery";
import { escapeHtml } from "../../../projects/ngx-ramblers/src/app/functions/strings";

const debugLog = debug(envConfig.logNamespace("sitemap"));
debugLog.enabled = false;
const errorDebugLog = createErrorDebugLog("sitemap");

function urlEntry(location: string): string {
  return `  <url><loc>${escapeHtml(location)}</loc></url>`;
}

async function sendSitemap(res: Response): Promise<void> {
  const baseUrl = await siteBaseUrl();
  const paths = baseUrl ? await publicSitePaths() : null;
  if (!baseUrl) {
    res.status(404).type("text/plain").send("Sitemap unavailable: site address not configured");
  } else if (!paths) {
    res.status(503).setHeader("Retry-After", "60");
    res.type("text/plain").send("Sitemap is being generated - please retry shortly");
  } else {
    const locations = [baseUrl, `${baseUrl}/${FOR_AI_PATH}`]
      .concat(paths.map(path => `${baseUrl}/${path.replace(/^\/+/, "")}`));
    const xml = [
      `<?xml version="1.0" encoding="UTF-8"?>`,
      `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">`,
      ...locations.map(urlEntry),
      `</urlset>`
    ].join("\n");
    debugLog("sitemapXml: returning", locations.length, "urls for base", baseUrl);
    res.setHeader("Cache-Control", "public, max-age=3600");
    res.type("application/xml").send(xml);
  }
}

export async function sitemapXml(req: Request, res: Response): Promise<void> {
  try {
    if (await hiddenFromSearchEngines()) {
      res.status(404).type("text/plain").send("Sitemap unavailable: this site is hidden from search engines");
    } else {
      await sendSitemap(res);
    }
  } catch (error) {
    errorDebugLog("sitemapXml failed:", error);
    res.status(500).type("text/plain").send("Sitemap generation failed");
  }
}

async function robotsLines(): Promise<string[]> {
  const baseUrl = await hiddenFromSearchEngines() ? null : await siteBaseUrl();
  const lines = [
    "User-agent: *",
    "Disallow: /admin",
    "Disallow: /login",
    "Disallow: /logout",
    "Disallow: /api/os-maps/tiles/",
    "Allow: /"
  ];
  return baseUrl ? lines.concat(["", `Sitemap: ${baseUrl}/sitemap.xml`]) : lines;
}

export async function robotsTxt(req: Request, res: Response): Promise<void> {
  try {
    const lines = await robotsLines();
    res.setHeader("Cache-Control", "public, max-age=3600");
    res.type("text/plain").send(lines.join("\n"));
  } catch (error) {
    errorDebugLog("robotsTxt failed:", error);
    res.status(500).type("text/plain").send("robots.txt generation failed");
  }
}
