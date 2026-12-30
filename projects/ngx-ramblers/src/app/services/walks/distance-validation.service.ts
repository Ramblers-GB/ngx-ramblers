import { Injectable } from "@angular/core";
import { WalkDistance } from "../../models/walk.model";
import { ExtendedGroupEvent } from "../../models/group-event.model";
import {
  convertKmToMiles,
  convertMilesToKm,
  parseWalkDistance,
  walkDistanceKilometres,
  walkDistanceKilometresAsString,
  walkDistanceMiles,
  walkDistanceMilesAsString
} from "../../functions/walks/walk-distance";

@Injectable({
  providedIn: "root"
})

export class DistanceValidationService {

  parse(extendedGroupEvent: ExtendedGroupEvent): WalkDistance {
    return parseWalkDistance(extendedGroupEvent);
  }

  convertMilesToKm(miles: number): number {
    return convertMilesToKm(miles);
  }

  convertKmToMiles(km: number): number {
    return convertKmToMiles(km);
  }

  distanceMiles(extendedGroupEvent: ExtendedGroupEvent): number {
    return walkDistanceMiles(extendedGroupEvent);
  }

  distanceKilometres(extendedGroupEvent: ExtendedGroupEvent): number {
    return walkDistanceKilometres(extendedGroupEvent);
  }

  walkDistances(extendedGroupEvent: ExtendedGroupEvent) {
    const miles = this.walkDistanceMilesAsString(extendedGroupEvent);
    const kilometres = this.walkDistanceKilometresAsString(extendedGroupEvent);
    const delimiter = miles && kilometres ? " / " : "";
    return `${miles}${delimiter}${kilometres}`.trim();
  }

  walkDistanceMilesAsString(walk: ExtendedGroupEvent) {
    return walkDistanceMilesAsString(walk);
  }

  walkDistanceKilometresAsString(walk: ExtendedGroupEvent) {
    return walkDistanceKilometresAsString(walk);
  }

}
