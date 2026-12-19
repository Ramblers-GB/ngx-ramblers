import expect from "expect";
import { describe, it } from "mocha";
import { requireMemberAdmin } from "../../auth/auth-config";
import { brevoRoutes } from "../../brevo/brevo-routes";
import { memberSyncNotificationRoutes } from "./member-sync-notification";

function handlersByRoute(router: any): Map<string, unknown[]> {
  return new Map(router.stack.filter((layer: any) => layer.route).map((layer: any) => [layer.route.path, layer.route.stack.map((item: any) => item.handle)]));
}

describe("routes only a member administrator may use", () => {
  it("covers every member sync notification request", () => {
    const unguarded = memberSyncNotificationRoutes.stack.filter((layer: any) => !layer.route.stack.some((item: any) => item.handle === requireMemberAdmin));
    expect(memberSyncNotificationRoutes.stack.length).toBeGreaterThan(0);
    expect(unguarded).toEqual([]);
  });

  it("covers releasing and cancelling a held campaign", () => {
    const routes = handlersByRoute(brevoRoutes);
    expect(routes.get("/campaign/:campaignId/release")).toContain(requireMemberAdmin);
    expect(routes.get("/campaign/:campaignId/cancel")).toContain(requireMemberAdmin);
  });
});
