import { AnswersQuestions, PerformsActivities, Task, UsesAbilities } from "@serenity-js/core";
import { RamblersWalkSummary } from "../../../../models/ramblers-walk-summary";
import { RamblersWalkSummaries } from "../../../questions/ramblers/ramblers-walks-summaries";
import { WalksPageElements } from "../../../ui/ramblers/walks-page-elements";
import { SelectCheckbox } from "../../common/select-checkbox";
import { DeselectAllWalks } from "./deselect-all-walks";

export class SelectDisplayedWalks extends Task {

  constructor(description: string, private choose: (displayedWalks: RamblersWalkSummary[]) => RamblersWalkSummary[]) {
    super(description);
  }

  async performAs(actor: PerformsActivities & UsesAbilities & AnswersQuestions): Promise<void> {
    const displayedWalks: RamblersWalkSummary[] = await actor.answer(RamblersWalkSummaries.displayed());
    return actor.attemptsTo(
      new DeselectAllWalks("#actor deselects all walks"),
      ...this.choose(displayedWalks).map(walk => SelectCheckbox.checked().from(WalksPageElements.checkboxSelector(walk.tableRow, walk.walkDate)))
    );
  }
}
