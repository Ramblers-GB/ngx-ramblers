import { GroupEvent } from "../../models/group-event.model";
import { Metadata } from "../../models/ramblers-walks-manager.model";
import { sortBy } from "../arrays";

export function combinedFeatures(groupEvent: GroupEvent): Metadata[] {
  return [...(groupEvent?.facilities || []), ...(groupEvent?.transport || []), ...(groupEvent?.accessibility || [])].sort(sortBy("description"));
}
