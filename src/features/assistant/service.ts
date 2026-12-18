import "server-only";

import type { ListFoldersOutput } from "@/features/assistant/folder-list-contract";
import type {
  LibrarySearchInput,
  LibrarySearchOutput,
} from "@/features/assistant/library-search-contract";
import { buildAssistantSystemPrompt } from "@/features/assistant/prompts";
import { assembleAssistantMessages } from "@/features/assistant/request-context";
import {
  buildAssistantTools,
  type LibrarySearchFunction,
  type ListFoldersFunction,
  selectAssistantActiveTools,
} from "@/features/assistant/tools";
import { ASSISTANT_READ_TOOLS } from "@/features/assistant/types";
import type { AssistantChatRequest } from "@/features/assistant/validation";
import { getFolderPathRowsForUser } from "@/features/folders/queries";
import { searchLibraryForUser } from "@/features/search/library-queries";
import { resolveAiSettings } from "@/lib/ai/config";
import { streamChatResponse } from "@/lib/ai/stream-chat";
import { AI_LIMITS } from "@/lib/config/limits";
import { logServerFailure } from "@/lib/server/log-failure";

type UserLibrarySearch = (
  userId: string,
  input: LibrarySearchInput,
) => Promise<LibrarySearchOutput>;
type UserFolderList = (userId: string) => Promise<ListFoldersOutput>;

async function listFolderPathsForUser(
  userId: string,
): Promise<ListFoldersOutput> {
  const folders = await getFolderPathRowsForUser(userId);
  return { paths: folders.map((folder) => folder.path) };
}

// One step for each read, one to answer, and one to correct an edit proposal
// the draft guards rejected (a valid proposal ends the reply, so that step runs
// only after a rejection). Keep tool definitions stable for history; completed
// one-shot actions are hidden.
const ASSISTANT_MAX_MODEL_STEPS = ASSISTANT_READ_TOOLS.length + 2;

interface StreamAssistantReplyForUserInput {
  userId: string;
  messages: AssistantChatRequest["messages"];
  /** `useChat` id; keeps the chat's turns on one provider's prompt cache. */
  chatId?: string;
  draft?: AssistantChatRequest["draft"];
  context?: AssistantChatRequest["context"];
  documentDraft?: AssistantChatRequest["documentDraft"];
  bypassLearning?: boolean;
  historyTruncated?: boolean;
  abortSignal?: AbortSignal;
  /** Injected by tests; defaults to the DB-backed library search. */
  searchLibrary?: UserLibrarySearch;
  /** Injected by tests; defaults to the DB-backed folder list. */
  listFolders?: UserFolderList;
}

/**
 * Stream one study-assistant reply for a user's chat.
 * The reply may propose new cards or edits to the
 * open draft, or search the user's library; it reads but writes nothing. Provider failures
 * throw before the stream starts; the route maps them to `assistant.unavailable`.
 *
 * @example
 * const { response } = await streamAssistantReplyForUser({ userId, messages });
 */
export async function streamAssistantReplyForUser({
  userId,
  messages,
  chatId,
  draft,
  context,
  documentDraft,
  bypassLearning,
  historyTruncated,
  abortSignal,
  searchLibrary = searchLibraryForUser,
  listFolders = listFolderPathsForUser,
}: StreamAssistantReplyForUserInput) {
  const response = await streamChatResponse({
    settings: resolveAiSettings(),
    logScope: "assistant.chat",
    instructions: buildAssistantSystemPrompt(),
    messages: assembleAssistantMessages({
      messages,
      draft,
      context,
      documentDraft,
      bypassLearning,
      historyTruncated,
    }),
    maxOutputTokens: AI_LIMITS.assistantMaxOutputTokens,
    tools: buildAssistantTools(
      {
        searchLibrary: bindLibrarySearchToUser(searchLibrary, userId),
        listFolders: bindFolderListToUser(listFolders, userId),
      },
      { draft, documentDraft, context, messages, bypassLearning },
    ),
    activeTools: selectAssistantActiveTools({
      draft,
      documentDraft,
      bypassLearning,
    }),
    maxModelSteps: ASSISTANT_MAX_MODEL_STEPS,
    stopAfterTools: ["showAnswerChoices"],
    // loadGuide stays callable: a reply that loaded one guide may need another
    // before its cards pass the guard, and a repeat load adds no text.
    singleUseTools: ["searchLibrary", "listFolders"],
    abortSignal,
    sessionId: chatId,
  });

  return { success: true as const, response };
}

// A failed search becomes the tool's error text, which the model and client
// see, so it carries a fixed message instead of the driver error.
function bindLibrarySearchToUser(
  search: UserLibrarySearch,
  userId: string,
): LibrarySearchFunction {
  return async (input) => {
    try {
      return await search(userId, input);
    } catch (error) {
      logServerFailure("ai_chat_failed", "assistant.searchLibrary", error);
      throw new Error("Library search is unavailable right now.");
    }
  };
}

function bindFolderListToUser(
  list: UserFolderList,
  userId: string,
): ListFoldersFunction {
  return async () => {
    try {
      return await list(userId);
    } catch (error) {
      logServerFailure("ai_chat_failed", "assistant.listFolders", error);
      throw new Error("Folders are unavailable right now.");
    }
  };
}
