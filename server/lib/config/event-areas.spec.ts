import expect from "expect";
import { describe, it } from "mocha";
import sinon from "sinon";
import { PageContentType } from "../../../projects/ngx-ramblers/src/app/models/content-text.model";
import { eventPagesFrom } from "./event-areas";

const programme = {_id: "programme", path: "fragments/programme", rows: [{type: PageContentType.EVENTS}]};
const outer = {_id: "outer", path: "fragments/outer", rows: [{type: PageContentType.SHARED_FRAGMENT, fragment: {pageContentId: "programme"}}]};
const page = {_id: "page", path: "go-walking", rows: [{type: PageContentType.SHARED_FRAGMENT, fragment: {pageContentId: "outer"}}]};

describe("event pages", () => {
  it("adds the pages showing a fragment that lists events, through nested fragments", async () => {
    const find = sinon.stub();
    find.onCall(0).resolves([programme]);
    find.onCall(1).resolves([outer]);
    find.onCall(2).resolves([page, outer]);
    const pages = await eventPagesFrom(find);
    expect(pages.map(item => item.id)).toEqual(["programme", "outer", "page"]);
    expect(find.secondCall.args[0].$or[0]).toEqual({"rows.fragment.pageContentId": {$in: ["programme"]}});
    expect(find.callCount).toBe(3);
  });

  it("looks no further when no fragment lists events", async () => {
    const find = sinon.stub().resolves([{...programme, path: "go-walking"}]);
    expect((await eventPagesFrom(find)).length).toBe(1);
    expect(find.callCount).toBe(1);
  });
});
