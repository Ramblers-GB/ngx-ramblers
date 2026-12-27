import { isString } from "es-toolkit/compat";
import { AreaGroup } from "../models/system.model";
import { ANNUAL_REVIEW_NO_GROUP, AnnualReviewChapter, AnnualReviewSection } from "../models/annual-review.model";

function comparableName(name: string): string {
  return (name || "").toLowerCase()
    .replace(/&/g, "and")
    .replace(/\([^)]*\)/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+(walking\s+)?group\s*$/, "")
    .trim();
}

export function groupForSection(section: Pick<AnnualReviewSection, "title" | "chapter" | "groupCode">, groups: AreaGroup[]): AreaGroup | null {
  if (section.groupCode === ANNUAL_REVIEW_NO_GROUP) {
    return null;
  } else if (isString(section.groupCode) && section.groupCode) {
    return groups.find(group => group.groupCode === section.groupCode) || null;
  } else if (section.chapter === AnnualReviewChapter.GROUPS) {
    const title = ` ${comparableName(section.title)} `;
    const matches = groups.filter(group => comparableName(group.name) && title.startsWith(` ${comparableName(group.name)} `));
    return [...matches].sort((first, second) => comparableName(second.name).length - comparableName(first.name).length)[0] || null;
  } else {
    return null;
  }
}
