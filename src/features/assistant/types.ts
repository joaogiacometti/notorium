import type { UIMessage } from "ai";
import type { AssistantTools } from "@/features/assistant/tools";

/**
 * Chat message shared by the assistant route and `useChat`: text plus typed
 * draft-edit proposal parts for user-confirmed changes, answer choices, and
 * library search parts.
 */
export type AssistantUIMessage = UIMessage<unknown, never, AssistantTools>;

/** A `searchLibrary` tool call as stored in an assistant message. */
export type AssistantLibrarySearchPart = Extract<
  AssistantUIMessage["parts"][number],
  { type: "tool-searchLibrary" }
>;
