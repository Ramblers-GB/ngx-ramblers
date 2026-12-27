import { Db } from "mongodb";
import { ensureActionButton } from "../mongo/migrations/shared/page-content-actions";
import { ANNUAL_REVIEWS_MENU_ITEM } from "../mongo/migrations/shared/admin-menu-items";
import { AdminContentPath } from "../../../projects/ngx-ramblers/src/app/models/admin-route-paths.model";

export async function addAnnualReviewsMenuItem(db: Db, log: (message: string) => void): Promise<void> {
  const added = await ensureActionButton(db, `${AdminContentPath.ROOT}#action-buttons`, ANNUAL_REVIEWS_MENU_ITEM, log);
  log(added ? "Annual Reviews menu item added" : "Annual Reviews menu item already exists or could not be added");
}
