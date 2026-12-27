import {DocumentAppearance} from "./document-appearance.model";
import { InboxCatchAllPolicy, InboxPrivacyMode, InboxReaderProvider } from "./inbox.model";
import { AccessLevel } from "./member-resource.model";
import { Link } from "./page.model";
import { HasClass, HasColour } from "./banner-configuration.model";
import { GoogleMapsConfig, WalkListView } from "./walk.model";
import { EmojiSettings } from "./emoji.model";
import { HasStyles } from "./content-text.model";
import { FocalPoint, ImageCropperPosition } from "./image-cropper.model";
import { Tag } from "./tag.model";
import { SocialFeedStyle } from "./social-feed.model";
import { FacebookPostStyle } from "./social-publish.model";
import { VideoMeetingsConfig } from "./video-meeting.model";
import { SectionToggleTab } from "./section-toggle.model";

export { GoogleMapsConfig };

export enum SystemSettingsTab {
  AREA_AND_GROUP = "Area & Group",
  MAPS = "Maps",
  MEDIA = "Media",
  BACKGROUNDS = "Backgrounds",
  ICONS = "Icons",
  LOGOS = "Logos",
  IMAGES = "Images",
  STYLES = "Styles",
  WEBSITE_HEADER = "Header",
  WEBSITE_FOOTER = "Footer",
  EXTERNAL_SYSTEMS = "External Systems",
  VOLUNTEERS = "Volunteers",
  SCHEDULED_TASKS = "Scheduled Tasks",
  VIDEO_MEETINGS = "Video Meetings",
  PHOTO_DROP_BOX = "Photo drop box",
  RELEASE_NOTE_UPDATES = "Release Note Updates",
  DIAGNOSTICS = "Diagnostics",
}

export enum MediaSubTab {
  BACKGROUNDS = "backgrounds",
  ICONS = "icons",
  LOGOS = "logos",
  IMAGES = "images"
}

export enum ExternalSystemsSubTab {
  ALL = "all",
  RAMBLERS = "ramblers",
  MAIL = "mail",
  SOCIAL = "social",
  MAPS = "maps",
  RAMBLERS_TEAM_EMAILS = "ramblers-team-emails",
  MEMBER_SYNC_POLICY = "member-sync-policy",
  CLOUDFLARE = "cloudflare",
  SECURITY = "security"
}

export enum LegacyExternalSystemsSubTab {
  SALESFORCE = "salesforce",
  HEAD_OFFICE_SUPPORTER_IMPORT = "head-office-supporter-import",
}

export const RAMBLERS_TEAM_EMAILS_SUB_TAB_ALIASES: string[] = [
  LegacyExternalSystemsSubTab.SALESFORCE,
  LegacyExternalSystemsSubTab.HEAD_OFFICE_SUPPORTER_IMPORT,
];

export const EXTERNAL_SYSTEMS_SUB_TABS: SectionToggleTab[] = [
  {value: ExternalSystemsSubTab.ALL, label: "All"},
  {value: ExternalSystemsSubTab.RAMBLERS, label: "Ramblers"},
  {value: ExternalSystemsSubTab.SOCIAL, label: "Social Media"},
  {value: ExternalSystemsSubTab.MAPS, label: "Maps"},
  {value: ExternalSystemsSubTab.RAMBLERS_TEAM_EMAILS, label: "Ramblers Team Emails", aliases: RAMBLERS_TEAM_EMAILS_SUB_TAB_ALIASES},
  {value: ExternalSystemsSubTab.MEMBER_SYNC_POLICY, label: "Member Sync Policy"},
  {value: ExternalSystemsSubTab.CLOUDFLARE, label: "Cloudflare"},
  {value: ExternalSystemsSubTab.SECURITY, label: "Security"}
];

export enum EnvironmentSettingsSubTab {
  ALL = "all",
  GLOBAL = "global",
  ENVIRONMENTS = "environments",
  TOOLS = "tools"
}

export enum MapsSubTab {
  ALL = "all",
  MAP_PREVIEW = "map-preview",
  GROUPS = "groups",
  NEIGHBOURING_AREAS = "neighbouring-areas",
  GEOGRAPHIC_DATA = "geographic-data",
  PARISH_ALLOCATIONS = "parish-allocations"
}

