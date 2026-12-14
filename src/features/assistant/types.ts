import type { UIMessage } from "ai";
import type { AssistantTools } from "@/features/assistant/tools";

/**
 * Chat message shared by the assistant route and `useChat`: text plus typed
 * card and draft-edit proposal parts for user-confirmed changes, answer
 * choices, and library search parts.
 */
export type AssistantUIMessage = UIMessage<unknown, never, AssistantTools>;

/**
 * Server-run reads: the model takes another step to answer from each result.
 */
export const ASSISTANT_READ_TOOLS = [
  "searchLibrary",
  "listFolders",
  "loadGuide",
] as const satisfies readonly (keyof AssistantTools)[];

/** A `proposeFlashcards` tool call as stored in an assistant message. */
export type AssistantFlashcardProposalPart = Extract<
  AssistantUIMessage["parts"][number],
  { type: "tool-proposeFlashcards" }
>;

/** A `searchLibrary` tool call as stored in an assistant message. */
export type AssistantLibrarySearchPart = Extract<
  AssistantUIMessage["parts"][number],
  { type: "tool-searchLibrary" }
>;
