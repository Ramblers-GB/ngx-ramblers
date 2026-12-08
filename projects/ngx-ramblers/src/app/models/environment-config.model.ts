import { Ai, AiProviderType } from "./system.model";

export interface AwsConfig {
  bucket?: string;
  region?: string;
  accessKeyId?: string;
  secretAccessKey?: string;
  previous?: AwsConfig;
}

export interface MongoConfig {
  cluster?: string;
  db?: string;
  username?: string;
  password?: string;
}

export interface FlyioPreviousCredentials {
  apiKey?: string;
  appName?: string;
  organisation?: string;
  capturedAt?: number;
}

export interface FlyioConfig {
  apiKey?: string;
  appName?: string;
  memory?: string;
  scaleCount?: number;
  organisation?: string;
  previous?: FlyioPreviousCredentials;
}

export interface AtlasManagedProject {
  projectId: string;
  name: string;
}

export interface AtlasConfig {
  managedProjects?: AtlasManagedProject[];
  publicKey?: string;
  privateKey?: string;
  projectId?: string;
  defaultCluster?: string;
}

export function createEmptyAtlasConfig(): AtlasConfig {
  return {
    publicKey: "",
    privateKey: "",
    projectId: "",
    defaultCluster: ""
  };
}

export interface CloudflareConfig {
  accountId?: string;
  apiToken?: string;
  zoneId?: string;
  baseDomain?: string;
}

export interface PerEnvironmentCloudflareConfig {
  accountId?: string;
  apiToken?: string;
  zoneId?: string;
}

export enum CustomDomainStatus {
  PENDING = "pending",
  ATTACHED = "attached",
  FAILED = "failed"
}

export interface CustomDomainEntry {
  hostname: string;
  addedAt: number;
  status: CustomDomainStatus;
  zoneId?: string;
  message?: string;
}

export enum ConsoleAccessService {
  MONGODB_ATLAS = "mongodbAtlas",
  FLY_IO = "flyIo",
  AWS = "aws",
  CLOUDFLARE = "cloudflare",
  BREVO = "brevo",
  GOOGLE_CLOUD = "googleCloud",
  OS_DATA_HUB = "osDataHub",
  META = "meta",
  MEETUP = "meetup",
  DOCKER_HUB = "dockerHub",
  GITHUB = "github",
  GEMINI_AI_STUDIO = "geminiAiStudio"
}

export enum EnvironmentsSecretFieldName {
  PASSWORD = "password",
  SECRET_ACCESS_KEY = "secretAccessKey",
  API_KEY = "apiKey",
  API_TOKEN = "apiToken",
  PRIVATE_KEY = "privateKey",
  SHARED_SECRET = "sharedSecret",
  ENCRYPTION_KEY = "encryptionKey",
  JWT_APP_SECRET = "jwtAppSecret",
  NOTES = "notes"
}

export interface ConsoleAccessLogin {
  login?: string;
  password?: string;
  notes?: string;
  identifiers?: Record<string, string>;
}

export type EnvironmentConsoleAccess = {
  [K in ConsoleAccessService]?: ConsoleAccessLogin;
};

export enum FlyMachineMode {
  ALWAYS_ON = "always-on",
  SLEEP_WHEN_IDLE = "sleep-when-idle"
}

export const FLY_MACHINE_MODES: FlyMachineMode[] = [FlyMachineMode.ALWAYS_ON, FlyMachineMode.SLEEP_WHEN_IDLE];

export const FLY_MACHINE_MODE_LABELS: Record<FlyMachineMode, string> = {
  [FlyMachineMode.ALWAYS_ON]: "Always on",
  [FlyMachineMode.SLEEP_WHEN_IDLE]: "Sleep when idle"
};

export enum EnvironmentSiteStatus {
  LIVE = "live",
  ONBOARDING = "onboarding",
  PROSPECT = "prospect",
  DEMO = "demo",
  UNCLAIMED = "unclaimed",
  DORMANT = "dormant",
  STAGING = "staging"
}

