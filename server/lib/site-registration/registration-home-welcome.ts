import { PageContent, PageContentType } from "../../../projects/ngx-ramblers/src/app/models/content-text.model";

const HEADING = /^(#{1,6})[ \t]+(.+)$/;
const WELCOME_HEADING = /^#{1,6}[ \t]+[*_]*welcome\b/i;
const UNFINISHED_HEADING = /\b(a|and|at|for|from|in|of|the|to|with|within)$/i;

function headingLevel(block: string): number {
  return block.match(HEADING)?.[1].length || 0;
}

function withSplitHeadingJoined(blocks: string[]): string[] {
  const [first, second, ...rest] = blocks;
  return second && UNFINISHED_HEADING.test(first) && headingLevel(second) === headingLevel(first) ? [`${first} ${second.match(HEADING)[2]}`, ...rest] : blocks;
}

function asLesserHeadings(blocks: string[]): string[] {
  return blocks.map((block, index) => headingLevel(block) === 1 ? `${headingLevel(blocks[index - 1] || "") > 0 ? "###" : "##"} ${block.match(HEADING)[2]}` : block);
}

export function welcomeFirst(text: string): string {
  const blocks = (text || "").split(/\n\s*\n/).map(block => block.trim()).filter(Boolean);
  const start = blocks.findIndex(block => WELCOME_HEADING.test(block));
  if (start < 1) {
    return text;
  } else {
    const level = headingLevel(blocks[start]);
    const next = blocks.findIndex((block, index) => index > start && headingLevel(block) > 0 && headingLevel(block) <= level && headingLevel(blocks[index - 1]) === 0);
    const end = next === -1 ? blocks.length : next;
    return [...withSplitHeadingJoined(blocks.slice(start, end)), ...asLesserHeadings(blocks.slice(0, start)), ...blocks.slice(end)].join("\n\n");
  }
}

export function withWelcomeFirst(page: PageContent): PageContent {
  return {...page, rows: (page.rows || []).map(row => row.type === PageContentType.TEXT ? {
    ...row, columns: (row.columns || []).map(column => column.contentText ? {...column, contentText: welcomeFirst(column.contentText)} : column)
  } : row)};
}
