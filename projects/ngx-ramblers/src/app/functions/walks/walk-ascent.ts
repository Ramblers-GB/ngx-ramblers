import { isEmpty } from "es-toolkit/compat";
import { DistanceUnit, WalkAscent } from "../../models/walk.model";
import { ExtendedGroupEvent, FEET_TO_METRES_FACTOR } from "../../models/group-event.model";
import { asNumber } from "../numbers";

export function convertMetresToFeet(ascentMetres: number): number {
  return asNumber(ascentMetres / FEET_TO_METRES_FACTOR, 1);
}

export function convertFeetToMetres(ascentFeet: number): number {
  return asNumber(ascentFeet * FEET_TO_METRES_FACTOR, 1);
}

export function walkAscentFeet(walk: ExtendedGroupEvent): number | null {
  const {ascent_feet: feet, ascent_metres: metres} = walk?.groupEvent || {} as ExtendedGroupEvent["groupEvent"];
  return feet > 0 ? feet : metres > 0 ? convertMetresToFeet(metres) : null;
}

export function walkAscentMetres(walk: ExtendedGroupEvent): number | null {
  const {ascent_feet: feet, ascent_metres: metres} = walk?.groupEvent || {} as ExtendedGroupEvent["groupEvent"];
  return metres > 0 ? metres : feet > 0 ? convertFeetToMetres(feet) : null;
}

export function walkAscentFeetAsString(walk: ExtendedGroupEvent): string {
  return walkAscentFeet(walk) > 0 ? `${walkAscentFeet(walk)} ${DistanceUnit.FEET}` : "";
}

export function walkAscentMetresAsString(walk: ExtendedGroupEvent): string {
  return walkAscentMetres(walk) > 0 ? `${walkAscentMetres(walk)} ${DistanceUnit.METRES}` : "";
}

function ascentValidationMessage(walk: ExtendedGroupEvent): string | null {
  const groupEvent = walk?.groupEvent;
  const unitsUnknown = !groupEvent?.ascent_feet && !groupEvent?.ascent_metres;
  return !isEmpty(groupEvent?.ascent_feet) && unitsUnknown
    ? `Ascent in feet or metres can be entered, but ${groupEvent?.ascent_feet} ${DistanceUnit.FEET} / ${groupEvent?.ascent_metres} ${DistanceUnit.METRES} was entered`
    : null;
}

export function parseWalkAscent(walk: ExtendedGroupEvent): WalkAscent {
  return {
    rawData: walk?.groupEvent?.ascent_feet || null,
    feet: {
      value: walkAscentFeet(walk),
      valueAsString: (walkAscentFeet(walk) || "").toString(),
      formatted: walkAscentFeetAsString(walk)
    },
    metres: {
      value: walkAscentMetres(walk),
      valueAsString: (walkAscentMetres(walk) || "").toString(),
      formatted: walkAscentMetresAsString(walk)
    },
    validationMessage: ascentValidationMessage(walk)
  };
}
