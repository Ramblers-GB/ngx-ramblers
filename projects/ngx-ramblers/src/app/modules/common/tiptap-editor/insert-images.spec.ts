import { afterEach, describe, expect, it } from "vitest";
import { Editor } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { SpacedImage } from "./spaced-image.extension";
import { insertImagesAndContinueBelow } from "./insert-images";

describe("insertImagesAndContinueBelow", () => {
  const editors: Editor[] = [];
  afterEach(() => editors.splice(0).forEach(editor => editor.destroy()));
  const image = (src: string) => ({type: "image", attrs: {src, alt: ""}});

  function typedAfterInserting(content: string, cursor: number, images: { type: string; attrs: { src: string; alt: string } }[]): string {
    const editor = new Editor({extensions: [StarterKit, SpacedImage.configure({inline: false})], content});
    editors.push(editor);
    editor.commands.setTextSelection(cursor);
    insertImagesAndContinueBelow(editor, images);
    editor.commands.insertContent("more");
    return editor.getHTML();
  }

  it("keeps typing below an image pasted on the empty line above a quoted reply", () => {
    const html = typedAfterInserting("<p>Reply</p><p></p><blockquote><p>Quoted</p></blockquote>", 8, [image("/one.png")]);
    expect(html).toBe(`<p>Reply</p><img src="/one.png" alt=""><p>more</p><blockquote><p>Quoted</p></blockquote><p></p>`);
  });

  it("keeps typing below an image pasted at the end of the line above a quoted reply", () => {
    const html = typedAfterInserting("<p>Reply</p><blockquote><p>Quoted</p></blockquote>", 6, [image("/one.png")]);
    expect(html).toBe(`<p>Reply</p><img src="/one.png" alt=""><p>more</p><blockquote><p>Quoted</p></blockquote><p></p>`);
  });

  it("keeps typing below the last of several pasted images", () => {
    const html = typedAfterInserting("<p></p><blockquote><p>Quoted</p></blockquote>", 1, [image("/one.png"), image("/two.png")]);
    expect(html).toBe(`<img src="/one.png" alt=""><img src="/two.png" alt=""><p>more</p><blockquote><p>Quoted</p></blockquote><p></p>`);
  });

  it("continues with the rest of a line when an image is pasted into the middle of it", () => {
    const html = typedAfterInserting("<p>Before after</p>", 8, [image("/one.png")]);
    expect(html).toBe(`<p>Before </p><img src="/one.png" alt=""><p>more</p><p>after</p>`);
  });
});
