import { ScheduledTaskId } from "../../../projects/ngx-ramblers/src/app/models/scheduled-task.model";
import { processRamblersPublishQueue } from "../ramblers/ramblers-publish-queue-processor";
import { ramblersPublishSettings } from "../ramblers/ramblers-publish-settings";
import { registerScheduledTask } from "./scheduled-task-registry";

export async function scheduleRamblersPublishQueue(): Promise<void> {
  const settings = await ramblersPublishSettings();
  await registerScheduledTask({
    id: ScheduledTaskId.RAMBLERS_PUBLISH_QUEUE,
    name: "Publish walks to Ramblers",
    description: "Uploads approved and changed walks that are waiting in the publish queue.",
    cronExpression: "* * * * *",
    enabled: settings.automatic,
    run: processRamblersPublishQueue
  });
}
