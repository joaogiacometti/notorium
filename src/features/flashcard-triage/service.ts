import "server-only";

import { tool } from "ai";
import {
  type FlashcardTriageRequest,
  TRIAGE_TOOL_NAME,
} from "@/features/flashcard-triage/contract";
import {
  formatTriageBatchForModel,
  TRIAGE_INSTRUCTIONS,
} from "@/features/flashcard-triage/prompts";
import { getFlashcardTriageBatchForUser } from "@/features/flashcard-triage/queries";
import {
  resolveTriageReport,
  triageReportInputSchema,
} from "@/features/flashcard-triage/report";
import { streamChatResponse } from "@/lib/ai/stream-chat";
import { acquireUserAiSettings } from "@/lib/ai/user-ai-access";
import { AI_LIMITS, LIMITS } from "@/lib/config/limits";
import { actionError } from "@/lib/server/server-action-errors";

/**
 * Stream one triage run over the given active cards. The
 * model's only answer is a `reportTriage` call; its server-side execution
 * resolves card refs into suggestions, which reach the client as the tool
 * output. Nothing is written: the user acts on suggestions through actions.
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

  const access = await acquireUserAiSettings(userId, {
    prefix: LIMITS.aiAssistantRateLimitPrefix,
    limit: LIMITS.aiAssistantRateLimitPerDay,
  });
  if (!access.granted) {
    return actionError("limits.aiAssistantPerDay");
  }

  const response = await streamChatResponse({
    // Judging a whole batch at once needs some thinking: without it, test
    // runs merged unrelated cards and archived well-written fundamentals.
    settings:
      access.settings.reasoningEffort === "none"
        ? { ...access.settings, reasoningEffort: "low" }
        : access.settings,
    logScope: "flashcards.triage",
    instructions: TRIAGE_INSTRUCTIONS,
    messages: [
      {
        id: "triage",
        role: "user",
        parts: [{ type: "text", text: formatTriageBatchForModel(batch) }],
      },
    ],
    maxOutputTokens: AI_LIMITS.flashcardTriageMaxOutputTokens,
    tools: {
      [TRIAGE_TOOL_NAME]: tool({
        description:
          "Report the triage of the batch. Call once with every suggestion; an empty list keeps every card.",
        inputSchema: triageReportInputSchema,
        execute: async (input) => resolveTriageReport(input, batch),
      }),
    },
    toolChoice: { type: "tool", toolName: TRIAGE_TOOL_NAME },
    stopAfterTools: [TRIAGE_TOOL_NAME],
    abortSignal,
  });
  return { success: true as const, response };
}
