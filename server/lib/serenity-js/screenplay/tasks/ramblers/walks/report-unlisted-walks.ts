import { AnswersQuestions, PerformsActivities, Task, UsesAbilities } from "@serenity-js/core";
import { WalkUploadInfo } from "../../../../../models/walk-upload-metadata";
import { RamblersWalkSummary } from "../../../../models/ramblers-walk-summary";
import { RamblersWalkSummaries } from "../../../questions/ramblers/ramblers-walks-summaries";
import { RequestParameterExtractor } from "../common/request-parameter-extractor";
import { unlistedWalks } from "./upload-job-walks";
import { WalkUploadFailures } from "./walk-upload-failures";
import { WalksListReady } from "./walks-list-ready";

export class ReportUnlistedWalks extends Task {

  static toDelete(failures: WalkUploadFailures): Task {
    const {walkDeletions, existingWalks} = RequestParameterExtractor.extract();
    return new ReportUnlistedWalks("deleted", walkDeletions || [], existingWalks, failures, ". If it has already been deleted, there is nothing more to do");
  }

  static toCancel(failures: WalkUploadFailures): Task {
    const {walkCancellations, existingWalks} = RequestParameterExtractor.extract();
    return new ReportUnlistedWalks("cancelled", (walkCancellations || []).map(cancellation => cancellation.walkId), existingWalks, failures);
  }

  static toUncancel(failures: WalkUploadFailures): Task {
    const {walkUncancellations, existingWalks} = RequestParameterExtractor.extract();
    return new ReportUnlistedWalks("reinstated", walkUncancellations || [], existingWalks, failures);
  }

  constructor(private action: string, private walkIds: string[], private existingWalks: WalkUploadInfo[], private failures: WalkUploadFailures, private advice = "") {
    super(`#actor checks that every walk being ${action} is listed`);
  }

  async performAs(actor: PerformsActivities & UsesAbilities & AnswersQuestions): Promise<void> {
    if (this.walkIds.length > 0) {
      await actor.attemptsTo(WalksListReady.now());
      const displayedWalks: RamblersWalkSummary[] = await actor.answer(RamblersWalkSummaries.displayed());
      unlistedWalks(displayedWalks, this.walkIds, this.existingWalks)
        .forEach(walk => this.failures.add(walk, `This walk is not listed in Walks Manager, so it was not ${this.action}${this.advice}`));
    }
  }
}
