import { DisplayedWalk, GpxFileListItem } from "../../../models/walk.model";
import { WalkEditDetailsComponent } from "./walk-edit-details";

describe("walk editor route", () => {
  function editor(savedFile: string) {
    const view = Object.create(WalkEditDetailsComponent.prototype) as WalkEditDetailsComponent;
    Object.defineProperty(view, "canOpenFollowEditor", {value: true});
    view.displayedWalk = {walk: {fields: {gpxFile: {awsFileName: "first.gpx"}, routeWaypoints: [{id: "turn-one"}]}}} as unknown as DisplayedWalk;
    view["display"] = {walkSlug: () => "fictional-walk", rememberFollowReturnUrl: vi.fn()} as unknown as typeof view["display"];
    view["walksAndEventsService"] = {queryById: vi.fn().mockResolvedValue({fields: {gpxFile: {awsFileName: savedFile}}})} as unknown as typeof view["walksAndEventsService"];
    view["router"] = {navigate: vi.fn()} as unknown as typeof view["router"];
    view.notify = {warning: vi.fn(), error: vi.fn()} as unknown as typeof view.notify;
    return view;
  }

  it("drops the old route's waypoints when another GPX file is chosen", () => {
    const view = editor("first.gpx");
    view.selectedGpxFile = {fileData: {awsFileName: "second.gpx"}} as GpxFileListItem;
    view.onGpxFileChange();
    expect(view.displayedWalk.walk.fields.gpxFile.awsFileName).toBe("second.gpx");
    expect(view.displayedWalk.walk.fields.routeWaypoints).toEqual([]);
  });

  it("opens the route editor when the saved walk has the same route", async () => {
    const view = editor("first.gpx");
    await view.openFollowEditor();
    expect(view["router"].navigate).toHaveBeenCalledOnce();
  });

  it("asks for the walk to be saved when the chosen route has not been saved", async () => {
    const view = editor("older.gpx");
    await view.openFollowEditor();
    expect(view["router"].navigate).not.toHaveBeenCalled();
    expect(view.notify.warning).toHaveBeenCalledOnce();
  });
});
