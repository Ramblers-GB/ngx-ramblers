import { isEmpty } from "es-toolkit/compat";
import { GroupEvent } from "../../models/group-event.model";
import { WalkType } from "../../models/walk.model";
import { enumValueForKey } from "../enums";

export function circularWalk(groupEvent: Partial<GroupEvent> | null | undefined): boolean {
  return enumValueForKey(WalkType, groupEvent?.shape) === WalkType.CIRCULAR;
}

export function circularFinishDiffersFromStart(groupEvent: Partial<GroupEvent> | null | undefined): boolean {
  const finishPostcode = groupEvent?.end_location?.postcode;
  return circularWalk(groupEvent) && !isEmpty(finishPostcode) && finishPostcode !== groupEvent?.start_location?.postcode;
}

export function clearDifferentCircularFinish(groupEvent: Partial<GroupEvent> | null | undefined): void {
  if (circularFinishDiffersFromStart(groupEvent)) {
    groupEvent.end_location = null;
  }
}
