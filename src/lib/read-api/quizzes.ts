import type { QuizSources } from "@/features/quizzes/types";
import { fetchReadApi } from "@/lib/read-api/read-api-client";

/**
 * The notes and PDFs in a folder's subtree a quiz can be generated from.
 *
 * @example
 * const { notes, pdfs } = await fetchQuizSources(folderId);
 */
export function fetchQuizSources(folderId: string): Promise<QuizSources> {
  return fetchReadApi<QuizSources>(
    `/api/folders/${encodeURIComponent(folderId)}/quiz-sources`,
  );
}
