import expect from "expect";
import { describe, it } from "mocha";
import sinon from "sinon";
import { PageContentType } from "../../../../../projects/ngx-ramblers/src/app/models/content-text.model";
import { RamblersEventType } from "../../../../../projects/ngx-ramblers/src/app/models/ramblers-walks-manager.model";
import { CONFIG_COLLECTION } from "../shared/collection-names";
import { up } from "./20261213100000-move-walks-admin-buttons-to-walks-address";

function database(buttonPages: object[]) {
  const insertOne = sinon.stub().resolves({});
  const find = sinon.stub();
  find.withArgs(sinon.match.has("$or")).returns({toArray: async () => [{path: "go-walking/programme", rows: [{type: PageContentType.EVENTS, events: {eventTypes: [RamblersEventType.GROUP_WALK]}}]}]});
  find.withArgs(sinon.match.has("path")).returns({toArray: async () => buttonPages});
  const collection = (name: string) => name === CONFIG_COLLECTION
    ? {findOne: async () => ({value: {group: {pages: [{href: "go-walking", title: "Go Walking"}]}}})}
    : {find, insertOne};
  return {db: {collection} as any, insertOne};
}

const stored = {_id: "1", path: "walks/admin#action-buttons", rows: [{type: PageContentType.ACTION_BUTTONS, columns: [{href: "walks/admin/export"}, {href: "https://example.org/walks/help"}]}]};

describe("walks admin buttons at the walks address", () => {
  it("copies the buttons to the site's own walks address and repoints their links", async () => {
    const {db, insertOne} = database([stored]);
    await up(db, null);
    expect(insertOne.calledOnce).toBe(true);
    expect(insertOne.firstCall.args[0]).toEqual({
      path: "go-walking/admin#action-buttons",
      rows: [{type: PageContentType.ACTION_BUTTONS, columns: [{href: "go-walking/admin/export"}, {href: "https://example.org/walks/help"}]}]
    });
  });

  it("leaves a site alone when its buttons are already there", async () => {
    const {db, insertOne} = database([stored, {...stored, path: "go-walking/admin#action-buttons"}]);
    await up(db, null);
    expect(insertOne.called).toBe(false);
  });
});
