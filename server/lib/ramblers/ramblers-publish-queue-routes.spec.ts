import expect from "expect";
import { afterEach, describe, it } from "mocha";
import sinon from "sinon";
import { requireWalkAdmin } from "../auth/auth-config";
import { extendedGroupEvent } from "../mongo/models/extended-group-event";
import * as publishQueueStore from "./ramblers-publish-queue-store";
import { ramblersPublishQueueRoutes } from "./ramblers-publish-queue-routes";

function handlersFor(method: string, path: string): any[] {
  const layer = (ramblersPublishQueueRoutes as any).stack.find((item: any) => item.route?.path === path && item.route.methods[method]);
  return layer.route.stack.map((item: any) => item.handle);
}

describe("publish queue permissions", () => {
  [["get", ""], ["post", "/pause"], ["post", "/:id/retry"], ["delete", "/:id"]].forEach(([method, path]) => {
    it(`${method} ${path || "/"} needs a login and walk admin`, () => {
      const handlers = handlersFor(method, path);
      expect(handlers).toHaveLength(3);
      expect(handlers[1]).toBe(requireWalkAdmin);
    });
  });

  describe("reading the status of one walk", () => {
    const walkId = "64b000000000000000000001";
    const publishStatus = {automatic: true, paused: false, entry: null as any};

    const sandbox = sinon.createSandbox();

    afterEach(() => sandbox.restore());

    async function statusFor(user: object, requestedId = walkId): Promise<{status: sinon.SinonStub; json: sinon.SinonStub}> {
      const walk = {groupEvent: {}, fields: {contactDetails: {memberId: "leader-1"}}};
      sandbox.stub(extendedGroupEvent, "findById").returns({lean: () => ({exec: async () => walk})} as any);
      sandbox.stub(publishQueueStore, "publishStatusForWalk").resolves(publishStatus);
      const res = {status: sandbox.stub(), json: sandbox.stub()};
      res.status.returns(res);
      const handlers = handlersFor("get", "/walk-status/:walkId");
      expect(handlers).toHaveLength(2);
      await handlers[1]({user, params: {walkId: requestedId}}, res);
      return res;
    }

    [["a walk admin", {memberId: "admin-1", walkAdmin: true}], ["the walk's leader", {memberId: "leader-1"}]].forEach(([who, user]) => {
      it(`is allowed for ${who}`, async () => {
        const res = await statusFor(user as object);
        expect(res.json.firstCall.args[0].response).toEqual(publishStatus);
      });
    });

    [["another member", {memberId: "member-2"}, walkId], ["a login without a member", {}, walkId], ["an id that is not a walk", {memberId: "member-2"}, "not-a-walk"]].forEach(([who, user, requestedId]) => {
      it(`is refused for ${who}`, async () => {
        const res = await statusFor(user as object, requestedId as string);
        expect(res.status.calledOnceWithExactly(403)).toBe(true);
        expect((publishQueueStore.publishStatusForWalk as sinon.SinonStub).called).toBe(false);
      });
    });
  });
});