export const ENVIRONMENT_SITE_STATUS_LABELS: Record<EnvironmentSiteStatus, string> = {
  [EnvironmentSiteStatus.LIVE]: "Live",
  [EnvironmentSiteStatus.ONBOARDING]: "Onboarding",
  [EnvironmentSiteStatus.PROSPECT]: "Prospect",
  [EnvironmentSiteStatus.DEMO]: "Demo",
  [EnvironmentSiteStatus.UNCLAIMED]: "Not contacted",
  [EnvironmentSiteStatus.DORMANT]: "Dormant",
  [EnvironmentSiteStatus.STAGING]: "Staging"
};

export const ENVIRONMENT_SITE_STATUSES: EnvironmentSiteStatus[] = [
  EnvironmentSiteStatus.LIVE,
  EnvironmentSiteStatus.ONBOARDING,
  EnvironmentSiteStatus.PROSPECT,
  EnvironmentSiteStatus.DEMO,
  EnvironmentSiteStatus.UNCLAIMED,
  EnvironmentSiteStatus.DORMANT,
  EnvironmentSiteStatus.STAGING
];

export enum EnvironmentHostingSortField {
  ENVIRONMENT = "environment",
  SITE_STATUS = "siteStatus",
  FLY_MACHINES = "flyMachines",
  ESTATE_DEPLOY = "estateDeploy"
}

export enum SiteUrlPreference {
  APEX = "apex",
  WWW = "www"
}

export interface EnvironmentSiteLink {
  environment: string;
  url: string;
  warning?: string | null;
}

export function flyAppNameFor(environment: Pick<EnvironmentConfig, "environment" | "flyio">): string {
  return environment.flyio?.appName || `ngx-ramblers-${environment.environment}`;
}

export interface EnvironmentConfig {
  environment: string;
  aws?: AwsConfig;
  mongo?: MongoConfig;
  flyio?: FlyioConfig;
  cloudflare?: PerEnvironmentCloudflareConfig;
  customDomains?: CustomDomainEntry[];
  siteUrlPreference?: SiteUrlPreference;
  secrets?: Record<string, string>;
  ai?: Ai;
  ngxLite?: boolean;
  estateDeploy?: boolean;
  flyMachines?: FlyMachineMode;
  siteStatus?: EnvironmentSiteStatus;
  siteNotes?: string;
  consoleAccess?: EnvironmentConsoleAccess;
  cms?: CmsScriptAuth;
}

export interface UploadWorkerConfig {
  appName?: string;
  sharedSecret?: string;
  encryptionKey?: string;
  memory?: string;
  scaleCount?: number;
  apiKey?: string;
}

export interface JitsiConfig {
  enabled?: boolean;
  appName?: string;
  hostUrl?: string;
  jwtAppId?: string;
  jwtAppSecret?: string;
  memory?: string;
  apiKey?: string;
  roomPrefix?: string;
  startWithAudioMuted?: boolean;
  startWithVideoMuted?: boolean;
  enableNotes?: boolean;
  enableLobby?: boolean;
}

export interface CmsScriptAuth {
  username?: string;
  password?: string;
}

export interface EnvironmentsConfig {
  environments?: EnvironmentConfig[];
  aws?: AwsConfig;
  cloudflare?: CloudflareConfig;
  atlas?: AtlasConfig;
  ai?: Ai;
  secrets?: Record<string, string>;
  uploadWorker?: UploadWorkerConfig;
  jitsi?: JitsiConfig;
  autoDeployTarget?: string;
  dockerImage?: string;
  region?: string;
  consoleAccess?: EnvironmentConsoleAccess;
  cms?: CmsScriptAuth;
}

export enum FlyioMemory {
  MB_256 = "256mb",
  MB_512 = "512mb",
  MB_1024 = "1024mb",
  MB_2048 = "2048mb",
  MB_4096 = "4096mb",
  MB_8192 = "8192mb"
}

export enum EnvironmentConfigSection {
  ALL = "all",
  AI = "ai",
  AWS = "aws",
  DETAILS = "details",
  EMAIL_ROUTING = "email-routing",
  FLY_IO = "fly-io",
  MONGODB = "mongodb",
  SECRETS = "secrets",
  WEB_ANALYTICS = "web-analytics"
}

export const FLYIO_DEFAULTS = {
  MEMORY: FlyioMemory.MB_512,
  SCALE_COUNT: 1,
  ORGANISATION: "ramblers-association"
} as const;

