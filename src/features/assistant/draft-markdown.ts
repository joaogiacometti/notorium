import type { JSONContent } from "@tiptap/core";
import type {
  FlashcardDraft,
  NativeFlashcardDraft,
} from "@/features/assistant/edit-contract";
import type { RichTextDocument } from "@/lib/editor/document";
import { documentToMarkdown } from "@/lib/editor/document-markdown";

/** Hide image locations while retaining the draft's rich-text structure.
 * @example prepareDraftForAssistant(draft).front;
 */
export function prepareDraftForAssistant(
  draft: NativeFlashcardDraft,
): FlashcardDraft {
  return {
    ...draft,
    front: draftMarkdownForAssistant(draft.front),
    back: draftMarkdownForAssistant(draft.back),
  };
}

/** Model-visible Markdown, the same format the model writes back; images
 * become `{{IMAGE_n}}` placeholders so their locations never reach the model.
 * @example draftMarkdownForAssistant(document); // "**Why?**\n\n{{IMAGE_0}}"
 */
export function draftMarkdownForAssistant(value: RichTextDocument): string {
  let image = 0;
  function redact(node: JSONContent): JSONContent {
    if (node.type === "image")
      return {
        type: "paragraph",
        content: [{ type: "text", text: `{{IMAGE_${image++}}}` }],
      };
    return node.content ? { ...node, content: node.content.map(redact) } : node;
  }
  // Placeholders are copied verbatim, so they stay free of Markdown escapes.
  return documentToMarkdown({
    ...value,
    content: value.content.map(redact),
  }).replaceAll(/\{\{IMAGE\\_(\d+)\}\}/g, "{{IMAGE_$1}}");
}