export enum ContentMigrationTab {
  SCAN = "Scan Configuration",
  RESULTS = "Scan Results",
  ACTIVITY = "Activity",
  EXTERNAL_IMPORT = "Import from External Sources"
}

export enum EventPopulation {
  LOCAL = "local",
  WALKS_MANAGER = "walks-manager",
}

export enum RamblersSyncMode {
  INCREMENTAL = "incremental",
  FULL = "full"
}

export interface WalksManagerSyncStats {
  added: number;
  updated: number;
  deleted: number;
  errors: string[];
  lastSyncedAt: number;
  totalProcessed: number;
}

export interface WalksManagerSyncStatusResponse {
  lastSyncedAt: number;
}

export enum MailProvider {
  BREVO = "brevo",
  MAILCHIMP = "mailchimp",
  NONE = "none",
}

export interface Group {
  longName?: string;
  groupCode?: string;
}

export enum AreaGroupGeometrySource {
  ONS_DISTRICTS = "ons-districts",
  MEMBER_GROUPS = "member-groups",
  CUSTOM_SHAPEFILE = "custom-shapefile"
}

export interface AreaGroup {
  groupCode: string;
  name: string;
  url?: string;
  externalUrl?: string;
  onsDistricts: string | string[];
  color?: string;
  nonGeographic?: boolean;
  customGeometry?: GeoJSON.Polygon | GeoJSON.MultiPolygon;
  geometrySource?: AreaGroupGeometrySource;
  memberGroupCodes?: string[];
}

export interface AvailableArea {
  areaCode: string;
  areaName: string;
}

export interface AvailableAreaWithLabel extends AvailableArea {
  ngSelectLabel: string;
}

export enum ColourPalette {
  RAMBLERS = "ramblers",
  RANDOM = "random",
  EARTH_TONES = "earth-tones",
  OCEAN = "ocean",
  SUNSET = "sunset",
  FOREST = "forest",
  PASTEL = "pastel",
  VIVID = "vivid",
  AUTUMN = "autumn",
  BERRY = "berry",
  SLATE = "slate",
  TROPICAL = "tropical",
  LAVENDER = "lavender",
  TERRACOTTA = "terracotta",
  NORDIC = "nordic",
  JEWEL = "jewel",
  CITRUS = "citrus",
  DUSTY_ROSE = "dusty-rose",
  APPEALING = "appealing"
}

export interface GroupPreset {
  name: string;
  groupNames: string[];
  colourPalette?: ColourPalette;
}

export enum SharedDistrictStyle {
  STRIPES = "stripes",
  FIRST_GROUP = "first-group",
  DASHED_BORDER = "dashed-border",
  GRADIENT = "gradient"
}

export enum EventLeaderContactMethod {
  CONTACT_US = "contact-us",
  RAMBLERS_WEBSITE = "ramblers-website",
  MAILTO = "mailto"
}

export enum WalkLeaderPhoneAction {
  TEL = "tel",
  SMS = "sms",
  WHATSAPP = "whatsapp",
  COPY = "copy"
}

export interface EventArea {
  area: string;
  programmePath: string;
  programmePaths: string[];
}

export interface EventAreas {
  walks: EventArea | null;
  socialEvents: EventArea | null;
}

