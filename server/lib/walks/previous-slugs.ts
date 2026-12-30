import { has, isEqual } from "es-toolkit/compat";
import { ExtendedGroupEvent } from "../../../projects/ngx-ramblers/src/app/models/group-event.model";
import { EventField, GroupEventField } from "../../../projects/ngx-ramblers/src/app/models/walk.model";
import { SetUnSetDocument } from "../../../projects/ngx-ramblers/src/app/models/mongo.model";
import { previousSlugsAfterChange } from "../../../projects/ngx-ramblers/src/app/functions/walks/event-slug";

export async function recordPreviousSlugs(update: SetUnSetDocument, savedEvent: () => Promise<ExtendedGroupEvent>): Promise<void> {
  const setUpdates = update?.$set as Record<string, any>;
  const unsetUpdates = update?.$unset as Record<string, any>;
  if (setUpdates) {
    delete setUpdates[EventField.PREVIOUS_SLUGS];
  }
  if (unsetUpdates) {
    delete unsetUpdates[EventField.PREVIOUS_SLUGS];
  }
  const url = setUpdates?.[GroupEventField.URL] || null;
  if (setUpdates && (url || has(unsetUpdates, [GroupEventField.URL]))) {
    const event = await savedEvent();
    const previousSlugs = previousSlugsAfterChange(event, url);
    if (event && !isEqual(previousSlugs, event.fields?.previousSlugs || [])) {
      setUpdates[EventField.PREVIOUS_SLUGS] = previousSlugs;
    }
  }
}
