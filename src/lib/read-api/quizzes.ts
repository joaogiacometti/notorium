import type { QuizSourceNote } from "@/features/quizzes/types";
import { fetchReadApi } from "@/lib/read-api/read-api-client";

/**
 * The notes in a folder's subtree a quiz can be generated from.
 *
 * @example
 * const notes = await fetchQuizSourceNotes(folderId);
 */
export function fetchQuizSourceNotes(
  folderId: string,
): Promise<QuizSourceNote[]> {
  return fetchReadApi<QuizSourceNote[]>(
    `/api/folders/${encodeURIComponent(folderId)}/quiz-sources`,
  );
}