export interface Organisation extends Group {
  defaultWalkListView: WalkListView;
  walkPopulation: EventPopulation;
  socialEventPopulation: EventPopulation;
  walkContactNameAccessLevel?: AccessLevel;
  walkContactPhoneAccessLevel?: AccessLevel;
  walkContactEmailAccessLevel?: AccessLevel;
  walkContactDetailsAccessLevel?: AccessLevel;
  walkPromotionAccessLevel?: AccessLevel;
  walkContactDetailsPublic?: boolean;
  showWalkOnRamblersLink: boolean;
  showWalkRelatedLinks?: boolean;
  walkPhotoAlbumBasePath?: string;
  walkPhotoAlbumExtraBasePaths?: string[];
  allowSwitchWalkView: boolean;
  socialContactNameAccessLevel?: AccessLevel;
  socialContactPhoneAccessLevel?: AccessLevel;
  socialContactEmailAccessLevel?: AccessLevel;
  socialDetailsAccessLevel?: AccessLevel;
  socialPromotionAccessLevel?: AccessLevel;
  socialDetailsPublic?: boolean;
  showSocialOnRamblersLink: boolean;
  showSocialRelatedLinks?: boolean;
  socialPhotoAlbumBasePath?: string;
  socialPhotoAlbumExtraBasePaths?: string[];
  walkLeaderContactMethod?: EventLeaderContactMethod;
  walkLeaderContactDirect?: boolean;
  walkLeaderContactRole?: string;
  groupWalkContactMethod?: EventLeaderContactMethod;
  groupWalkContactDirect?: boolean;
  groupWalkContactRole?: string;
  groupEventContactMethod?: EventLeaderContactMethod;
  groupEventContactDirect?: boolean;
  groupEventContactRole?: string;
  groupWalkNotificationConfigId?: string | null;
  groupEventNotificationConfigId?: string | null;
  walkLeaderPhoneAction?: WalkLeaderPhoneAction;
  shortName?: string;
  href?: string;
  walksBasePath?: string;
  socialEventsBasePath?: string;
  eventAreas?: EventAreas;
  eventTags?: Tag[];
  pages: Link[];
  groups?: AreaGroup[];
  center?: [number, number];
  zoom?: number;
  mapOutlierMaxDistanceMiles?: number;
  neighboringAreaCodes?: string[];
  exclusiveDistricts?: boolean;
  sharedDistrictStyle?: SharedDistrictStyle;
  groupPresets?: GroupPreset[];
}

export interface Ramblers {
  mainSite: Link;
  walksManager: AuthenticationDetailsWithLink;
}

export interface AuthenticationDetailsWithLink extends Link, AuthenticationDetails {
}

export interface AuthenticationDetails {
  userName: string;
  password: string;
  apiKey: string;
}

export interface Footer {
  quickLinks: Link[];
  legals: Link[];
  pages: Link[];
  appDownloads: {
    google: string | Link;
    apple: string | Link;
    googleShowInFooter?: boolean;
    appleShowInFooter?: boolean;
  };
}

export const defaultAppDownloads: Footer["appDownloads"] = {
  apple: "https://apps.apple.com/gb/app/ngx-ramblers/id6821450594",
  google: "https://play.google.com/store/apps/details?id=org.ngxramblers.walking",
  appleShowInFooter: true,
  googleShowInFooter: true
};

export interface ExternalSystem {
  groupUrl?: string;
  showFooterLink?: boolean;
  showFeed?: boolean;
  feedStyle?: SocialFeedStyle;
}

export interface Instagram extends ExternalSystem {
  groupName?: string;
  igUserId?: string;
  publishingEnabled?: boolean;
  eventPublishingEnabled?: boolean;
}

export interface Meetup extends ExternalSystem {
  apiUrl?: string;
  groupName?: string;
  clientId?: string;
  clientSecret?: string;
  clientRedirectUrl?: string;
  accessToken?: string;
  refreshToken?: string;
  apiKey?: string;
}

export interface Facebook extends ExternalSystem {
  pagesUrl?: string;
  appId?: string;
  appSecret?: string;
  pageId?: string;
  pageAccessToken?: string;
  publishingEnabled?: boolean;
  eventPublishingEnabled?: boolean;
  eventPostStyle?: FacebookPostStyle;
  eventCaptionTemplate?: string;
  eventRepublishOnChange?: boolean;
}

export interface Flickr extends ExternalSystem {
  apiKey: string;
  userId?: string;
}

export enum AiProviderType {
  OPENAI_COMPATIBLE = "openai-compatible"
}

export interface Ai {
  enabled?: boolean;
  provider?: AiProviderType;
  baseUrl?: string;
  model?: string;
  apiKey?: string;
}

export interface OsMapsSystemConfig {
  apiKey?: string;
  email?: string;
  password?: string;
}

export interface ExternalSystems {
  facebook?: Facebook;
  flickr?: Flickr;
  instagram?: Instagram;
  meetup?: Meetup;
  linkedIn?: ExternalSystem;
  osMaps?: OsMapsSystemConfig;
  twitter?: ExternalSystem;
  youtube?: ExternalSystem;
}

