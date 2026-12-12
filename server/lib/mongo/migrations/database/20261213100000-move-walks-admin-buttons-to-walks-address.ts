import { Db, MongoClient } from "mongodb";
import { ConfigKey } from "../../../../../projects/ngx-ramblers/src/app/models/config.model";
import {
  BuiltInAnchor,
  PAGE_CONTENT_COLLECTION,
  PageContent,
  PageContentColumn,
  PageContentRow
} from "../../../../../projects/ngx-ramblers/src/app/models/content-text.model";
import { walksAdminPath, WALKS_ADMIN_SEGMENT } from "../../../../../projects/ngx-ramblers/src/app/models/walks-route-paths.model";
import { eventAreasFrom } from "../../../../../projects/ngx-ramblers/src/app/functions/walks/event-areas";
import { eventPagesFrom } from "../../../config/event-areas";
import createMigrationLogger from "../migrations-logger";
import { CONFIG_COLLECTION } from "../shared/collection-names";

const debugLog = createMigrationLogger("move-walks-admin-buttons-to-walks-address");

function buttonsPath(area: string): string {
  return `${walksAdminPath(area)}#${BuiltInAnchor.ACTION_BUTTONS}`;
}

function rowsForArea(rows: PageContentRow[], from: string, to: string): PageContentRow[] {
  return (rows || []).map(row => ({
    ...row,
    columns: (row.columns || []).map((column: PageContentColumn) => column.href?.startsWith(`${from}/`)
      ? {...column, href: `${to}/${column.href.slice(from.length + 1)}`}
      : column)
  }));
}

export async function up(db: Db, _client: MongoClient): Promise<void> {
  const pages = db.collection<PageContent>(PAGE_CONTENT_COLLECTION);
  const config = await db.collection(CONFIG_COLLECTION).findOne({key: ConfigKey.SYSTEM});
  const eventPages = await eventPagesFrom(criteria => pages.find(criteria).toArray());
  const area = eventAreasFrom(config?.value?.group, eventPages).walks?.area.split("/")[0];
  const buttonPages = await pages.find({path: {$regex: `^[^/]+/${WALKS_ADMIN_SEGMENT}#${BuiltInAnchor.ACTION_BUTTONS}$`}}).toArray();
  const source = buttonPages[0];
  if (!area || !source) {
    debugLog("No walks address or walks admin buttons found, nothing to do");
  } else if (buttonPages.some(page => page.path === buttonsPath(area))) {
    debugLog("Walks admin buttons are already at", buttonsPath(area));
  } else {
    const {_id, ...content} = source;
    const from = source.path.split("/")[0];
    await pages.insertOne({...content, path: buttonsPath(area), rows: rowsForArea(source.rows, from, area)});
    debugLog("Copied walks admin buttons from", source.path, "to", buttonsPath(area));
  }
}

export async function down(_db: Db, _client: MongoClient): Promise<void> {
  debugLog("Walks admin buttons stay at the walks address");
}
