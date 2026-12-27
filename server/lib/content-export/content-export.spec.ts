import expect from "expect";
import { afterEach, describe, it } from "mocha";
import { ContentExportFormat } from "../../../projects/ngx-ramblers/src/app/models/content-export.model";
import { contentExportFormatFromAccept, publicEventForSlug } from "./content-export";
import sinon from "sinon";
import { extendedGroupEvent } from "../mongo/models/extended-group-event";

describe("content-export", () => {
  describe("publicEventForSlug", () => {
    const sandbox = sinon.createSandbox();

    afterEach(() => {
      sandbox.restore();
    });

    it("finds an event stored under its short address, and skips a deleted one with the same address", async () => {
      const live = {groupEvent: {url: "christmas-party", item_type: "group-event", status: "draft"}};
      const query = {select: () => query, lean: () => query, exec: async () => [{groupEvent: {...live.groupEvent, status: "deleted"}}, live]};
      const find = sandbox.stub(extendedGroupEvent, "find").returns(query as any);
      expect(await publicEventForSlug("christmas-party")).toBe(live);
      const pattern = new RegExp((find.firstCall.args[0] as any)["groupEvent.url"].$regex);
      expect(["christmas-party", "https://example.org/social/christmas-party"].every(url => pattern.test(url))).toBe(true);
      expect(pattern.test("another-christmas-party")).toBe(false);
    });
  });

  describe("contentExportFormatFromAccept", () => {
    it("selects markdown when explicitly accepted", () => {
      expect(contentExportFormatFromAccept("text/markdown")).toBe(ContentExportFormat.MARKDOWN);
    });

    it("selects JSON when explicitly accepted", () => {
      expect(contentExportFormatFromAccept("application/json")).toBe(ContentExportFormat.JSON);
    });

    it("honours media type quality", () => {
      expect(contentExportFormatFromAccept("text/markdown;q=0.5, application/json;q=0.9")).toBe(ContentExportFormat.JSON);
    });

    it("ignores disabled and unsupported media types", () => {
      expect(contentExportFormatFromAccept("text/markdown;q=0, text/html, */*")).toBe(null);
    });

    it("leaves ordinary browser HTML requests unchanged", () => {
      expect(contentExportFormatFromAccept("text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8")).toBe(null);
    });
  });
});