export interface SocialMediaLinks extends HasColour {
  show: boolean;
  width: number;
}

export interface RightPanel {
  show: boolean;
  showNavigationButtons: boolean;
  showLoginLinksAndSiteEdit: boolean;
  socialMediaLinks: SocialMediaLinks;
}

export interface HeaderBar {
  show: boolean;
  showNavigationButtons: boolean;
  showLoginLinksAndSiteEdit: boolean;
}

export interface Header {
  navigationButtons: Link[];
  selectedLogo: string;
  navBar?: NavBar;
  headerBar?: HeaderBar;
  rightPanel?: RightPanel;
}

export interface NavBar extends HasClass {
  location: string;
  justification?: NavBarJustification;
}


export interface Image {
  awsFileName?: string;
  originalFileName?: string;
  width: number;
  padding: number;
  cropperPosition?: ImageCropperPosition | null;
  focalPoint?: FocalPoint | null;
}

export enum RootFolder {
  backgrounds = "backgrounds",
  bannerPhotos = "banner-photos",
  carousels = "carousels",
  committeeFiles = "committeeFiles",
  icons = "icons",
  logos = "logos",
  siteContent = "site-content",
  walkImages = "walk-images",
  walkImports = "walk-imports",
  gpxRoutes = "gpx-routes",
  socialEventsImages = "images-social-events",
  esriRoutes = "esri-routes",
  inboxAttachments = "inbox-attachments",
  emailAttachments = "email-attachments",
  socialPublishing = "social-publishing"
}

export enum NavBarLocation {
  LOGO_RIGHT = "logo-right",
  BELOW_LOGO = "below-logo",
}

export enum NavBarJustification {
  LEFT = "left",
  CENTER = "center",
  RIGHT = "right",
}

export interface Images {
  rootFolder: RootFolder;
  images: Image[];
}

export const defaultImage: Image = {padding: 0, width: 150, originalFileName: null, awsFileName: null};

export interface SystemConfig {
  documentAppearance?: Partial<DocumentAppearance>;
  globalStyles: HasStyles;
  icons: Images;
  backgrounds: Images
  logos: Images
  header: Header,
  footer: Footer
  group: Organisation;
  area: Organisation;
  national: Ramblers;
  externalSystems: ExternalSystems
  recaptcha: ReCaptchaConfig
  googleMaps: GoogleMapsConfig
  images: ImageConfig
  googleAnalytics: GoogleAnalyticsConfig
  cloudflareWebAnalytics: CloudflareWebAnalyticsConfig
  googleSearchConsole: GoogleSearchConsoleConfig
  searchEngines?: SearchEnginesConfig
  googleInbox?: GoogleInboxConfig
  inbox?: InboxSettingsConfig
  inboxPush?: InboxPushConfig
  mailDefaults: {
    mailProvider: MailProvider;
    autoSubscribeNewMembers: boolean;
  }
  volunteers?: VolunteerSettingsConfig;
  videoMeetings?: VideoMeetingsConfig;
  photoDropBox?: PhotoDropBoxConfig;
  emoji?: EmojiSettings;
  activeChangelogCollection?: string;
}

export const DEFAULT_PHOTO_DROP_BOX_ALBUM_NAME = "photo-drop-box";

export interface PhotoDropBoxConfig {
  albumName?: string;
  notifyRoleType?: string;
  accessLevel?: AccessLevel;
}

export interface VolunteerSettingsConfig {
  enabled?: boolean;
  supporterEmailDomain?: string;
  supporterReferencePrefix?: string;
  contactRetentionDays?: number;
  roleCategories?: VolunteerRoleCategory[];
  committeeRoles?: string[];
  applyCommitteeRolesAfterLoad?: boolean;
}

export interface VolunteerRoleCategory {
  name: string;
  roles: string[];
}

export interface VolunteerRoleCount {
  role: string;
  memberCount: number;
}

export interface VolunteerRoleRow extends VolunteerRoleCount {
  category: string;
  committee: boolean;
}

