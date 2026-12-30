import { Question } from "@serenity-js/core";
import { BrowseTheWeb } from "@serenity-js/web";
import { WalksPageElements } from "../../ui/ramblers/walks-page-elements";

const PAGE_LOADED = "complete";

export function listSettled(walksListed: number, documentState: string): boolean {
  return walksListed > 0 || documentState === PAGE_LOADED;
}

export const walksListSettled = (): Question<Promise<boolean>> =>
  Question.about("whether the walks list has loaded, with or without walks", async actor => {
    const page = await BrowseTheWeb.as(actor).currentPage();
    const documentState: string = await page.executeScript(() => document.readyState);
    const walksListed: number = await actor.answer(WalksPageElements.walkListTableRows.count());
    return listSettled(walksListed, documentState);
  });
