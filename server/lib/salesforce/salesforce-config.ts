import debug from "debug";
import { ConfigDocument, ConfigKey } from "../../../projects/ngx-ramblers/src/app/models/config.model";
import { NextFunction, Request, Response } from "express";
import {
  INSIGHT_HUB_MEMBER_IMPORT_OFF_MESSAGE,
  insightHubMemberImportTurnedOff,
  SalesforceConfig
} from "../../../projects/ngx-ramblers/src/app/models/salesforce.model";
import { envConfig } from "../env-config/env-config";
import * as config from "../mongo/controllers/config";
import { stripTrailingSlash } from "../../../projects/ngx-ramblers/src/app/functions/strings";

const debugLog = debug(envConfig.logNamespace("salesforce-config"));
debugLog.enabled = false;

export function configuredSalesforce(): Promise<SalesforceConfig | null> {
  return config.queryKey(ConfigKey.SALESFORCE)
    .then((configDocument: ConfigDocument) => {
      const value = configDocument?.value as SalesforceConfig;
      debugLog("salesforceConfig loaded - enabled:", value?.enabled, "endpointBaseUrl:", value?.endpointBaseUrl);
      return value || null;
    });
}

export function persistSalesforceConfig(value: SalesforceConfig): Promise<ConfigDocument> {
  return config.createOrUpdateKey(ConfigKey.SALESFORCE, value);
}

export function salesforceEndpointBaseUrl(value: string | null | undefined): string {
  return stripTrailingSlash((value || "").trim());
}

export function parseGroupCodes(raw: string | null | undefined): string[] {
  if (!raw) return [];
  return raw.split(",").map(code => code.trim()).filter(code => code.length > 0);
}

export async function refuseWhenInsightHubMemberImportOff(req: Request, res: Response, next: NextFunction): Promise<void> {
  if (insightHubMemberImportTurnedOff(await configuredSalesforce())) {
    res.status(409).json({action: null, request: null, response: null, error: INSIGHT_HUB_MEMBER_IMPORT_OFF_MESSAGE});
  } else {
    next();
  }
}