export enum VolunteerRoleField {
  ROLE = "role",
  MEMBER_COUNT = "memberCount",
  CATEGORY = "category",
  COMMITTEE = "committee"
}

export enum VolunteerRoleCategoriesSubTab {
  CATEGORIES = "categories",
  ROLES = "roles"
}

export enum VolunteerRoleCategoryField {
  NAME = "name",
  ROLES = "roles",
  ACTIONS = "actions"
}

export interface VolunteerRoleGroup {
  heading: string;
  roles: string[];
  categorised: boolean;
}

export const UNCATEGORISED_VOLUNTEER_ROLES_HEADING = "Volunteer Roles";

export interface VolunteerRoleCategoryRule {
  name: string;
  roles?: string[];
  keywords: string[];
}

export const KNOWN_RAMBLERS_VOLUNTEER_ROLES: string[] = [
  "Acting Public Rights of Way Manager",
  "Area Chair",
  "Area Committee Member",
  "Area Environmental Protection Volunteer",
  "Area Membership Recruitment Coordinator",
  "Area Membership Secretary",
  "Area Newsletter Editor",
  "Area Publicity Officer",
  "Area Secretary",
  "Area Solar Arrays Coordinator",
  "Area Treasurer",
  "Area Vice Chairman",
  "Area Webpage Editor",
  "Footpath Officer",
  "Footpath Warden",
  "Membership Secretary Support",
  "Public Rights of Way Manager",
  "Web Editor"
];

export const DEFAULT_COMMITTEE_VOLUNTEER_ROLE_NAMES: string[] = ["chair", "secretary", "treasurer", "walks coordinator", "membership secretary", "membership secretary support", "social secretary", "technical support", "webpage editor"];

export const DEFAULT_VOLUNTEER_ROLE_CATEGORY_RULES: VolunteerRoleCategoryRule[] = [
  {name: "Footpaths and rights of way", keywords: ["footpath", "rights of way", "path"]},
  {name: "Walks", keywords: ["walk"]},
  {name: "Membership", keywords: ["membership", "welcome"]},
  {name: "Communications", keywords: ["newsletter", "publicity", "web", "social media", "press", "communication", "editor"]},
  {name: "Environment", keywords: ["environment", "conservation", "solar", "climate"]},
  {name: "Committee", keywords: ["chair", "secretary", "treasurer", "committee", "president", "vice"]}
];

export interface GoogleAnalyticsConfig {
  trackingId: string;
}

export interface CloudflareWebAnalyticsConfig {
  enabled: boolean;
  siteToken: string;
  siteTag: string;
}

export interface SearchEnginesConfig {
  hidden?: boolean;
}

export interface GoogleSearchConsoleConfig {
  verificationId: string;
}

export interface GoogleInboxConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  pushVerificationToken?: string;
  pubsubProjectId?: string;
  pubsubTopicName?: string;
  pubsubSubscriptionName?: string;
}

export interface InboxRoleVisibility {
  inboxVisibleToAllRoles?: boolean;
  inboxVisibleToRoleTypes?: string[];
}

export enum InboxRouterCallResult {
  STORED = "stored",
  REJECTED = "rejected",
  ERROR = "error"
}

export interface InboxRouterLastCall {
  at: number;
  result: InboxRouterCallResult;
  httpStatus: number;
}

export interface InboxSettingsConfig {
  provider: InboxReaderProvider;
  catchAll?: InboxCatchAllPolicy;
  privacyMode?: InboxPrivacyMode;
  specialVisibility?: {
    junk?: InboxRoleVisibility;
    other?: InboxRoleVisibility;
  };
  routerLastCall?: InboxRouterLastCall;
}

export interface InboxPushConfig {
  vapidPublicKey: string;
  vapidPrivateKey: string;
  vapidSubject: string;
}


export interface ColourSelector {
  class: string;
  badgeClass?: string;
  name: string;
  colour?: string;
}


export const ADMIN_SET_PASSWORD_PATH = "admin/set-password";
export const ADMIN_MAINTENANCE_PATH = "admin/maintenance";

