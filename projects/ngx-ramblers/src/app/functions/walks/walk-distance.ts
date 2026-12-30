import { DistanceUnit, WalkDistance } from "../../models/walk.model";
import { ExtendedGroupEvent } from "../../models/group-event.model";
import { walkDistanceValidationMessage } from "./walk-readiness";

const MILES_TO_KILOMETRES_FACTOR = 1.60934;

export function convertMilesToKm(miles: number): number {
  return parseFloat((miles * MILES_TO_KILOMETRES_FACTOR).toFixed(2));
}

export function convertKmToMiles(km: number): number {
  return parseFloat((km / MILES_TO_KILOMETRES_FACTOR).toFixed(2));
}

export function walkDistanceMiles(walk: ExtendedGroupEvent): number {
  const {distance_miles: miles, distance_km: kilometres} = walk?.groupEvent || {} as ExtendedGroupEvent["groupEvent"];
  return miles > 0 ? miles : kilometres > 0 ? convertKmToMiles(kilometres) : 0;
}

export function walkDistanceKilometres(walk: ExtendedGroupEvent): number {
  const {distance_miles: miles, distance_km: kilometres} = walk?.groupEvent || {} as ExtendedGroupEvent["groupEvent"];
  return kilometres > 0 ? kilometres : miles > 0 ? convertMilesToKm(miles) : 0;
}

export function walkDistanceMilesAsString(walk: ExtendedGroupEvent): string {
  return walkDistanceMiles(walk) > 0 ? `${walkDistanceMiles(walk)} ${DistanceUnit.MILES}` : "";
}

export function walkDistanceKilometresAsString(walk: ExtendedGroupEvent): string {
  return walkDistanceKilometres(walk) > 0 ? `${walkDistanceKilometres(walk)} ${DistanceUnit.KILOMETRES}` : "";
}

function rawDistance(walk: ExtendedGroupEvent): string {
  const groupEvent = walk?.groupEvent;
  return groupEvent?.distance_miles ? `${groupEvent.distance_miles} miles` : groupEvent?.distance_km ? `${groupEvent.distance_km} km` : "nothing";
}

export function parseWalkDistance(walk: ExtendedGroupEvent): WalkDistance {
  return {
    rawData: rawDistance(walk),
    miles: {
      value: walkDistanceMiles(walk),
      valueAsString: walkDistanceMiles(walk).toString(),
      formatted: walkDistanceMilesAsString(walk)
    },
    kilometres: {
      value: walkDistanceKilometres(walk),
      valueAsString: walkDistanceKilometres(walk).toString(),
      formatted: walkDistanceKilometresAsString(walk)
    },
    validationMessage: walkDistanceValidationMessage(walk)
  };
}
