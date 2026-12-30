import { chunk, isString } from "es-toolkit/compat";
import { PageContentColumn, PageContentRow, PageContentType } from "../../../projects/ngx-ramblers/src/app/models/content-text.model";
import { AccessLevel } from "../../../projects/ngx-ramblers/src/app/models/member-resource.model";
import { YoutubeLink } from "../../../projects/ngx-ramblers/src/app/models/youtube.model";
import { youtubeVideoId } from "../../../projects/ngx-ramblers/src/app/functions/youtube";

const VIDEO_LINK = /(?<!!)\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)|<?(https?:\/\/[^\s<>)\]]+)>?/g;
const UNHELPFUL_LABEL = /^(youtube( video)?|video|here|click here|watch|watch here|link)$/i;
const VIDEOS_PER_ROW = 2;
const FULL_WIDTH = 12;
const LONGEST_TEXT_BETWEEN_VIDEOS = 300;

function youtubeLinks(text: string): YoutubeLink[] {
  return [...text.matchAll(VIDEO_LINK)]
    .map(match => ({match, address: match[2] || match[3]}))
    .filter(item => /youtu\.?be/i.test(item.address) && youtubeVideoId(item.address))
    .map(({match, address}) => ({
      videoId: youtubeVideoId(address),
      title: videoTitle(match[1] || ""),
      start: match.index,
      end: match.index + match[0].length
    }));
}

function videoTitle(label: string): string {
  const title = label.replace(/[*_`]/g, "").replace(/\s+[-–|]\s+YouTube$/i, "").trim();
  return UNHELPFUL_LABEL.test(title) || /^https?:/i.test(title) ? "" : title;
}

function videoRows(links: YoutubeLink[]): PageContentRow[] {
  const videos = links.filter((link, index) => links.findIndex(other => other.videoId === link.videoId) === index);
  return chunk(videos, VIDEOS_PER_ROW).map(group => ({
    type: PageContentType.TEXT, maxColumns: group.length, showSwiper: false,
    columns: group.map(video => ({
      columns: FULL_WIDTH / group.length, accessLevel: AccessLevel.PUBLIC, youtubeId: video.videoId,
      ...(video.title ? {alt: video.title, contentText: video.title, showTextAfterImage: true} : {})
    }))
  }));
}

function textRow(contentText: string): PageContentRow {
  return {type: PageContentType.TEXT, maxColumns: 1, showSwiper: false, columns: [{columns: FULL_WIDTH, accessLevel: AccessLevel.PUBLIC, contentText}]};
}

function linksStandAlone(paragraph: string, links: YoutubeLink[]): boolean {
  const between = links.slice(1).map((link, index) => paragraph.slice(links[index].end, link.start));
  const after = paragraph.slice(links[links.length - 1].end).trim();
  return between.every(text => /^[\s,;|*•-]*(and|&)?[\s*•-]*$/i.test(text)) && (!after || /^[.*]*\s*([A-Z"“‘(#]|$)/.test(after));
}

function paragraphRows(paragraph: string): (string | PageContentRow)[] {
  const links = youtubeLinks(paragraph);
  if (!links.length) {
    return [paragraph];
  } else if (linksStandAlone(paragraph, links)) {
    const before = paragraph.slice(0, links[0].start).replace(/[\s*•-]+$/, "").trim();
    const after = paragraph.slice(links[links.length - 1].end).replace(/^[\s.*]+/, "").trim();
    return [...(before ? [before] : []), ...videoRows(links), ...(after ? [after] : [])];
  } else {
    return [paragraph, ...videoRows(links)];
  }
}

function rowsFromText(contentText: string): PageContentRow[] {
  return contentText.split(/\n{2,}/).flatMap(paragraphRows).reduce((groups, part) => {
    const previous = groups[groups.length - 1];
    if (!isString(part)) {
      return [...groups, part];
    } else if (isString(previous)) {
      return [...groups.slice(0, -1), `${previous}\n\n${part}`];
    } else {
      return [...groups, part];
    }
  }, [] as (string | PageContentRow)[]).map(part => isString(part) ? textRow(part) : part);
}

function columnWithVideos(column: PageContentColumn): PageContentColumn {
  if (column.rows?.length) {
    return {...column, rows: withYoutubeVideos(column.rows)};
  } else if (!column.imageSource && !column.youtubeId && youtubeLinks(column.contentText || "").length) {
    return {...column, contentText: null, rows: rowsFromText(column.contentText)};
  } else {
    return column;
  }
}

function onlyVideo(row: PageContentRow): PageContentColumn | null {
  return row?.type === PageContentType.TEXT && row.columns?.length === 1 && row.columns[0].youtubeId ? row.columns[0] : null;
}

function shortText(row: PageContentRow): string | null {
  const column = row?.type === PageContentType.TEXT && row.columns?.length === 1 ? row.columns[0] : null;
  const text = column && !column.imageSource && !column.youtubeId && !column.rows?.length ? (column.contentText || "").trim() : "";
  return text && text.length <= LONGEST_TEXT_BETWEEN_VIDEOS && !/^#/m.test(text) ? text : null;
}

function videosSideBySide(rows: PageContentRow[]): PageContentRow[] {
  return rows.reduce((placed, row) => {
    const second = onlyVideo(row);
    const between = shortText(placed[placed.length - 1]);
    const first = onlyVideo(placed[placed.length - (between ? 2 : 1)]);
    if (second && first) {
      const caption = [first.contentText, between].filter(Boolean).join("\n\n");
      const columns = [{...first, ...(caption ? {contentText: caption, showTextAfterImage: true} : {})}, second].map(column => ({...column, columns: FULL_WIDTH / VIDEOS_PER_ROW}));
      return [...placed.slice(0, between ? -2 : -1), {...row, maxColumns: VIDEOS_PER_ROW, columns}];
    } else {
      return [...placed, row];
    }
  }, [] as PageContentRow[]);
}

export function withYoutubeVideos(rows: PageContentRow[]): PageContentRow[] {
  return videosSideBySide((rows || []).flatMap(row => {
    if (row.type !== PageContentType.TEXT) {
      return [row];
    } else {
      const columns = (row.columns || []).map(columnWithVideos);
      const imageCaptionLinks = (row.columns || []).filter(column => column.imageSource && !column.rows?.length).flatMap(column => youtubeLinks(column.contentText || ""));
      const onlyColumnSplit = columns.length === 1 && columns[0].rows?.length && !row.columns[0].rows?.length;
      return [...(onlyColumnSplit ? columns[0].rows : [{...row, columns}]), ...(imageCaptionLinks.length ? videoRows(imageCaptionLinks) : [])];
    }
  }));
}