export const rgbColourCloudy = "rgb(255, 255, 255)";
export const rgbColourGranite = "rgb(64, 65, 65)";
export const rgbColourMintcake = "rgb(155, 200, 171)";
export const rgbColourRosyCheeks = "rgb(246, 176, 157)";
export const rgbColourSunrise = "rgb(249, 177, 4)";
export const rgbColourSunset = "rgb(240, 128, 80)";
export const rgbColourGrey = "rgb(222, 226, 230)";
export const classBackgroundLight = "bg-light";
export const classBackgroundDark = "bg-dark";
export const classColourCloudy = "colour-cloudy";
export const classColourGranite = "colour-granite";
export const colourSelectors: ColourSelector[] = [
  {class: "d-none", name: "Hide"},
  {class: classColourCloudy, badgeClass: "badge badge-cloudy", name: "Cloudy", colour: rgbColourCloudy},
  {class: classColourGranite, badgeClass: "badge badge-granite", name: "Granite", colour: rgbColourGranite},
  {class: "colour-mintcake", badgeClass: "badge badge-mintcake", name: "Mintcake", colour: rgbColourMintcake},
  {class: "colour-rosycheeks", badgeClass: "badge badge-rosycheeks", name: "Rosy Cheeks", colour: rgbColourRosyCheeks},
  {class: "colour-sunrise", badgeClass: "badge badge-sunrise", name: "Sunrise", colour: rgbColourSunrise},
  {class: "colour-sunset", badgeClass: "badge badge-sunset", name: "Sunset", colour: rgbColourSunset},
  {class: "colour-grey", badgeClass: "badge badge-grey", name: "Grey", colour: rgbColourGrey},
];

export const colourSelectorsDarkLight: ColourSelector[] = [
  {class: classBackgroundLight, badgeClass: "badge badge-cloudy", name: "Light", colour: rgbColourCloudy},
  {class: classBackgroundDark, badgeClass: "badge badge-granite", name: "Dark", colour: rgbColourGranite}
];

export enum TextStyle {
  AS_BUTTON = "as-button",
  AS_BUTTON_WARNING = "as-button-warning",
}

export const textStyleSelectors: ColourSelector[] = [
  {class: TextStyle.AS_BUTTON, badgeClass: "badge badge-as-button", name: "Make Links Buttons"},
  {class: TextStyle.AS_BUTTON_WARNING, badgeClass: "badge bg-warning text-dark", name: "Make Links Yellow Buttons"},
  {class: "", name: "Clear"},
  {class: "d-none", name: "Hide"},
  {class: "text-style-cloudy", badgeClass: "badge badge-cloudy", name: "Cloudy", colour: rgbColourCloudy},
  {class: "text-style-granite", badgeClass: "badge badge-granite", name: "Granite", colour: rgbColourGranite},
  {class: "text-style-mintcake", badgeClass: "badge badge-mintcake", name: "Mintcake", colour: rgbColourMintcake},
  {
    class: "text-style-rosycheeks",
    badgeClass: "badge badge-rosycheeks",
    name: "Rosy Cheeks",
    colour: rgbColourRosyCheeks
  },
  {class: "text-style-sunrise", badgeClass: "badge badge-sunrise", name: "Sunrise", colour: rgbColourSunrise},
  {class: "text-style-sunset", badgeClass: "badge badge-sunset", name: "Sunset", colour: rgbColourSunset},
  {class: "text-style-grey", badgeClass: "badge badge-grey", name: "Grey", colour: rgbColourGrey},
];


export interface MailProviderStats {
  hasNoMailSubscription: number;
  validIds: number;
  pendingIds: number;
  hasMailSubscription: number;
  invalidIds: number;
}

export const defaultRamblersConfig: Ramblers = {
  mainSite: {
    href: "https://ramblers.org.uk",
    title: "Ramblers"
  },
  walksManager: {
    href: "https://walks-manager.ramblers.org.uk/walks-manager",
    title: "Walks Manager",
    apiKey: null,
    password: null,
    userName: null
  }
};

export const defaultNavbar: NavBar = {
  class: classBackgroundLight,
  location: NavBarLocation.LOGO_RIGHT,
  justification: NavBarJustification.RIGHT
};

export const defaultHeaderBar: HeaderBar = {
  show: true,
  showLoginLinksAndSiteEdit: true,
  showNavigationButtons: true
};

