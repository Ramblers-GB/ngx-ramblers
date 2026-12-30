import { PerformsActivities, Task } from "@serenity-js/core";
import { RequestParameterExtractor } from "../common/request-parameter-extractor";
import { DeleteAllWalks } from "./delete-all-walks";
import { Delete } from "./delete-selected-walks";
import { SelectWalks } from "./select-walks";
import { WalksListReady } from "./walks-list-ready";

export class DeleteWalks {

  static all(): Task {
    return new DeleteAllWalks("Delete all walks");
  }

  static forUpload(): Task {
    return new DeleteWalksSelectedBy("#actor deletes only the walks this upload deletes or replaces", SelectWalks.toDeleteFor(RequestParameterExtractor.extract()));
  }

  static withIds(...walkIds: string[]): Task {
    return new DeleteWalksSelectedBy(`#actor deletes walks with ids ${walkIds.join(", ")}`, SelectWalks.withIds(...walkIds));
  }

}

export class DeleteWalksSelectedBy extends Task {

  constructor(description: string, private selection: Task) {
    super(description);
  }

  performAs(actor: PerformsActivities): Promise<void> {
    return actor.attemptsTo(
      WalksListReady.now(),
      this.selection,
      Delete.selectedWalks()
    );
  }

}
