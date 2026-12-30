import { Injectable } from "@angular/core";
import { WalkAscent } from "../../models/walk.model";
import { ExtendedGroupEvent } from "../../models/group-event.model";
import {
  convertFeetToMetres,
  convertMetresToFeet,
  parseWalkAscent,
  walkAscentFeet,
  walkAscentFeetAsString,
  walkAscentMetres,
  walkAscentMetresAsString
} from "../../functions/walks/walk-ascent";

@Injectable({
  providedIn: "root"
})

export class AscentValidationService {

  parse(extendedGroupEvent: ExtendedGroupEvent): WalkAscent {
    return parseWalkAscent(extendedGroupEvent);
  }

  public walkAscentFeet(extendedGroupEvent: ExtendedGroupEvent): number {
    return walkAscentFeet(extendedGroupEvent);
  }

  public convertMetresToFeet(ascentMetres: number) {
    return convertMetresToFeet(ascentMetres);
  }

  public walkAscentMetres(extendedGroupEvent: ExtendedGroupEvent): number {
    return walkAscentMetres(extendedGroupEvent);
  }

  public convertFeetToMetres(ascentFeet: number) {
    return convertFeetToMetres(ascentFeet);
  }

  walkAscents(extendedGroupEvent: ExtendedGroupEvent) {
    return `${this.walkAscentFeetAsString(extendedGroupEvent)} / ${this.walkAscentMetresAsString(extendedGroupEvent)}`;
  }

  walkAscentFeetAsString(extendedGroupEvent: ExtendedGroupEvent) {
    return walkAscentFeetAsString(extendedGroupEvent);
  }

  walkAscentMetresAsString(extendedGroupEvent: ExtendedGroupEvent) {
    return walkAscentMetresAsString(extendedGroupEvent);
  }

}