export const defaultRightPanel: RightPanel = {
  show: false,
  socialMediaLinks: {
    show: false,
    colour: rgbColourSunset,
    width: 100
  },
  showLoginLinksAndSiteEdit: true,
  showNavigationButtons: false
};


export interface ReCaptchaConfig {
  siteKey: string;
  secretKey: string;
}

export interface AlbumGridDefaults {
  columns: number;
  gap: number;
  layoutMode: string;
  showTitles: boolean;
}

export interface ImageConfig {
  imageLists: {
    defaultMaxImageSize: number;
    defaultAspectRatio: string;
  };
  albumGrid?: AlbumGridDefaults;
}

export interface CaptchaVerificationResponse {
  success: boolean;
  challenge_ts: string;
  hostname: string;
  score?: number;
  action?: string;
  "error-codes"?: string[];
}

export enum ContentMigrationStatus {
  PENDING = "pending",
  IN_PROGRESS = "in-progress",
  MIGRATED = "migrated",
  FAILED = "failed",
  SKIPPED = "skipped"
}

export enum ContentMigrationSourceType {
  CONTENT_METADATA = "content-metadata",
  PAGE_CONTENT = "page-content",
  GROUP_EVENT = "group-event",
  SOCIAL_EVENT = "social-event",
  COMMITTEE_FILE = "committee-file",
  CONTENT_TEXT = "content-text",
  LEGACY_PAGE = "legacy-page"
}

export enum ContentMigrationDocumentType {
  IMAGE = "image",
  PDF = "pdf",
  SPREADSHEET = "spreadsheet",
  DOCUMENT = "document",
  PAGE = "page",
  OTHER = "other"
}

export enum MigrationPhase {
  Upload = "upload",
  Update = "update",
}

export interface ExternalContentReference {
  id: string;
  sourceType: ContentMigrationSourceType;
  sourceId: string;
  sourcePath: string;
  sourceTitle: string;
  currentUrl: string;
  thumbnailUrl: string;
  documentType: ContentMigrationDocumentType;
  fileSize: number | null;
  status: ContentMigrationStatus;
  selected: boolean;
  newS3Url: string | null;
  errorMessage: string | null;
  newSitePath?: string | null;
}

export enum ContentMigrationVisibility {
  ON_PAGE = "on-page",
  SHARED_SECTION = "shared-section",
  HELP_PAGE = "help-page",
  NOT_ON_NGX_YET = "not-on-ngx-yet",
  NOT_SHOWN = "not-shown"
}

export interface ContentMigrationGroup {
  sourcePath: string;
  sourceType: ContentMigrationSourceType;
  sourceTitle: string;
  expanded: boolean;
  selectAll: boolean;
  items: ExternalContentReference[];
  visibility?: ContentMigrationVisibility;
  visibilityNote?: string;
}

export interface ContentMigrationScanRequest {
  hostPattern: string;
  scanAlbums: boolean;
  scanPageContent: boolean;
  scanGroupEvents: boolean;
  scanSocialEvents: boolean;
  scanCommitteeFiles?: boolean;
  scanContentText?: boolean;
  followLinkedPages?: boolean;
}

export interface ContentMigrationScanResult {
  hostPattern: string;
  groups: ContentMigrationGroup[];
  totalItems: number;
  totalPages: number;
  scanDurationMs: number;
}

export const DEFAULT_OLD_SITE_REVIEW_PATH = "migration/old-site";

export interface ContentMigrationRequest {
  items: ExternalContentReference[];
  targetRootFolder: RootFolder;
  maxImageSize?: number;
  oldSiteReviewPath?: string;
}

export interface ContentMigrationProgress {
  totalItems: number;
  processedItems: number;
  successCount: number;
  failureCount: number;
  currentItem: string;
  percent: number;
  errorMessage?: string;
}

export interface ContentMigrationResult {
  totalProcessed: number;
  successCount: number;
  failureCount: number;
  missingCount?: number;
  migratedItems: ExternalContentReference[];
  failedItems: ExternalContentReference[];
  missingItems?: ExternalContentReference[];
  cancelled?: boolean;
}

