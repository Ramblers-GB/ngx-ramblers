import { AnswersQuestions, PerformsActivities, Task, UsesAbilities } from "@serenity-js/core";
import { UploadedWalkRow } from "../../../../../models/walk-upload-metadata";
import { pluraliseWithCount } from "../../../../../shared/string-utils";
import { RamblersWalkSummary } from "../../../../models/ramblers-walk-summary";
import { RamblersWalkSummaries } from "../../../questions/ramblers/ramblers-walks-summaries";
import { WalksPageElements } from "../../../ui/ramblers/walks-page-elements";
import { ClickWhenReady } from "../../common/click-when-ready";
import { NavigateWithDomLoaded } from "../../common/navigate-with-dom-loaded";
import { WaitFor } from "../common/wait-for";
import { SelectWalks } from "./select-walks";
import { createdWalks, rowsNotPublished, sameLocalWalk, WALK_LOOKUP_ATTEMPTS, walksListUrlFor, walksToPublish } from "./upload-job-walks";
import { WalksListedBeforeUpload } from "./walks-listed-before-upload";
import { WalksListReady } from "./walks-list-ready";
import { WalkUploadFailures } from "./walk-upload-failures";

export class PublishUploadedWalks extends Task {

  constructor(private uploadedRows: UploadedWalkRow[], private listedBefore: WalksListedBeforeUpload, private failures: WalkUploadFailures) {
    super(`#actor publishes the ${pluraliseWithCount(uploadedRows.length, "walk")} this upload created`);
  }

  async performAs(actor: PerformsActivities & UsesAbilities & AnswersQuestions): Promise<void> {
    const displayedWalks = await this.walksOnceListed(actor, WALK_LOOKUP_ATTEMPTS);
    const failedBefore = this.failures.all();
    const created = createdWalks(displayedWalks, this.uploadedRows, this.listedBefore.walkIds(), true);
    const publishable = walksToPublish(created, this.uploadedRows, failedBefore);
    this.uploadedRows
      .filter((row, index) => !created[index] && !failedBefore.some(failure => sameLocalWalk(row, failure)))
      .forEach(row => this.failures.add(row, "This walk could not be found in Walks Manager after it was uploaded, so it was not published"));
    if (publishable.length > 0) {
      try {
        await actor.attemptsTo(
          SelectWalks.createdBy(this.uploadedRows, this.listedBefore.walkIds(), failedBefore),
          ClickWhenReady.on(WalksPageElements.publishSelected),
          WaitFor.successAlertToEventuallyContain("been published"));
      } catch (error) {
        const afterwards = await this.listedWalks(actor);
        rowsNotPublished(afterwards, created.map(walk => publishable.includes(walk) ? walk : null), this.uploadedRows)
          .forEach(row => this.failures.add(row, `This walk could not be published: ${(error as Error).message}`));
      }
    }
  }

  private async listedWalks(actor: PerformsActivities & UsesAbilities & AnswersQuestions): Promise<RamblersWalkSummary[]> {
    await actor.attemptsTo(
      NavigateWithDomLoaded.reloading(walksListUrlFor(this.uploadedRows.map(row => row.date))),
      WalksListReady.now());
    return actor.answer(RamblersWalkSummaries.displayed());
  }

  private async walksOnceListed(actor: PerformsActivities & UsesAbilities & AnswersQuestions, attemptsLeft: number): Promise<RamblersWalkSummary[]> {
    const displayedWalks = await this.listedWalks(actor);
    return attemptsLeft > 1 && createdWalks(displayedWalks, this.uploadedRows, this.listedBefore.walkIds(), false).includes(null)
      ? this.walksOnceListed(actor, attemptsLeft - 1)
      : displayedWalks;
  }
}
