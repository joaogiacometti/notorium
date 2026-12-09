import {
  type FlashcardTriageResult,
  TRIAGE_TOOL_NAME,
} from "@/features/flashcard-triage/contract";
import { readAssistantIntentReply } from "@/lib/read-api/assistant-intent";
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
  const { reply } = await readAssistantIntentReply({
    intent: "triage-flashcards",
    cardIds,
  });
  const report = reply?.parts.find(
    (part) =>
      part.type === `tool-${TRIAGE_TOOL_NAME}` &&
      part.state === "output-available",
  );
  if (!report || !("output" in report)) {
    throw new Error(
      JSON.stringify(actionError("flashcards.triage.unavailable")),
    );
  }
  return report.output as FlashcardTriageResult;
}
