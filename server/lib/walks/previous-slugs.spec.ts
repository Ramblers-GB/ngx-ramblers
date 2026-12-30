import expect from "expect";
import { afterEach, describe, it } from "mocha";
import sinon from "sinon";
import { ExtendedGroupEvent } from "../../../projects/ngx-ramblers/src/app/models/group-event.model";
import { extendedGroupEvent } from "../mongo/models/extended-group-event";
import { findBySlug } from "../mongo/controllers/extended-group-event";
import { publicEventForSlug } from "../content-export/content-export";
import { recordPreviousSlugs } from "./previous-slugs";

describe("previous walk addresses", () => {
  const sandbox = sinon.createSandbox();
  const saved = {groupEvent: {url: "riverside-loop"}, fields: {previousSlugs: ["hillside-park"]}} as ExtendedGroupEvent;

  afterEach(() => sandbox.restore());

  it("adds the replaced address and ignores a stale list sent by the browser", async () => {
    const update = {$set: {"groupEvent.url": "woodland-walk", "fields.previousSlugs": [] as string[]}};
    await recordPreviousSlugs(update, async () => saved);
    expect(update.$set["fields.previousSlugs"]).toEqual(["hillside-park", "riverside-loop"]);
  });

  it("leaves the saved list untouched when the address has not changed", async () => {
    const update = {$set: {"groupEvent.url": "riverside-loop", "fields.previousSlugs": [] as string[]}};
    await recordPreviousSlugs(update, async () => saved);
    expect(update).toEqual({$set: {"groupEvent.url": "riverside-loop"}});
  });

  it("does not read the walk when a save does not touch the address", async () => {
    const read = sandbox.stub().resolves(saved);
    await recordPreviousSlugs({$set: {"groupEvent.title": "Riverside Loop"}}, read);
    expect(read.called).toBe(false);
  });

  it("remembers an address that is removed", async () => {
    const update = {$set: {"groupEvent.title": "Riverside Loop"} as Record<string, unknown>, $unset: {"groupEvent.url": 1}};
    await recordPreviousSlugs(update, async () => saved);
    expect(update.$set["fields.previousSlugs"]).toEqual(["hillside-park", "riverside-loop"]);
  });

  it("finds a walk by its previous address only when no walk has that address now", async () => {
    const findOne = sandbox.stub(extendedGroupEvent, "findOne").callsFake(((criteria: Record<string, unknown>) => {
      const found = criteria["fields.previousSlugs"] === "hillside-park" ? {_id: "1", ...saved} : null;
      const query = {select: () => query, lean: () => query, exec: async () => found};
      return query;
    }) as any);
    const result = await findBySlug("hillside-park");
    expect(result.document.groupEvent.url).toBe("riverside-loop");
    expect(findOne.callCount).toBe(2);
  });

  it("finds the public walk for an old link, so it can be redirected", async () => {
    const moved = {groupEvent: {url: "riverside-loop", item_type: "group-event", status: "confirmed"}};
    sandbox.stub(extendedGroupEvent, "find").callsFake(((criteria: Record<string, unknown>) => {
      const query = {select: () => query, lean: () => query, exec: async () => criteria["fields.previousSlugs"] === "hillside-park" ? [moved] : []};
      return query;
    }) as any);
    expect(await publicEventForSlug("hillside-park")).toBe(moved);
  });
});
