import { isPresent } from "@serenity-js/assertions";
import { Check, PerformsActivities, Task } from "@serenity-js/core";
import { WalksPageElements } from "../../../ui/ramblers/walks-page-elements";
import { SelectCheckbox } from "../../common/select-checkbox";

export class DeselectAllWalks extends Task {

  performAs(actor: PerformsActivities): Promise<void> {
    return actor.attemptsTo(
      Check.whether(WalksPageElements.selectAll, isPresent())
        .andIfSo(SelectCheckbox.unchecked().from(WalksPageElements.selectAll)));
  }

}
