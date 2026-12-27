import { isArray, isString, values } from "es-toolkit/compat";

export enum AdminCategory {
  PROFILE = "profile",
  MEMBERS = "members",
  CONTENT = "content",
  SETTINGS = "settings",
  PLATFORM = "platform",
}

export enum AdminPath {
  ADMIN = "admin",
  BANNERS = "admin/banners",
  MAIL_SETTINGS = "admin/mail-settings",
  MAIL_REPORTS = "admin/mail-reports",
  MAIL_REPORTS_CAMPAIGN = "admin/mail-reports/campaign",
  MAILCHIMP_SETTINGS = "admin/mailchimp-settings",
  INBOX = "admin/inbox",
  MAILBOX_IMPORT = "admin/mailbox-import",
  MAILING_PREFERENCES = "admin/mailing-preferences",
  EMAIL_COMPOSER = "admin/email-composer",
  SEND_NOTIFICATION = "admin/send-notification",
  MEETINGS = "admin/meetings",
  MEETING_ROOM = "admin/meetings/room",
  MEETING_MINUTES = "admin/meetings/minutes",
  MEETING_PLAN = "admin/meetings/plan",
  MAINTENANCE = "admin/maintenance",
  SET_PASSWORD = "admin/set-password",
  VERSION = "admin/version",
  CONTRIBUTOR_ENVIRONMENT = "admin/contributor-environment",
}

export enum LegacyAdminPath {
  FRAGMENT_INDEX = "admin/fragment-index",
  CONTRIBUTOR_ENVIRONMENT = "admin/platform/contributor-environment",
  ENVIRONMENT_MANAGEMENT = "admin/environment-management"
}

