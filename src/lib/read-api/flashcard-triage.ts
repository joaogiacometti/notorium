import {
  type FixSuggestion,
  type FlashcardTriageResult,
  suggestionCards,
  TRIAGE_DRAFT_TOOL_NAME,
  TRIAGE_TOOL_NAME,
  type TriageDraft,
  type TriageDraftRequest,
  type TriageDraftResult,
} from "@/features/flashcard-triage/contract";
import { readAssistantToolOutput } from "@/lib/read-api/assistant-intent";
import { actionError } from "@/lib/server/server-action-errors";

/**
 * Triage the given cards through the shared AI streaming endpoint. The result
 * arrives as the output of the server-run report tool. Failures throw the
 * route's error body, for `readAssistantErrorMessage`.
 *
 * @example
 * const result = await fetchFlashcardTriage(cardIds);
 */
export async function fetchFlashcardTriage(
  cardIds: string[],
): Promise<FlashcardTriageResult> {
  const output = await readAssistantToolOutput(
    { intent: "triage-flashcards", cardIds },
    TRIAGE_TOOL_NAME,
  );
  if (!output) {
    throw new Error(
      JSON.stringify(actionError("flashcards.triage.unavailable")),
    );
  }
  return output as FlashcardTriageResult;
}

/**
 * Draft the cards that fix a merge or rewrite suggestion, through the shared
 * AI streaming endpoint. Aborting `signal` stops the model call. Failures
 * throw the route's error body, for `readAssistantErrorMessage`.
 *
 * @example
 * const drafts = await fetchTriageDrafts(suggestion, controller.signal);
 */
export async function fetchTriageDrafts(
  suggestion: FixSuggestion,
  signal?: AbortSignal,
): Promise<TriageDraft[]> {
  const request: TriageDraftRequest = {
    intent: "draft-triage-fix",
    suggestion:
      suggestion.kind === "merge"
        ? {
            kind: "merge",
            cardIds: suggestionCards(suggestion).map((card) => card.id),
            reason: suggestion.reason,
          }
        : {
            kind: "rewrite",
            cardIds: [suggestion.card.id],
            concept: suggestion.concept,
            reason: suggestion.reason,
          },
  };
  const output = (await readAssistantToolOutput(
    request,
    TRIAGE_DRAFT_TOOL_NAME,
    signal,
  )) as TriageDraftResult | undefined;
  if (!output || output.drafts.length === 0) {
    throw new Error(
      JSON.stringify(actionError("flashcards.triage.draftUnavailable")),
    );
  }
  return output.drafts;
}
