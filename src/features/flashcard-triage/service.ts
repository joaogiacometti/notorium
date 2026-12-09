import "server-only";

import { type Tool, tool } from "ai";
import {
  type FlashcardTriageRequest,
  TRIAGE_DRAFT_TOOL_NAME,
  TRIAGE_TOOL_NAME,
  type TriageDraftRequest,
} from "@/features/flashcard-triage/contract";
import {
  resolveTriageDrafts,
  triageDraftsInputSchema,
} from "@/features/flashcard-triage/drafts";
import {
  formatTriageBatchForModel,
  formatTriageDraftForModel,
  TRIAGE_DRAFT_INSTRUCTIONS,
  TRIAGE_INSTRUCTIONS,
} from "@/features/flashcard-triage/prompts";
import {
  getFlashcardTriageBatchForUser,
  getTriageCardsForUser,
} from "@/features/flashcard-triage/queries";
import {
  resolveTriageReport,
  triageReportInputSchema,
} from "@/features/flashcard-triage/report";
import type { ResolvedAiSettings } from "@/lib/ai/config";
import { streamChatResponse } from "@/lib/ai/stream-chat";
import { acquireUserAiSettings } from "@/lib/ai/user-ai-access";
import { AI_LIMITS, LIMITS } from "@/lib/config/limits";
import { actionError } from "@/lib/server/server-action-errors";

/**
 * Stream one triage run over the given active cards. The
 * model's only answer is a `reportTriage` call; its server-side execution
 * resolves card refs into suggestions, which reach the client as the tool
 * output. It only judges: the cards that fix a suggestion are drafted by
 * `streamTriageDraftsForUser`, one call per suggestion. Nothing is written.
 *
 * @example
 * const result = await streamFlashcardTriageForUser({ userId, request });
 */
export async function streamFlashcardTriageForUser({
  userId,
  request,
  abortSignal,
}: {
  userId: string;
  request: Pick<FlashcardTriageRequest, "cardIds">;
  abortSignal?: AbortSignal;
}) {
  const batch = await getFlashcardTriageBatchForUser(userId, request.cardIds);
  if (batch.cards.length === 0) {
    return actionError("flashcards.triage.nothingToTriage");
  }

  return streamForcedToolCall({
    userId,
    // Judging a whole batch at once needs some thinking: without it, test
    // runs merged unrelated cards and archived well-written fundamentals.
    adjustSettings: (settings) =>
      settings.reasoningEffort === "none"
        ? { ...settings, reasoningEffort: "low" }
        : settings,
    logScope: "flashcards.triage",
    instructions: TRIAGE_INSTRUCTIONS,
    text: formatTriageBatchForModel(batch),
    maxOutputTokens: AI_LIMITS.flashcardTriageMaxOutputTokens,
    toolName: TRIAGE_TOOL_NAME,
    tool: tool({
      description:
        "Report the triage of the batch. Call once with every suggestion; an empty list keeps every card.",
      inputSchema: triageReportInputSchema,
      execute: async (input) => resolveTriageReport(input, batch),
    }),
    abortSignal,
  });
}

/**
 * Stream the drafted cards that fix one merge or rewrite suggestion, as the
 * output of the model's `draftCards` call. The cards are read again, so a
 * suggestion whose cards were archived or deleted since is refused. Nothing
 * is written: the user reviews the drafts and saves them through actions.
 *
 * @example
 * const result = await streamTriageDraftsForUser({ userId, suggestion });
 */
export async function streamTriageDraftsForUser({
  userId,
  suggestion,
  abortSignal,
}: {
  userId: string;
  suggestion: TriageDraftRequest["suggestion"];
  abortSignal?: AbortSignal;
}) {
  const cards = await getTriageCardsForUser(userId, suggestion.cardIds);
  if (cards.length !== suggestion.cardIds.length) {
    return actionError("flashcards.triage.cardsChanged");
  }

  return streamForcedToolCall({
    userId,
    logScope: "flashcards.triageDraft",
    instructions: TRIAGE_DRAFT_INSTRUCTIONS,
    text: formatTriageDraftForModel(suggestion, cards),
    maxOutputTokens: AI_LIMITS.flashcardTriageDraftMaxOutputTokens,
    toolName: TRIAGE_DRAFT_TOOL_NAME,
    tool: tool({
      description:
        "Report the drafted cards that carry out the suggestion. Call once with every card.",
      inputSchema: triageDraftsInputSchema,
      execute: async (input) => resolveTriageDrafts(input, suggestion.kind),
    }),
    abortSignal,
  });
}

// One model call on the user's daily assistant budget whose only answer is
// a call to `toolName`; the tool's server-side output is the result.
async function streamForcedToolCall({
  userId,
  adjustSettings = (settings) => settings,
  logScope,
  instructions,
  text,
  maxOutputTokens,
  toolName,
  tool,
  abortSignal,
}: {
  userId: string;
  adjustSettings?: (settings: ResolvedAiSettings) => ResolvedAiSettings;
  logScope: string;
  instructions: string;
  text: string;
  maxOutputTokens: number;
  toolName: string;
  tool: Tool;
  abortSignal?: AbortSignal;
}) {
  const access = await acquireUserAiSettings(userId, {
    prefix: LIMITS.aiAssistantRateLimitPrefix,
    limit: LIMITS.aiAssistantRateLimitPerDay,
  });
  if (!access.granted) {
    return actionError("limits.aiAssistantPerDay");
  }

  const response = await streamChatResponse({
    settings: adjustSettings(access.settings),
    logScope,
    instructions,
    messages: [{ id: toolName, role: "user", parts: [{ type: "text", text }] }],
    maxOutputTokens,
    tools: { [toolName]: tool },
    toolChoice: { type: "tool", toolName },
    stopAfterTools: [toolName],
    abortSignal,
  });
  return { success: true as const, response };
}
