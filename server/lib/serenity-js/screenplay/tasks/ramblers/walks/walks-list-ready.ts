import { isPresent, isTrue } from "@serenity-js/assertions";
import { Task, Wait } from "@serenity-js/core";
import { DEFAULT_WAIT_TIMEOUT } from "../../../../config/serenity-timeouts";
import { walksListSettled } from "../../../questions/ramblers/walks-list-settled";
import { WalksPageElements } from "../../../ui/ramblers/walks-page-elements";

export class WalksListReady {

  static now(): Task {
    return Task.where("#actor waits for the walks list, which may be empty",
      Wait.upTo(DEFAULT_WAIT_TIMEOUT).until(WalksPageElements.createMenuDropdown, isPresent()),
      Wait.upTo(DEFAULT_WAIT_TIMEOUT).until(walksListSettled(), isTrue()));
  }
}
