import { WalkViewComponent } from "./walk-view";

describe("collapsing a walk", () => {
  function collapsedView(ownsPageUrl: boolean) {
    const view = Object.create(WalkViewComponent.prototype) as any;
    view.ownsPageUrl = ownsPageUrl;
    view.router = {navigate: vi.fn()};
    view.display = {programmeLink: () => ["/go-walking/programme"]};
    view.walkCollapsed();
    return view;
  }

  it("stays on the programme page when the walk was opened in the list", () => {
    expect(collapsedView(false).router.navigate).not.toHaveBeenCalled();
  });

  it("returns to the whole programme address from the walk's own page", () => {
    expect(collapsedView(true).router.navigate).toHaveBeenCalledWith(["/go-walking/programme"], {queryParamsHandling: "merge"});
  });
});
