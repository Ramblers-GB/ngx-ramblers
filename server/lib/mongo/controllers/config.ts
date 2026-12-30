import debug from "debug";
import { Db } from "mongodb";
import { Request, Response } from "express";
import { ConfigDocument, ConfigKey, SECRET_MASK } from "../../../../projects/ngx-ramblers/src/app/models/config.model";
import {
  EnvironmentConfig,
  EnvironmentsConfig,
  FlyioPreviousCredentials
} from "../../../../projects/ngx-ramblers/src/app/models/environment-config.model";
import { envConfig } from "../../env-config/env-config";
import { hasAdminPrivilege, memberDescription, memberFromRequest, verifiedMember } from "../../auth/request-member";
import { decryptEnvironmentsSecrets, encryptEnvironmentsSecrets } from "../../environments/environments-secrets-cipher";
import { config } from "../models/config";
import * as crudController from "./crud-controller";
import * as transforms from "./transforms";
import { createDocumentRequest, parseError, toObjectWithId } from "./transforms";
import { enumForKey, enumValues } from "../../../../projects/ngx-ramblers/src/app/functions/enums";
import { ApiAction } from "../../../../projects/ngx-ramblers/src/app/models/api-response.model";
import { isArray, isNull, isObject, isString, isUndefined, keys } from "es-toolkit/compat";
import { broadcast } from "../../websockets/websocket-broadcaster";
import { MessageType } from "../../../../projects/ngx-ramblers/src/app/models/websocket.model";
import { dateTimeNowAsValue } from "../../shared/dates";
import { recaptchaFromGlobalConfig } from "../../config/recaptcha-keys";
import { addAnnualReviewsMenuItem } from "../../annual-review/annual-review-setup";
import { annualReviewsEnabled } from "../../../../projects/ngx-ramblers/src/app/functions/annual-review-access";
import { withEventAreas, withoutEventAreas } from "../../config/event-areas";

const debugLog = debug(envConfig.logNamespace("config"));
debugLog.enabled = false;
const secretsAccessLog = debug(envConfig.logNamespace("config:secrets-access"));
secretsAccessLog.enabled = true;
const controller = crudController.create<ConfigDocument>(config);

const sensitiveKeys = new Set([
  "apiKey",
  "apiKeysByGroupCode",
  "accessKey",
  "accessKeyId",
  "secretAccessKey",
  "clientSecret",
  "accessToken",
  "pageAccessToken",
  "appSecret",
  "refreshToken",
  "password",
  "username",
  "userName",
  "uri",
  "secretKey",
  "smtpPassword",
  "smtpPasswordSecondary",
  "pushVerificationToken",
  "vapidPrivateKey",
  "inboundWebhookSecret",
  "brevoEventsWebhookSecret",
]);

const identifierKeys = new Set([
  "username",
  "userName",
  "accessKeyId",
]);

const writeOnlyKeys = new Set([...sensitiveKeys].filter(key => !identifierKeys.has(key)));

enum ConfigAccess {
  ADMIN_ONLY,
  PUBLIC_WITH_REDACTION,
}

