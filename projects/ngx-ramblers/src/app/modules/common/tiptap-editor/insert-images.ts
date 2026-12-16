import { Editor, JSONContent } from "@tiptap/core";

export function insertImagesAndContinueBelow(editor: Editor, images: JSONContent[]): void {
  if (images.length > 0) {
    const start = editor.state.selection.from;
    editor.chain().focus().insertContent([...images, {type: "paragraph"}]).run();
    const firstImage = {pos: -1};
    editor.state.doc.descendants((node, pos) => {
      if (firstImage.pos < 0 && pos >= start - 1 && node.type.name === "image") {
        firstImage.pos = pos;
      }
      return firstImage.pos < 0;
    });
    if (firstImage.pos >= 0) {
      const resolved = editor.state.doc.resolve(firstImage.pos);
      const parent = resolved.parent;
      const index = resolved.index();
      const insertedCount = Math.min(images.length, parent.childCount - index);
      const afterImages = Array.from({length: insertedCount}, (_, offset) => parent.child(index + offset).nodeSize)
        .reduce((position, size) => position + size, firstImage.pos);
      const following = index + insertedCount < parent.childCount ? parent.child(index + insertedCount) : null;
      if (following?.isTextblock) {
        editor.commands.setTextSelection(afterImages + 1);
      }
    }
  }
}
