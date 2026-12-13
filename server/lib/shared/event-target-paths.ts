import { uniq } from "es-toolkit/compat";
import { ExtendedGroupEvent } from "../../../projects/ngx-ramblers/src/app/models/group-event.model";
import { RamblersEventType } from "../../../projects/ngx-ramblers/src/app/models/ramblers-walks-manager.model";
import { Organisation } from "../../../projects/ngx-ramblers/src/app/models/system.model";
import { extendedGroupEvent } from "../mongo/models/extended-group-event";
import { eventPathFor } from "./event-url";

export async function eventTargetPaths(group: Organisation): Promise<string[]> {
  const [socialEventUrls, walkUrls] = await Promise.all([
    extendedGroupEvent.distinct("groupEvent.url", {"groupEvent.item_type": RamblersEventType.GROUP_EVENT}),
    extendedGroupEvent.distinct("groupEvent.url", {"groupEvent.item_type": {$ne: RamblersEventType.GROUP_EVENT}})
  ]) as string[][];
  const pathsFor = (urls: string[], item_type: RamblersEventType) => urls
    .filter(Boolean)
    .map(url => eventPathFor({groupEvent: {url, item_type}} as ExtendedGroupEvent, group));
  return uniq([...pathsFor(walkUrls, RamblersEventType.GROUP_WALK), ...pathsFor(socialEventUrls, RamblersEventType.GROUP_EVENT)].filter(Boolean));
}