const configAccessPolicy: Record<ConfigKey, ConfigAccess> = {
  [ConfigKey.SITE_REGISTRATION]: ConfigAccess.ADMIN_ONLY,
  [ConfigKey.ADMIN_ALERTS]: ConfigAccess.ADMIN_ONLY,
  [ConfigKey.BOOKING]: ConfigAccess.PUBLIC_WITH_REDACTION,
  [ConfigKey.BREVO]: ConfigAccess.PUBLIC_WITH_REDACTION,
  [ConfigKey.SCHEDULED_TASKS]: ConfigAccess.ADMIN_ONLY,
  [ConfigKey.COMMITTEE]: ConfigAccess.PUBLIC_WITH_REDACTION,
  [ConfigKey.ENVIRONMENTS]: ConfigAccess.ADMIN_ONLY,
  [ConfigKey.MAIL]: ConfigAccess.ADMIN_ONLY,
  [ConfigKey.MAILCHIMP]: ConfigAccess.ADMIN_ONLY,
  [ConfigKey.MEETUP]: ConfigAccess.PUBLIC_WITH_REDACTION,
  [ConfigKey.MIGRATION]: ConfigAccess.PUBLIC_WITH_REDACTION,
  [ConfigKey.RELEASE_NOTE_UPDATE]: ConfigAccess.ADMIN_ONLY,
  [ConfigKey.LEGACY_REDIRECT]: ConfigAccess.PUBLIC_WITH_REDACTION,
  [ConfigKey.RAMBLERS_AREAS_CACHE]: ConfigAccess.PUBLIC_WITH_REDACTION,
  [ConfigKey.RAMBLERS_PUBLISH_QUEUE]: ConfigAccess.ADMIN_ONLY,
  [ConfigKey.SALESFORCE]: ConfigAccess.ADMIN_ONLY,
  [ConfigKey.MEMBER_SYNC_POLICY]: ConfigAccess.PUBLIC_WITH_REDACTION,
  [ConfigKey.PLATFORM_SEND_CONTROL]: ConfigAccess.ADMIN_ONLY,
  [ConfigKey.SYSTEM]: ConfigAccess.PUBLIC_WITH_REDACTION,
  [ConfigKey.WALKS]: ConfigAccess.PUBLIC_WITH_REDACTION,
};
export const create = controller.create;
export const all = controller.all;
export async function deleteOne(req: Request, res: Response) {
  if (await isAdminFromRequest(req)) {
    return controller.deleteOne(req, res);
  } else {
    return res.status(403).json({
      message: "Admin access required to delete system configuration",
      error: "Forbidden"
    });
  }
}

function criteriaForKey(configKey: ConfigKey) {
  const criteria = {key: {$eq: configKey}};
  debugLog("criteriaForKey:", configKey, "returning:", criteria);
  return criteria;
}

function configCriteriaFromBody(req: Request) {
  const configDocument: ConfigDocument = req.body;
  const configKey: ConfigKey = configDocument.key;
  return criteriaForKey(configKey);
}

function configKeyFromQuerystring(req: Request): ConfigKey {
  const keyAsString = req.query.key as string;
  const key = enumForKey(ConfigKey, keyAsString);
  if (key) {
    return key;
  } else {
    const message = keyAsString ? `invalid key ${keyAsString}` : `no key`;
    throw new Error(`${message} supplied in querystring - must be one of ${enumValues(ConfigKey).join(", ")}`);
  }
}

export async function createOrUpdate(req: Request, res: Response) {
  const isAdmin = await isAdminFromRequest(req);
  if (!isAdmin) {
    return res.status(403).json({
      message: "Admin access required to update system configuration",
      error: "Forbidden"
    });
  } else if (req.body?.key === ConfigKey.PLATFORM_SEND_CONTROL) {
    return res.status(403).json({
      message: "Platform send control can only be changed from Environment Management on the platform admin site",
      error: "Forbidden"
    });
  } else {
    return updateConfigDocument(req, res);
  }
}