export const DEPLOYMENT_DEFAULTS = {
  DOCKER_IMAGE: "nbarrett36/ngx-ramblers:latest",
  REGION: "lhr"
} as const;

export enum AwsRegion {
  EU_WEST_1 = "eu-west-1",
  EU_WEST_2 = "eu-west-2",
  US_EAST_1 = "us-east-1"
}

export const AWS_DEFAULTS = {
  REGION: AwsRegion.EU_WEST_2,
  OBJECT_ACL: "public-read"
} as const;

export function awsRegionFromAny(region: string | null | undefined): AwsRegion | null {
  if (!region) {
    return null;
  } else {
    const normalised = region.includes("_") ? region.toLowerCase().replace(/_/g, "-") : region;
    if (normalised === AwsRegion.EU_WEST_1) {
      return AwsRegion.EU_WEST_1;
    } else if (normalised === AwsRegion.EU_WEST_2) {
      return AwsRegion.EU_WEST_2;
    } else if (normalised === AwsRegion.US_EAST_1) {
      return AwsRegion.US_EAST_1;
    } else {
      return null;
    }
  }
}

export function awsRegionLabel(region: string | null | undefined): string {
  const value = awsRegionFromAny(region);
  if (value === AwsRegion.EU_WEST_1) {
    return "eu-west-1 (Ireland)";
  } else if (value === AwsRegion.EU_WEST_2) {
    return "eu-west-2 (London)";
  } else if (value === AwsRegion.US_EAST_1) {
    return "us-east-1 (N. Virginia)";
  } else if (region) {
    return region;
  } else {
    return "—";
  }
}

export function atlasApiRegionName(region: AwsRegion): string {
  return region.replace(/-/g, "_").toUpperCase();
}

export function createEmptyAwsConfig(): AwsConfig {
  return {
    bucket: "",
    region: AWS_DEFAULTS.REGION,
    accessKeyId: "",
    secretAccessKey: ""
  };
}

export function createEmptyMongoConfig(): MongoConfig {
  return {
    cluster: "",
    db: "",
    username: "",
    password: ""
  };
}

export function createEmptyCloudflareConfig(): CloudflareConfig {
  return {
    accountId: "",
    apiToken: "",
    zoneId: "",
    baseDomain: ""
  };
}

export function createDefaultFlyioConfig(): FlyioConfig {
  return {
    apiKey: "",
    appName: "",
    memory: FLYIO_DEFAULTS.MEMORY,
    scaleCount: FLYIO_DEFAULTS.SCALE_COUNT,
    organisation: ""
  };
}

export function createEmptyAiConfig(): Ai {
  return {
    enabled: false,
    provider: AiProviderType.OPENAI_COMPATIBLE,
    baseUrl: "",
    model: "",
    apiKey: ""
  };
}

export function createEmptyPerEnvironmentCloudflareConfig(): PerEnvironmentCloudflareConfig {
  return {
    accountId: "",
    apiToken: "",
    zoneId: ""
  };
}

export function createDefaultUploadWorkerConfig(): UploadWorkerConfig {
  return {
    appName: "",
    sharedSecret: "",
    encryptionKey: "",
    memory: FLYIO_DEFAULTS.MEMORY,
    scaleCount: FLYIO_DEFAULTS.SCALE_COUNT,
    apiKey: ""
  };
}

export function createDefaultJitsiConfig(): JitsiConfig {
  return {
    enabled: false,
    appName: "ngx-ramblers-jitsi",
    hostUrl: "",
    jwtAppId: "ngx-ramblers",
    jwtAppSecret: "",
    memory: FlyioMemory.MB_4096,
    apiKey: "",
    roomPrefix: "ngx",
    startWithAudioMuted: false,
    startWithVideoMuted: false,
    enableNotes: true,
    enableLobby: false
  };
}

export function createEmptyEnvironmentConfig(): EnvironmentConfig {
  return {
    environment: "",
    aws: createEmptyAwsConfig(),
    mongo: createEmptyMongoConfig(),
    flyio: createDefaultFlyioConfig(),
    cloudflare: createEmptyPerEnvironmentCloudflareConfig(),
    secrets: {}
  };
}
