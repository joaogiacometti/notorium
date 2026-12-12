import type { ChatStatus } from "ai";
import type { LibraryHit } from "@/features/assistant/library-search-contract";
import type {
  AssistantFlashcardProposalPart,
  AssistantLibrarySearchPart,
  AssistantUIMessage,
} from "@/features/assistant/types";
import {
  getDocumentDetailHref,
  getFlashcardDetailHref,
} from "@/lib/navigation/detail-page-back-link";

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
 * The chat's flashcard proposals in a reply, shown while they arrive.
 * @example
 * readFlashcardProposalParts(message, replyInFlight).map(...);
 */
export function readFlashcardProposalParts(
  message: AssistantUIMessage,
  replyInFlight = false,
): AssistantFlashcardProposalPart[] {
  return message.parts.filter(
    (part, index): part is AssistantFlashcardProposalPart =>
      part.type === "tool-proposeFlashcards" &&
      isShownProposal(message, part, index, replyInFlight),
  );
}

/**
 * Whether the chat shows a proposal part. A failed call waits for the reply
 * to end, letting the model correct it, and hides once a later part answers
 * it. A call still arriving when its reply was stopped never completes.
 *
 * @example
 * isShownProposal(message, part, index, replyInFlight);
 */
export function isShownProposal(
  message: AssistantUIMessage,
  part: { state: string },
  index: number,
  replyInFlight: boolean,
): boolean {
  if (part.state === "input-streaming") return replyInFlight;
  return !(
    part.state === "output-error" &&
    (replyInFlight || isAnsweredLater(message, index))
  );
}

/**
 * Whether text or another tool call follows a message part, as when a reply
 * corrects a rejected tool call.
 *
 * @example
 * isAnsweredLater(message, 2);
 */
function isAnsweredLater(message: AssistantUIMessage, index: number): boolean {
  return message.parts
    .slice(index + 1)
    .some(
      (part) =>
        (part.type === "text" && part.text.trim() !== "") ||
        part.type.startsWith("tool-"),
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
