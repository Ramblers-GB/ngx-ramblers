import { DisplayedWalk } from "../../../models/walk.model";
import { EventSource } from "../../../models/group-event.model";
import { WalkEditMainDetailsComponent } from "./walk-edit-main-details";

describe("changing a walk title", () => {
  function editor(source: EventSource) {
    const view = Object.create(WalkEditMainDetailsComponent.prototype) as WalkEditMainDetailsComponent;
    view["logger"] = {info: vi.fn()} as unknown as typeof view["logger"];
    view["walksAndEventsService"] = {urlFor: vi.fn().mockResolvedValue("riverside-loop")} as unknown as typeof view["walksAndEventsService"];
    Object.assign(view, {inputDisabled: false, titleWhenOpened: "Riverside Loop", display: {walkPopulationWalksManager: () => false}, broadcastService: {broadcast: vi.fn()}});
    view.displayedWalk = {walk: {source, groupEvent: {id: "123", url: "hillside-park", title: "Riverside Loop"}, fields: {}}} as unknown as DisplayedWalk;
    return view;
  }

  it("changes the address of a walk already published to Ramblers", async () => {
    const view = editor(EventSource.LOCAL);
    await view.afterTitleChange();
    expect(view.displayedWalk.walk.groupEvent.url).toBe("riverside-loop");
  });

  it("offers to update an address left over from an old title, until it matches", async () => {
    const view = editor(EventSource.LOCAL);
    expect(view.showUpdateAddress).toBe(true);
    await view.updateAddress();
    expect(view.displayedWalk.walk.groupEvent.url).toBe("riverside-loop");
    expect(view.showUpdateAddress).toBe(false);
  });

  it("does not offer it while the title is being typed or when the walk comes from Walks Manager", () => {
    const typing = editor(EventSource.LOCAL);
    typing.displayedWalk.walk.groupEvent.title = "Riverside Loo";
    expect(typing.showUpdateAddress).toBe(false);
    expect(editor(EventSource.WALKS_MANAGER).showUpdateAddress).toBe(false);
  });

  it("leaves the address alone when the walk comes from Walks Manager", async () => {
    const view = editor(EventSource.WALKS_MANAGER);
    await view.afterTitleChange();
    expect(view.displayedWalk.walk.groupEvent.url).toBe("hillside-park");
  });
});