export function adminRelativePath(fullPath: string): string {
  return fullPath === AdminPath.ADMIN ? "" : fullPath.replace(/^admin\//, "");
}

export enum AdminProfilePath {
  ROOT = "admin/profile",
  CONTACT_DETAILS = "admin/profile/contact-details",
  CHANGE_PASSWORD = "admin/profile/change-password",
  EMAIL_SUBSCRIPTIONS = "admin/profile/email-subscriptions",
  EXPENSES = "admin/profile/expenses",
  EXTERNAL_EMAIL_SETUP = "admin/profile/external-email-setup",
  PHOTOS_AND_VIDEO = "admin/profile/photos-and-video",
}

export enum AdminMembersPath {
  ROOT = "admin/members",
  MEMBER_ADMIN = "admin/members/member-admin",
  MEMBER_BULK_LOAD = "admin/members/member-bulk-load",
  MEMBER_LOGIN_AUDIT = "admin/members/member-login-audit",
  AGM_STATS = "admin/members/agm-stats",
  MEMBER_SYNC_NOTIFICATIONS = "admin/members/member-sync-notifications",
  MEMBER_DELETIONS = "admin/members/member-deletions",
  VOLUNTEERS = "admin/members/volunteers",
  MY_VOLUNTEER_INFORMATION = "admin/members/my-volunteer-information",
}

export enum AdminContentPath {
  ROOT = "admin/content",
  CAROUSEL_EDITOR = "admin/content/carousel-editor",
  PAGE_CONTENT_NAVIGATOR = "admin/content/page-content-navigator",
  CONTENT_TEMPLATES = "admin/content/content-templates",
  CONTENT_MIGRATION = "admin/content/content-migration",
  ANNUAL_REVIEWS = "admin/content/annual-reviews",
  LEGACY_REDIRECTS = "admin/content/legacy-redirects",
}

export enum AdminSettingsPath {
  ROOT = "admin/settings",
  SYSTEM_SETTINGS = "admin/settings/system-settings",
  COMMITTEE_SETTINGS = "admin/settings/committee-settings",
  MIGRATION_SETTINGS = "admin/settings/migration-settings",
  VENUE_SETTINGS = "admin/settings/venue-settings",
  BOOKINGS = "admin/settings/bookings",
  MAINTENANCE = "admin/settings/maintenance",
}

export enum AdminPlatformPath {
  ROOT = "admin/platform-admin",
  CLOUDFLARE_WORKERS = "admin/platform-admin/cloudflare-workers",
  ENVIRONMENT_MANAGEMENT_REGISTRATIONS = "admin/platform-admin/registrations",
  ENVIRONMENT_MANAGEMENT_SETUP = "admin/platform-admin/setup",
  ENVIRONMENT_MANAGEMENT_BACKUP = "admin/platform-admin/backup",
  ENVIRONMENT_MANAGEMENT_MIGRATION = "admin/platform-admin/migration",
  ENVIRONMENT_MANAGEMENT_MOVE_BREVO = "admin/platform-admin/move-brevo",
  ENVIRONMENT_MANAGEMENT_HEALTH = "admin/platform-admin/health",
  ENVIRONMENT_MANAGEMENT_MAINTENANCE = "admin/platform-admin/maintenance",
  ENVIRONMENT_MANAGEMENT_ATLAS = "admin/platform-admin/atlas",
  ENVIRONMENT_MANAGEMENT_AWS = "admin/platform-admin/aws",
  ENVIRONMENT_MANAGEMENT_HOSTING = "admin/platform-admin/hosting",
  ENVIRONMENT_MANAGEMENT_COLLECTION_CLEANUP = "admin/platform-admin/collection-cleanup",
  ENVIRONMENT_MANAGEMENT_ESTATE_REBUILD = "admin/platform-admin/estate-rebuild-capture",
  LITE_TEMPLATES = "admin/platform-admin/lite-templates",
  SYSTEM_LOGS = "admin/platform-admin/system-logs",
}

export enum LegacyAdminPlatformPath {
  CLOUDFLARE_WORKERS = "admin/platform/cloudflare-workers",
  ROOT = "admin/platform",
  ENVIRONMENT_MANAGEMENT = "admin/platform/environment-management",
  ENVIRONMENT_MANAGEMENT_REGISTRATIONS = "admin/platform/environment-management/registrations",
  ENVIRONMENT_MANAGEMENT_SETUP = "admin/platform/environment-management/setup",
  ENVIRONMENT_MANAGEMENT_BACKUP = "admin/platform/environment-management/backup",
  ENVIRONMENT_MANAGEMENT_MIGRATION = "admin/platform/environment-management/migration",
  ENVIRONMENT_MANAGEMENT_MOVE_BREVO = "admin/platform/environment-management/move-brevo",
  ENVIRONMENT_MANAGEMENT_HEALTH = "admin/platform/environment-management/health",
  ENVIRONMENT_MANAGEMENT_MAINTENANCE = "admin/platform/environment-management/maintenance",
  ENVIRONMENT_MANAGEMENT_ATLAS = "admin/platform/environment-management/atlas",
  ENVIRONMENT_MANAGEMENT_AWS = "admin/platform/environment-management/aws",
  ENVIRONMENT_MANAGEMENT_HOSTING = "admin/platform/environment-management/hosting",
  ENVIRONMENT_MANAGEMENT_COLLECTION_CLEANUP = "admin/platform/environment-management/collection-cleanup",
  ENVIRONMENT_MANAGEMENT_ESTATE_REBUILD = "admin/platform/environment-management/estate-rebuild-capture",
  LITE_TEMPLATES = "admin/platform/lite-templates",
  SYSTEM_LOGS = "admin/platform/system-logs",
}

export const LEGACY_PLATFORM_PATH_REDIRECTS: Record<LegacyAdminPlatformPath, AdminPlatformPath> = {
  [LegacyAdminPlatformPath.CLOUDFLARE_WORKERS]: AdminPlatformPath.CLOUDFLARE_WORKERS,
  [LegacyAdminPlatformPath.ROOT]: AdminPlatformPath.ROOT,
  [LegacyAdminPlatformPath.ENVIRONMENT_MANAGEMENT]: AdminPlatformPath.ROOT,
  [LegacyAdminPlatformPath.ENVIRONMENT_MANAGEMENT_REGISTRATIONS]: AdminPlatformPath.ENVIRONMENT_MANAGEMENT_REGISTRATIONS,
  [LegacyAdminPlatformPath.ENVIRONMENT_MANAGEMENT_SETUP]: AdminPlatformPath.ENVIRONMENT_MANAGEMENT_SETUP,
  [LegacyAdminPlatformPath.ENVIRONMENT_MANAGEMENT_BACKUP]: AdminPlatformPath.ENVIRONMENT_MANAGEMENT_BACKUP,
  [LegacyAdminPlatformPath.ENVIRONMENT_MANAGEMENT_MIGRATION]: AdminPlatformPath.ENVIRONMENT_MANAGEMENT_MIGRATION,
  [LegacyAdminPlatformPath.ENVIRONMENT_MANAGEMENT_MOVE_BREVO]: AdminPlatformPath.ENVIRONMENT_MANAGEMENT_MOVE_BREVO,
  [LegacyAdminPlatformPath.ENVIRONMENT_MANAGEMENT_HEALTH]: AdminPlatformPath.ENVIRONMENT_MANAGEMENT_HEALTH,
  [LegacyAdminPlatformPath.ENVIRONMENT_MANAGEMENT_MAINTENANCE]: AdminPlatformPath.ENVIRONMENT_MANAGEMENT_MAINTENANCE,
  [LegacyAdminPlatformPath.ENVIRONMENT_MANAGEMENT_ATLAS]: AdminPlatformPath.ENVIRONMENT_MANAGEMENT_ATLAS,
  [LegacyAdminPlatformPath.ENVIRONMENT_MANAGEMENT_AWS]: AdminPlatformPath.ENVIRONMENT_MANAGEMENT_AWS,
  [LegacyAdminPlatformPath.ENVIRONMENT_MANAGEMENT_HOSTING]: AdminPlatformPath.ENVIRONMENT_MANAGEMENT_HOSTING,
  [LegacyAdminPlatformPath.ENVIRONMENT_MANAGEMENT_COLLECTION_CLEANUP]: AdminPlatformPath.ENVIRONMENT_MANAGEMENT_COLLECTION_CLEANUP,
  [LegacyAdminPlatformPath.ENVIRONMENT_MANAGEMENT_ESTATE_REBUILD]: AdminPlatformPath.ENVIRONMENT_MANAGEMENT_ESTATE_REBUILD,
  [LegacyAdminPlatformPath.LITE_TEMPLATES]: AdminPlatformPath.LITE_TEMPLATES,
  [LegacyAdminPlatformPath.SYSTEM_LOGS]: AdminPlatformPath.SYSTEM_LOGS
};

export const ADMIN_PATH_REDIRECTS: Record<LegacyAdminPath, string> = {
  [LegacyAdminPath.FRAGMENT_INDEX]: AdminContentPath.CONTENT_TEMPLATES,
  [LegacyAdminPath.CONTRIBUTOR_ENVIRONMENT]: AdminPath.CONTRIBUTOR_ENVIRONMENT,
  [LegacyAdminPath.ENVIRONMENT_MANAGEMENT]: AdminPlatformPath.ROOT
};

const NGX_LITE_ADMIN_PATHS: string[] = [
  AdminProfilePath.ROOT,
  AdminMembersPath.ROOT,
  AdminPath.BANNERS,
  AdminPath.MAIL_SETTINGS,
  AdminPath.MAIL_REPORTS,
  AdminPath.MAILCHIMP_SETTINGS,
  AdminPath.INBOX,
  AdminPath.MAILBOX_IMPORT,
  AdminPath.MAILING_PREFERENCES,
  AdminPath.EMAIL_COMPOSER,
  AdminPath.SEND_NOTIFICATION,
  AdminSettingsPath.SYSTEM_SETTINGS,
  AdminSettingsPath.COMMITTEE_SETTINGS,
  AdminSettingsPath.MAINTENANCE,
  AdminPath.CONTRIBUTOR_ENVIRONMENT,
];

export function volunteerManagementHref(href: string): boolean {
  const path = (href || "").replace(/^\//, "");
  return path === AdminMembersPath.VOLUNTEERS
    || path.startsWith(`${AdminMembersPath.VOLUNTEERS}/`)
    || path === AdminMembersPath.MY_VOLUNTEER_INFORMATION
    || path.startsWith(`${AdminMembersPath.MY_VOLUNTEER_INFORMATION}/`);
}

export function adminPathAllowedInNgxLite(href: string): boolean {
  const isAdminPath = href === AdminPath.ADMIN || href?.startsWith("admin/");
  if (!isAdminPath) {
    return true;
  }
  if (href === AdminPath.ADMIN || href === AdminSettingsPath.ROOT) {
    return true;
  }
  return NGX_LITE_ADMIN_PATHS.some(path => href === path || href.startsWith(path + "/"));
}

export function adminParentPath(pathOrSegments: string | string[]): string {
  const segments = isArray(pathOrSegments)
    ? pathOrSegments
    : isString(pathOrSegments)
      ? pathOrSegments.replace(/^\//, "").split("/")
      : [];
  if (segments.length > 2 && (values(AdminCategory) as string[]).includes(segments[1])) {
    return segments.slice(0, 2).join("/");
  }
  return AdminPath.ADMIN;
}