async function updateConfigDocument(req: Request, res: Response) {
  const {document} = transforms.criteriaAndDocument(req);
  const criteria = configCriteriaFromBody(req);
  debugLog("pre-update:body:", req.body, "criteria:", criteria, "document:", document);

  try {
    const existingConfig = await config.findOne(criteria);
    const existingValue = decryptedValue(req.body?.key, existingConfig?.value);
    const incomingValue = req.body?.value;

    if (existingValue && incomingValue) {
      req.body.value = restoreSensitiveFields(existingValue, incomingValue);
      if (req.body?.key === ConfigKey.SYSTEM) {
        req.body.value = preserveCustomGeometry(existingValue, req.body.value);
      }
    }
    if (req.body?.key === ConfigKey.SYSTEM && req.body?.value) {
      req.body.value = withoutEventAreas(req.body.value);
    }
    if (req.body?.key === ConfigKey.ENVIRONMENTS && req.body?.value) {
      req.body.value = encryptEnvironmentsSecrets(req.body.value);
    }

    const documentRequest = createDocumentRequest(req);
    const result = await config.findOneAndUpdate(criteria, documentRequest, {upsert: true, new: true, useFindAndModify: false});
    debugLog("post-update:document:", documentRequest, "result:", result);
    if (req.body?.key === ConfigKey.SYSTEM && annualReviewsEnabled(req.body?.value) && !annualReviewsEnabled(existingValue)) {
      await addAnnualReviewsMenuItem(config.db.db as unknown as Db, message => debugLog(message))
        .catch(error => debugLog("Annual Reviews menu item could not be added:", (error as Error).message));
    }
    const decrypted = decryptedDocument(req.body?.key, toObjectWithId(result));
    const savedDocument = decrypted && req.body?.key === ConfigKey.SYSTEM ? {...decrypted, value: await withEventAreas(decrypted.value)} : decrypted;
    res.status(200).json({
      action: ApiAction.UPDATE,
      response: savedDocument ? {...savedDocument, value: configValueForRequester(req.body?.key, savedDocument.value, true)} : savedDocument
    });
    setTimeout(() => broadcast(MessageType.CONFIG_UPDATED, {key: req.body?.key}), 0);
  } catch (error) {
    return res.status(500).json({
      message: `Update of ${config.modelName} failed`,
      request: document,
      error: parseError(error)
    });
  }
}

function decryptedValue(configKey: ConfigKey, value: any): any {
  return configKey === ConfigKey.ENVIRONMENTS ? decryptEnvironmentsSecrets(value) : value;
}

function decryptedDocument(configKey: ConfigKey, configDocument: ConfigDocument): ConfigDocument {
  return configDocument && configKey === ConfigKey.ENVIRONMENTS
    ? {...configDocument, value: decryptEnvironmentsSecrets(configDocument.value)}
    : configDocument;
}

export function queryKey(configKey: ConfigKey): Promise<ConfigDocument> {
  return config.findOne(criteriaForKey(configKey))
    .then(response => decryptedDocument(configKey, toObjectWithId(response)));
}

export const SYSTEM_GEOMETRY_EXCLUSION: Record<string, 0 | 1> = { "value.area.groups.customGeometry": 0 };

export function queryKeyProjected(configKey: ConfigKey, projection: Record<string, 0 | 1>): Promise<ConfigDocument> {
  return config.findOne(criteriaForKey(configKey), projection)
    .then(response => decryptedDocument(configKey, toObjectWithId(response)));
}

function withPreservedFlyPreviousCredentials(
  existingValue: EnvironmentsConfig | null | undefined,
  incomingValue: EnvironmentsConfig
): EnvironmentsConfig {
  const canProcess = !!(incomingValue && isArray(incomingValue.environments));
  if (!canProcess) {
    return incomingValue;
  } else {
    const existingEnvs: EnvironmentConfig[] = existingValue?.environments || [];
    const environments = incomingValue.environments.map(env => {
      const prior = existingEnvs.find(item => item.environment === env.environment);
      const clearPrevious = !!(env.flyio && Object.prototype.hasOwnProperty.call(env.flyio, "previous") && !env.flyio.previous);
      const oldKey = prior?.flyio?.apiKey || "";
      const newKey = env.flyio?.apiKey || "";
      const oldOrg = prior?.flyio?.organisation || "";
      const newOrg = env.flyio?.organisation || "";
      const keyChanged = !!oldKey && !!newKey && oldKey !== newKey;
      const orgChanged = !!oldOrg && !!newOrg && oldOrg !== newOrg;
      const retainExistingPrevious = !!(prior?.flyio?.previous?.apiKey && !env.flyio?.previous);
      if (!prior?.flyio) {
        return env;
      } else if (clearPrevious) {
        const flyioWithoutPrevious = {...(env.flyio || {})};
        delete flyioWithoutPrevious.previous;
        return {...env, flyio: flyioWithoutPrevious};
      } else if (keyChanged || orgChanged) {
        const previous: FlyioPreviousCredentials = env.flyio?.previous?.apiKey
          ? env.flyio.previous
          : {
              apiKey: oldKey,
              organisation: oldOrg || "personal",
              appName: prior.flyio.appName || env.flyio?.appName || "",
              capturedAt: dateTimeNowAsValue()
            };
        return {
          ...env,
          flyio: {
            ...env.flyio,
            previous
          }
        };
      } else if (retainExistingPrevious) {
        return {
          ...env,
          flyio: {
            ...env.flyio,
            previous: prior.flyio.previous
          }
        };
      } else {
        return env;
      }
    });
    return {...incomingValue, environments};
  }
}

