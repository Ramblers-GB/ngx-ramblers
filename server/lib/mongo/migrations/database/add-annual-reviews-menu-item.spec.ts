import { Db } from "mongodb";
import expect from "expect";
import { describe, it } from "mocha";
import sinon from "sinon";
import { up } from "./20261227120000-add-annual-reviews-menu-item";
import { CONTENT_MENU_ITEMS } from "../shared/admin-menu-items";
import { CONFIG_COLLECTION } from "../shared/collection-names";
import { PAGE_CONTENT_COLLECTION, PageContentType } from "../../../../../projects/ngx-ramblers/src/app/models/content-text.model";
import { AdminContentPath } from "../../../../../projects/ngx-ramblers/src/app/models/admin-route-paths.model";

function databaseWith(systemConfig: object | null) {
  const page = {_id: "page-1", rows: [{type: PageContentType.ACTION_BUTTONS, columns: []}]};
  const pages = {
    find: sinon.stub().returns({sort: sinon.stub().returns({toArray: sinon.stub().resolves([page])})}),
    findOne: sinon.stub().resolves(page),
    updateOne: sinon.stub().resolves({})
  };
  const collection = sinon.stub();
  collection.withArgs(CONFIG_COLLECTION).returns({findOne: sinon.stub().resolves(systemConfig)});
  collection.withArgs(PAGE_CONTENT_COLLECTION).returns(pages);
  return {db: {collection} as unknown as Db, pages};
}

function siteWith(groupCode: string) {
  return {value: {group: {groupCode}, area: {groupCode: "XX", groups: [{groupCode: "XX01"}]}}};
}

describe("add annual reviews menu item migration", () => {
  it("adds the menu button on an area site", async () => {
    const {db, pages} = databaseWith(siteWith("XX"));
    await up(db, null);
    expect(JSON.stringify(pages.updateOne.args)).toContain(AdminContentPath.ANNUAL_REVIEWS);
  });

  it("changes nothing on a group site or a site with no settings yet", async () => {
    await Promise.all([siteWith("XX01"), null].map(async systemConfig => {
      const {db, pages} = databaseWith(systemConfig);
      await up(db, null);
      expect(pages.updateOne.callCount).toBe(0);
    }));
  });

  it("is not part of the menu every new site starts with", () => {
    expect(CONTENT_MENU_ITEMS.map(item => item.href)).not.toContain(AdminContentPath.ANNUAL_REVIEWS);
  });
});
