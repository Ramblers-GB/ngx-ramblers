import expect from "expect";
import sinon from "sinon";
import { afterEach, describe, it } from "mocha";
import { extendedGroupEvent } from "../mongo/models/extended-group-event";
import { eventTargetPaths } from "./event-target-paths";

describe("event target paths", () => {
  const sandbox = sinon.createSandbox();
  afterEach(() => sandbox.restore());

  it("puts walks and social events under their own addresses, without downloading the events", async () => {
    const find = sandbox.stub(extendedGroupEvent, "find");
    sandbox.stub(extendedGroupEvent, "distinct").callsFake(((_field: string, filter: any) => Promise.resolve(filter["groupEvent.item_type"] === "group-event"
      ? ["https://example.org/go-walking/summer-picnic/"]
      : ["https://example.org/go-walking/river-walk", "https://example.org/other/river-walk", null, ""])) as any);
    const group = {eventAreas: {walks: {area: "walks"}, socialEvents: {area: "social-events"}}} as any;
    expect(await eventTargetPaths(group)).toEqual(["/walks/river-walk", "/social-events/summer-picnic"]);
    expect(find.called).toBe(false);
  });
});
