import { AnswersQuestions, PerformsActivities, Task, UsesAbilities } from "@serenity-js/core";
import { RamblersWalkSummary } from "../../../../models/ramblers-walk-summary";
import { WalkRequestParameters } from "../../../../models/walk-request-parameters";
import { namesExistingWalks } from "./upload-job-walks";
import { RamblersWalkSummaries } from "../../../questions/ramblers/ramblers-walks-summaries";

export class WalksListedBeforeUpload {
  private ids: string[] = [];

  walkIds(): string[] {
    return this.ids;
  }

  noted(job: WalkRequestParameters): Task {
    return new NoteListedWalks(walks => {
      if (walks.length === 0 && namesExistingWalks(job)) {
        throw new Error("Walks Manager listed no walks, although this upload replaces, cancels, reinstates or deletes some. Nothing was changed. If the last upload failed, wait an hour and try again");
      }
      this.ids = walks.map(walk => walk.walkId);
    });
  }
}

class NoteListedWalks extends Task {

  constructor(private note: (walks: RamblersWalkSummary[]) => void) {
    super("#actor notes the walks listed before the upload");
  }

  async performAs(actor: PerformsActivities & UsesAbilities & AnswersQuestions): Promise<void> {
    this.note(await actor.answer(RamblersWalkSummaries.displayed()));
  }
}
