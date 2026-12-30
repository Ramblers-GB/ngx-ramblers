import { EventType } from "../../../models/walk.model";
import { WalkViewComponent } from "./walk-view";

describe("walk status warning", () => {
  function messageFor(eventType: EventType): string {
    const view = Object.create(WalkViewComponent.prototype) as any;
    view.display = {walksCoordinatorName: () => "Sam Carter"};
    view.displayedWalk = {
      walk: {
        groupEvent: {item_type: "group-walk"},
        fields: {contactDetails: {displayName: "Alex R"}},
        events: [{date: 1, eventType}]
      }
    };
    return view.walkStatusWarningMessage();
  }

  it("names the leader while walk details are outstanding", () => {
    expect(messageFor(EventType.AWAITING_WALK_DETAILS)).toEqual("This walk is awaiting details from Alex R");
  });

  it("names the walks co-ordinator once the details await approval", () => {
    expect(messageFor(EventType.AWAITING_APPROVAL)).toEqual("This walk is awaiting approval from Sam Carter");
  });

  it("says a leader is needed for an unled walk", () => {
    expect(messageFor(EventType.AWAITING_LEADER)).toEqual("This walk is awaiting a walk leader");
  });

  it("says nothing once the walk is approved", () => {
    expect(messageFor(EventType.APPROVED)).toEqual("");
  });
});