export async function createOrUpdateKey(configKey: ConfigKey, value: any): Promise<ConfigDocument> {
  const criteria = criteriaForKey(configKey);
  const existingValue = configKey === ConfigKey.ENVIRONMENTS
    ? decryptEnvironmentsSecrets((await config.findOne(criteria).lean().exec())?.value)
    : null;
  const valueToStore = configKey === ConfigKey.ENVIRONMENTS
    ? encryptEnvironmentsSecrets(withPreservedFlyPreviousCredentials(existingValue, value))
    : configKey === ConfigKey.SYSTEM ? withoutEventAreas(value) : value;
  const result = await config.findOneAndUpdate(
    criteria,
    { key: configKey, value: valueToStore },
    { upsert: true, new: true, useFindAndModify: false }
  );
  debugLog(`createOrUpdateKey: ${configKey} updated`);
  return decryptedDocument(configKey, toObjectWithId(result));
}

export async function handleQuery(req: Request, res: Response): Promise<any> {
  try {
    const configKey = configKeyFromQuerystring(req);
    const tokenPresent = hasAuthToken(req);
    const { isAdmin, tokenValid } = await resolveTokenStatus(req);

    if (configAccessPolicy[configKey] === ConfigAccess.ADMIN_ONLY && !isAdmin) {
      if (tokenPresent && !tokenValid) {
        debugLog(`Rejected expired/invalid token for admin-only config: ${configKey}`);
        return Promise.resolve(res.status(401).json({
          message: "Token expired or invalid",
          error: "Unauthorized"
        }));
      }
      debugLog(`Blocked unauthenticated access to admin-only config: ${configKey}`);
      return Promise.resolve(res.status(403).json({
        message: "Authentication required to access this configuration",
        error: "Forbidden"
      }));
    }

    const criteria = criteriaForKey(configKey);
    const projection = configKey === ConfigKey.SYSTEM ? SYSTEM_GEOMETRY_EXCLUSION : {};
    return config.findOne(criteria, projection)
      .then(async response => {
        const configDocument: ConfigDocument = decryptedDocument(configKey, toObjectWithId(response));
        if (configKey === ConfigKey.SYSTEM && configDocument?.value) {
          const fromGlobal = await recaptchaFromGlobalConfig();
          const recaptcha = configDocument.value.recaptcha || {};
          configDocument.value = {
            ...await withEventAreas(configDocument.value),
            recaptcha: {
              ...recaptcha,
              siteKey: recaptcha.siteKey || fromGlobal.siteKey || "",
              secretKey: recaptcha.secretKey || fromGlobal.secretKey || ""
            }
          };
        }
        const redactedValue = configValueForRequester(configKey, configDocument?.value, isAdmin);
        if (isAdmin && configKey === ConfigKey.ENVIRONMENTS) {
          secretsAccessLog("Environments document with secret values returned to %s", memberDescription(await memberFromRequest(req)));
        }
        debugLog(req.query, "findByConditions:criteria", criteria, "isAdmin:", isAdmin);
        return res.status(200).json({
          action: ApiAction.QUERY,
          response: redactedValue
        });
      })
      .catch(error => {
        controller.errorDebugLog(`findByConditions: ${config.modelName} error: ${error}`);
        res.status(500).json({
          message: `${config.modelName} query failed`,
          request: req.query,
          error: parseError(error),
          stack: error.stack
        });
      });
  } catch (e) {
    controller.errorDebugLog("findByConditions:catch", e);
    res.status(500).json({
      message: `query of config key failed`,
      request: req.query,
      error: parseError(e)
    });
  }
}

function hasAuthToken(req: Request): boolean {
  const authHeader = req.headers?.authorization || "";
  return authHeader.startsWith("Bearer ");
}

