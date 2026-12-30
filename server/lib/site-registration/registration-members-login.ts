import { AccessLevel } from "../../../projects/ngx-ramblers/src/app/models/member-resource.model";
import { CONTACT_US_TYPE } from "../../../projects/ngx-ramblers/src/app/models/committee.model";
import { PageContent, PageContentRow, PageContentType } from "../../../projects/ngx-ramblers/src/app/models/content-text.model";
import { RegistrationNavbarPath } from "../../../projects/ngx-ramblers/src/app/models/site-registration.model";
import { textsIn, withRowsBeforeMigrationNote, wordsIn } from "./registration-page-finish";

const LONGEST_LOGIN_PAGE = 600;
const LOGIN_REMINDER = /forgot(ten)? (your|my) (password|user ?name)/i;
const ABOUT_LOGGING_IN = /\b(log(ged|ging)?[ -]?in|sign(ed|ing)?[ -]?in|password|user ?name|remember me)\b/i;

function membersLoginText(path: string): string {
  return [
    "Members have their own login to this website. It is separate from your login to the national Ramblers website.",
    "## Logging in for the first time",
    "The committee can send you a welcome or login details email. It contains a personal link for setting your password.",
    "Once your password is set, choose [Login](/login) and enter your email address or username with your new password.",
    "## If you've forgotten your password",
    "Choose [Forgot Password](/forgot-password) and we'll email you a link to set a new one. If you don't know which email address or username we hold for you, you can use your Ramblers membership number and home postcode instead.",
    "## If you need help",
    `If you haven't had a login email or can't log in, please [contact us](?contact-us&role=${CONTACT_US_TYPE}&redirect=${path}).`
  ].join("\n\n");
}

function showsPhotosOrVideos(rows: PageContentRow[]): boolean {
  return (rows || []).some(row => (row.columns || []).some(column => !!column.imageSource || !!column.youtubeId || showsPhotosOrVideos(column.rows)));
}

function mainlyAboutLoggingIn(words: string): boolean {
  const sentences = words.split(/(?<=[.?!])\s+/).filter(Boolean);
  return sentences.filter(sentence => ABOUT_LOGGING_IN.test(sentence)).length > sentences.length / 2;
}

function onlyExplainsOldLogin(page: PageContent): boolean {
  const words = wordsIn(page);
  return ![RegistrationNavbarPath.HOME, "index"].includes(page.path) && LOGIN_REMINDER.test(words) && words.length <= LONGEST_LOGIN_PAGE
    && mainlyAboutLoggingIn(words) && !showsPhotosOrVideos(page.rows)
    && (page.rows || []).every(row => [PageContentType.TEXT, PageContentType.MIGRATION_NOTE].includes(row.type));
}

export function withMembersLogin(page: PageContent): PageContent {
  if (onlyExplainsOldLogin(page)) {
    const heading = textsIn(page.rows).map(text => text.match(/^#[ \t]+.+$/m)?.[0]).find(Boolean);
    const contentText = [heading, membersLoginText(page.path)].filter(Boolean).join("\n\n");
    const login: PageContentRow = {type: PageContentType.TEXT, maxColumns: 1, showSwiper: false, columns: [{columns: 12, accessLevel: AccessLevel.PUBLIC, contentText}]};
    return {...page, rows: withRowsBeforeMigrationNote(page.rows.filter(row => row.type === PageContentType.MIGRATION_NOTE), [login])};
  } else {
    return page;
  }
}
