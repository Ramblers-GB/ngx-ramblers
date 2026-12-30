import { Injectable } from "@angular/core";
import { faBeer, faBuilding, faChurch, faCoffee, faCar, faLandmark, faMapMarkerAlt, faMapPin, faQuestion, faTrain, faUtensils } from "@fortawesome/free-solid-svg-icons";
import { isString, isUndefined } from "es-toolkit/compat";
import { WalkAccessMode } from "../../models/walk-edit-mode.model";
import { WalkEventType } from "../../models/walk-event-type.model";
import { VenueType, VenueTypeValue } from "../../models/event-venue.model";
import { EventType, WalkFilter } from "../../models/walk.model";
import { FilterCriteria } from "../../models/api-request.model";
import { toWalkEventType, WALK_EVENT_TYPE_MAPPINGS, WALK_EVENT_TYPES } from "../../functions/walks/walk-event-types";

@Injectable({
  providedIn: "root"
})

export class WalksReferenceService {

  static walkAccessModes = {
    view: {caption: "view", title: "View"} as WalkAccessMode,
    add: {caption: "add", title: "Add new", walkWritable: true} as WalkAccessMode,
    edit: {caption: "edit", title: "Edit existing", walkWritable: true} as WalkAccessMode,
    lead: {caption: "lead", title: "Lead this", initialiseWalkLeader: true, walkWritable: true} as WalkAccessMode
  };

  walksFilter: WalkFilter[] = [
    {value: FilterCriteria.FUTURE_EVENTS, description: "Walks Today Onwards", selected: true},
    {value: FilterCriteria.PAST_EVENTS, description: "Past Walks"},
    {value: FilterCriteria.ALL_EVENTS, description: "All Walks"},
    {value: FilterCriteria.DELETED_EVENTS, description: "Deleted Walks", adminOnly: true}
  ];

  walkEventTypeMappings = WALK_EVENT_TYPE_MAPPINGS;

  venueTypes(): VenueType[] {
    return [
      {type: VenueTypeValue.PUB, displayName: "Pub", icon: faBeer},
      {type: VenueTypeValue.CAFE, displayName: "Cafe", icon: faCoffee},
      {type: VenueTypeValue.RESTAURANT, displayName: "Restaurant", icon: faUtensils},
      {type: VenueTypeValue.CHURCH, displayName: "Church", icon: faChurch},
      {type: VenueTypeValue.HALL, displayName: "Hall", icon: faBuilding},
      {type: VenueTypeValue.CAR_PARK, displayName: "Car Park", icon: faCar},
      {type: VenueTypeValue.STATION, displayName: "Station", icon: faTrain},
      {type: VenueTypeValue.POINT_OF_INTEREST, displayName: "Point of Interest", icon: faLandmark},
      {type: VenueTypeValue.LOCATION, displayName: "Location", icon: faMapMarkerAlt},
      {type: VenueTypeValue.OTHER, displayName: "Other", icon: faQuestion}
    ];
  }

  toWalkEventType(eventType: EventType | string): WalkEventType {
    return toWalkEventType(eventType);
  }

  private isEventType(eventType: EventType | string): eventType is EventType {
    return !isUndefined(eventType as EventType);
  }

  toEventType(eventType: EventType | string): EventType {
    if (isString(eventType)) {
      return this.toWalkEventType(eventType).eventType;
    } else {
      return eventType;
    }
  }

  walkStatuses(): WalkEventType[] {
    return WALK_EVENT_TYPES.filter((eventType) => eventType.statusChange);
  }

  walkEventTypes(): WalkEventType[] {
    return WALK_EVENT_TYPES;
  }
}
