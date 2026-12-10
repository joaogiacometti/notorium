import type { GenerateQuizResult } from "@/features/quizzes/types";
import type { GenerateQuizRequest } from "@/features/quizzes/validation";
import {
  actionError,
  toActionErrorResult,
} from "@/lib/server/server-action-errors";

/**
 * Generates and saves a quiz through its route. A dropped connection resolves
 * a generic error; the server still finishes and saves the quiz.
 *
 * @example
 * const result = await requestQuizGeneration({ folderId, noteIds, length: "medium" });
 */
export async function requestQuizGeneration(
  request: GenerateQuizRequest,
): Promise<GenerateQuizResult> {
  try {
    const response = await fetch("/api/quizzes/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request),
    });
    const body: unknown = await response.json().catch(() => null);
    return response.ok
      ? (body as GenerateQuizResult)
      : toActionErrorResult(body);
  } catch {
    return actionError("common.generic");
  }
}