export interface ContentMigrationActivityLog {
  id: string;
  status: string;
  time: number;
  message: string;
}

export enum ExternalAlbumSource {
  FLICKR = "flickr",
  GOOGLE_PHOTOS = "google-photos",
  INSTAGRAM = "instagram"
}

export interface ExternalAlbumImportRequest {
  source: ExternalAlbumSource;
  albumUrl: string;
  targetPath: string;
  albumTitle?: string;
  albumSubtitle?: string;
  splitByPhotoTitle?: boolean;
  splitAlbumPaths?: string[];
  useTemplate?: boolean;
  templatePath?: string;
}

export interface ExternalPhoto {
  id: string;
  title: string;
  url: string;
  thumbnailUrl: string;
  dateTaken?: number;
  description?: string;
}

export interface ExternalAlbumMetadata {
  source: ExternalAlbumSource;
  id: string;
  title: string;
  description: string;
  photoCount: number;
  photos: ExternalPhoto[];
  coverPhotoUrl?: string;
}

export interface ExternalAlbumImportProgress {
  stage: string;
  percent: number;
  message: string;
}

export interface ExternalAlbumImportResult {
  success: boolean;
  source: ExternalAlbumSource;
  albumName: string;
  pageContentPath: string;
  contentMetadataId: string;
  pageContentId: string;
  photoCount: number;
  errorMessage?: string;
}

export interface SplitAlbumPreviewEntry {
  title: string;
  path: string;
  count: number;
  included: boolean;
  previewPhotos?: ExternalPhoto[];
}

export interface ExternalAlbumSummary {
  id: string;
  title: string;
  description: string;
  photoCount: number;
  coverPhotoUrl?: string;
  selected?: boolean;
  expanded?: boolean;
  targetPath?: string;
  splitPreview?: SplitAlbumPreviewEntry[];
  splitPreviewLoading?: boolean;
  splitPreviewError?: string;
  splitAlbumPaths?: string[];
}

export interface ExternalUserAlbumsMetadata {
  source: ExternalAlbumSource;
  userId: string;
  username: string;
  albums: ExternalAlbumSummary[];
  totalAlbums: number;
}

export interface FlickrScrapedPhotoData {
  id: string;
  title: string;
  sizes?: {
    o?: { url: string };
    l?: { url: string };
    c?: { url: string };
    z?: { url: string };
    m?: { url: string };
    s?: { url: string };
    sq?: { url: string };
  };
  server?: string;
  secret?: string;
  dateTaken?: string;
  description?: string;
}

export const FLICKR_ORIGINAL_SIZE = "o";
export const FLICKR_SERVED_SIZE = "b";
export const FLICKR_ORIGINAL_SIZE_PATTERN = new RegExp(`(//live\\.staticflickr\\.com/\\S+_)${FLICKR_ORIGINAL_SIZE}(\\.\\w+)(\\?\\S*)?$`, "i");

export interface FlickrScrapedAlbumData {
  title: string;
  description?: string;
  owner?: {
    username?: string;
    id?: string;
  };
  photos: FlickrScrapedPhotoData[];
  totalPhotos: number;
}

export interface FlickrScrapedAlbumSummary {
  id: string;
  title: string;
  description?: string;
  photoCount: number;
  primaryPhotoServer?: string;
  primaryPhotoId?: string;
  primaryPhotoSecret?: string;
  coverPhotoUrl?: string;
}

export interface FlickrScrapedUserAlbumsData {
  username: string;
  userId: string;
  albums: FlickrScrapedAlbumSummary[];
}

export interface ExternalBulkImportRequest {
  source: ExternalAlbumSource;
  userId: string;
  basePath: string;
  albums: ExternalAlbumSummary[];
  useTemplate?: boolean;
  templatePath?: string;
  splitByPhotoTitle?: boolean;
}

export interface ExternalSourceOption {
  value: ExternalAlbumSource;
  label: string;
  singleAlbumPlaceholder: string;
  bulkAlbumsPlaceholder: string;
}

export enum ExternalAlbumImportMode {
  SINGLE = "single",
  BULK = "bulk"
}

export enum ExternalAlbumCreationMode {
  DEFAULT = "default",
  TEMPLATE = "template"
}
