import expect from "expect";
import { describe, it } from "mocha";
import { PageContentColumn, PageContentRow, PageContentType } from "../../../projects/ngx-ramblers/src/app/models/content-text.model";
import { htmlToMarkdown } from "../migration/turndown-service-factory";
import { withoutEmptyRows } from "./registration-content";
import { withYoutubeVideos } from "./registration-videos";

describe("importing YouTube links as inline videos", () => {
  const first = "https://www.youtube.com/watch?v=AAAAAAAAAA1";
  const second = "https://youtu.be/BBBBBBBBBB2";
  const text = (contentText: string, column: Partial<PageContentColumn> = {}): PageContentRow => ({type: PageContentType.TEXT, maxColumns: 1, showSwiper: false, columns: [{columns: 12, contentText, ...column}]});
  const summary = (rows: PageContentRow[]) => rows.map(row => row.columns.map(column => column.youtubeId ? `video:${column.youtubeId}:${column.contentText || ""}` : column.contentText));

  it("puts videos side by side where their links were, with the link text as the caption", () => {
    const rows = withYoutubeVideos([text(`# Films\n\nYou can view the films here: [Hill walk - YouTube](${first}) [River walk - YouTube](${second}) Pictures below from Alex Reed.\n\nMore news.`)]);
    expect(summary(rows)).toEqual([
      ["# Films\n\nYou can view the films here:"],
      ["video:AAAAAAAAAA1:Hill walk", "video:BBBBBBBBBB2:River walk"],
      ["Pictures below from Alex Reed.\n\nMore news."]
    ]);
    expect(rows[1].columns.map(column => column.columns)).toEqual([6, 6]);
  });

  it("keeps a sentence whole and puts the video after it when the link is part of the sentence", () => {
    const sentence = `Watch [our film](${first}) before you lead a walk.`;
    expect(summary(withYoutubeVideos([text(sentence)]))).toEqual([[sentence], ["video:AAAAAAAAAA1:our film"]]);
  });

  it("recognises a bare address and does not show it as a caption", () => {
    expect(summary(withYoutubeVideos([text(`Our film:\n\n${second}`)]))).toEqual([["Our film:"], ["video:BBBBBBBBBB2:"]]);
  });

  it("leaves YouTube channel links and other rows alone", () => {
    const rows = [text("See [our channel](https://www.youtube.com/@hillsidewalkers).")];
    expect(withYoutubeVideos(rows)).toEqual(rows);
  });

  it("keeps videos inside the column they belong to on a row with several columns", () => {
    const row = {...text("One"), maxColumns: 2, columns: [{columns: 6, contentText: "One"}, {columns: 6, contentText: `[Hill walk](${first})`}]};
    const columns = withYoutubeVideos([row])[0].columns;
    expect(columns[0].contentText).toBe("One");
    expect(columns[1].rows[0].columns[0].youtubeId).toBe("AAAAAAAAAA1");
  });

  it("turns a video already embedded on the old page into one on the new page", () => {
    const markdown = htmlToMarkdown(`<p>Our film</p><iframe src="https://www.youtube.com/embed/AAAAAAAAAA1?rel=0"></iframe>`);
    expect(summary(withYoutubeVideos([text(markdown)]))).toEqual([["Our film"], ["video:AAAAAAAAAA1:"]]);
  });

  it("puts two videos side by side when only a short note separates them, keeping the note with the first", () => {
    const rows = withYoutubeVideos([text(`Tips\n\n[Hill walk](${first})\n\nCheck for closures first.\n\n[River walk](${second})\n\nMore.`)]);
    expect(summary(rows)).toEqual([["Tips"], ["video:AAAAAAAAAA1:Hill walk\n\nCheck for closures first.", "video:BBBBBBBBBB2:River walk"], ["More."]]);
    expect(rows[1].columns.map(column => column.columns)).toEqual([6, 6]);
  });

  it("does not treat a video without a caption as an empty row", () => {
    expect(withoutEmptyRows(withYoutubeVideos([text(second)]))).toHaveLength(1);
  });
});
