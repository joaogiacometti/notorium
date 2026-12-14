import {
  QUIZ_GRADE_TOOL_NAME,
  type QuizGrade,
  type QuizGradeInput,
} from "@/features/quizzes/grading-contract";
import { readAssistantToolOutput } from "@/lib/read-api/assistant-intent";
import { actionError } from "@/lib/server/server-action-errors";

/**
 * Grade a written quiz answer through the shared AI streaming endpoint. The
 * grade arrives as the output of the server-run grading tool. Failures throw
 * the route's error body, for `readAssistantErrorMessage`.
 *
 * @example
 * const grade = await fetchQuizGrade({ quizId, questionId, answer, attempt: 1 });
 */
export async function fetchQuizGrade(
  request: QuizGradeInput,
  signal?: AbortSignal,
): Promise<QuizGrade> {
  const output = await readAssistantToolOutput(
    { intent: "grade-quiz-answer", ...request },
    QUIZ_GRADE_TOOL_NAME,
    signal,
  );
  if (!output) {
    throw new Error(JSON.stringify(actionError("quizzes.gradeUnavailable")));
  }
  return output as QuizGrade;
}
