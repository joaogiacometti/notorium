import type { JSONContent } from "@tiptap/core";
import type { ChatStatus } from "ai";
import type {
  FlashcardDraft,
  NativeFlashcardDraft,
} from "@/features/assistant/edit-contract";
import type { LibraryHit } from "@/features/assistant/library-search-contract";
import type {
  AssistantLibrarySearchPart,
  AssistantUIMessage,
} from "@/features/assistant/types";
import type { RichTextDocument } from "@/lib/editor/document";
import { documentToMarkdown } from "@/lib/editor/document-markdown";
import {
  getDocumentDetailHref,
  getFlashcardDetailHref,
} from "@/lib/navigation/detail-page-back-link";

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

/** True while a reply is requested or streaming; sends and tool outputs wait.
 * @example isAssistantReplyInFlight(chat.status);
 */
export function isAssistantReplyInFlight(status: ChatStatus): boolean {
  return status === "submitted" || status === "streaming";
}

/** The `searchLibrary` calls in one chat message, in order.
 * @example readLibrarySearchParts(message).length;
 */
export function readLibrarySearchParts(
  message: AssistantUIMessage,
): AssistantLibrarySearchPart[] {
  return message.parts.filter(
    (part): part is AssistantLibrarySearchPart =>
      part.type === "tool-searchLibrary",
  );
}

/**
 * Detail page of a library search hit, built from its ids rather than a URL
 * the model or client could have written.
 *
 * @example
 * getLibraryHitHref({ kind: "note", id: "n1", folderId: "s1", ... }); // "/folders/s1/documents/notes/n1"
 */
export function getLibraryHitHref(hit: LibraryHit): string {
  return hit.kind === "flashcard"
    ? getFlashcardDetailHref(hit.id)
    : getDocumentDetailHref({ ...hit, kind: hit.kind });
}
