import { AccessLevel } from "../../../projects/ngx-ramblers/src/app/models/member-resource.model";
import { CONTACT_US_TYPE } from "../../../projects/ngx-ramblers/src/app/models/committee.model";
import { PageContent, PageContentRow, PageContentType } from "../../../projects/ngx-ramblers/src/app/models/content-text.model";
import { TextStyle } from "../../../projects/ngx-ramblers/src/app/models/system.model";
import { RegistrationNavbarPath } from "../../../projects/ngx-ramblers/src/app/models/site-registration.model";
import { currentCommitteeRoleName } from "../../../projects/ngx-ramblers/src/app/functions/committee-ramblers-roles";
import { withoutEmptyRows, withRowsUnderHeading } from "./registration-content";

const CARDS_PER_ROW = 3;

function headingOf(page: PageContent): string {
  return (page.rows || []).flatMap(row => row.columns || []).map(column => (column.contentText || "").match(/^#[ \t]+(.+)$/m)?.[1].trim()).find(Boolean) || "";
}

function tableCells(line: string): string[] {
  return line.split("|").map(cell => cell.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").trim()).filter(Boolean);
}

function withoutContactTable(text: string, contacts: string[]): string {
  const table = text.match(/(?:^\|.*\|[ \t]*(?:\n|$))+/m)?.[0];
  const entries = (table || "").trim().split("\n").slice(2);
  return table && entries.length > 0 && entries.every(line => tableCells(line).every(cell => contacts.includes(cell))) ? text.replace(table, "").trim() : text;
}

export function withContactCards(page: PageContent, formPages: PageContent[]): PageContent {
  const contacts = [...new Set(formPages.map(headingOf).filter(Boolean))];
  if (page.path !== RegistrationNavbarPath.CONTACT_US || contacts.length === 0) {
    return page;
  } else {
    const cards: PageContentRow = {
      type: PageContentType.TEXT, maxColumns: CARDS_PER_ROW, showSwiper: false,
      columns: contacts.map(currentCommitteeRoleName).map(contact => ({
        columns: 12 / CARDS_PER_ROW, accessLevel: AccessLevel.PUBLIC, styles: {class: TextStyle.AS_BUTTON},
        contentText: `## ${contact}\n\n[Contact us](?contact-us&role=${CONTACT_US_TYPE}&subject=${encodeURIComponent(contact)}&redirect=${RegistrationNavbarPath.CONTACT_US})`
      }))
    };
    const rows = withoutEmptyRows((page.rows || []).map(row => row.type === PageContentType.TEXT ? {
      ...row, columns: (row.columns || []).map(column => column.contentText ? {...column, contentText: withoutContactTable(column.contentText, contacts)} : column)
    } : row));
    return withRowsUnderHeading({...page, rows}, [cards]);
  }
}