async function resolveTokenStatus(req: Request) {
  if (!hasAuthToken(req)) {
    return { isAdmin: false, tokenValid: true };
  }
  try {
    return { isAdmin: hasAdminPrivilege(await verifiedMember(req)), tokenValid: true };
  } catch (error) {
    debugLog("Token verification failed:", error);
    return { isAdmin: false, tokenValid: false };
  }
}

async function isAdminFromRequest(req: Request): Promise<boolean> {
  try {
    return hasAdminPrivilege(await verifiedMember(req));
  } catch {
    return false;
  }
}

export function configValueForRequester(configKey: ConfigKey, value: any, isAdmin: boolean): any {
  if (!isAdmin) {
    return redactKeys(value, sensitiveKeys);
  } else if (configKey === ConfigKey.ENVIRONMENTS) {
    return value;
  } else {
    return redactKeys(value, writeOnlyKeys);
  }
}

function redactKeys(value: any, keysToRedact: Set<string>): any {
  if (isNull(value) || isUndefined(value) || !isObject(value)) {
    return value;
  } else if (isArray(value)) {
    return value.map(item => redactKeys(item, keysToRedact));
  } else {
    return Object.fromEntries(keys(value).map(key => [key, keysToRedact.has(key) ? maskedValue(value[key]) : redactKeys(value[key], keysToRedact)]));
  }
}

function maskedValue(value: any): any {
  if (isPlainMap(value)) {
    return Object.fromEntries(keys(value).map(key => [key, value[key] ? SECRET_MASK : null]));
  } else {
    return value ? SECRET_MASK : null;
  }
}

function maskedSensitiveValue(value: any): boolean {
  return isString(value) && value.trim() === SECRET_MASK;
}

function preserveCustomGeometry(existingValue: any, incomingValue: any): any {
  const existingGroups = existingValue?.area?.groups;
  const incomingGroups = incomingValue?.area?.groups;
  if (!isArray(existingGroups) || !isArray(incomingGroups)) {
    return incomingValue;
  }
  const geometryByGroupCode = new Map(existingGroups
    .filter((group: any) => group?.customGeometry)
    .map((group: any) => [group.groupCode, group.customGeometry]));
  const groups = incomingGroups.map((group: any) => group && !("customGeometry" in group) && geometryByGroupCode.has(group.groupCode)
    ? { ...group, customGeometry: geometryByGroupCode.get(group.groupCode) }
    : group);
  return { ...incomingValue, area: { ...incomingValue.area, groups } };
}

export function restoreSensitiveFields(existingValue: any, incomingValue: any): any {
  return restoreValue(existingValue, incomingValue);
}

function restoreValue(existing: any, incoming: any): any {
  if (isNull(existing) || isUndefined(existing)) {
    return incoming;
  } else if (isNull(incoming) || isUndefined(incoming)) {
    return existing;
  } else if (isArray(existing) && isArray(incoming)) {
    return incoming.map((item, index) => restoreValue(existing[index], item));
  } else if (isObject(existing) && isObject(incoming)) {
    return keys(existing).filter(key => sensitiveKeys.has(key) || key in incoming).reduce((merged, key) =>({...merged, [key]: restoredField(key, existing[key], incoming)}), {...incoming});
  } else {
    return incoming;
  }
}

function restoredField(key: string, existing: any, incoming: any): any {
  const incomingValue = incoming[key];
  if (sensitiveKeys.has(key) && isPlainMap(existing) && isPlainMap(incomingValue)) {
    return Object.fromEntries(keys(incomingValue).map(entryKey => [entryKey, maskedSensitiveValue(incomingValue[entryKey]) ? existing[entryKey] : incomingValue[entryKey]]));
  } else if (sensitiveKeys.has(key)) {
    return !(key in incoming) || maskedSensitiveValue(incomingValue) ? existing : incomingValue;
  } else if (isObject(existing) && key in incoming && !isNull(incomingValue)) {
    return restoreValue(existing, incomingValue);
  } else {
    return incomingValue;
  }
}

function isPlainMap(value: any): boolean {
  return isObject(value) && !isArray(value);
}
