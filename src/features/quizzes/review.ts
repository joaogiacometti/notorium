import "server-only";

import { generateText, tool } from "ai";
import { z } from "zod";
import type { QuizQuestion } from "@/features/quizzes/contract";
import {
  formatQuizReviewForModel,
  QUIZ_REVIEW_INSTRUCTIONS,
  QUIZ_REVIEW_TOOL_NAME,
  type QuizMaterialItem,
} from "@/features/quizzes/prompts";
import type { ResolvedAiSettings } from "@/lib/ai/config";
import { getAiModel } from "@/lib/ai/provider";
import { withThinking } from "@/lib/ai/thinking";
import { AI_LIMITS } from "@/lib/config/limits";
import { logServerFailure } from "@/lib/server/log-failure";

const reviewSchema = z.object({
  reviews: z.array(
    z.object({
      question: z.number().int().describe("The question's number."),
      answer: z
        .string()
        .describe(
          "Your own brief answer, worked out from the stem before comparing with any key.",
        ),
      chosenOption: z
        .number()
        .int()
        .optional()
        .describe(
          "multiple_choice only: the `option` value of the option your answer matches.",
        ),
      problems: z
        .array(z.string())
        .describe(
          "Problems that would mislead, unfairly grade, or make a question trivially guessable, one sentence each saying what to fix; empty when the question is sound.",
        ),
    }),
  ),
});

/**
 * Checks a generated quiz (or a subset of repaired questions) with a second
 * model call that answers each question before seeing its key, so a wrong
 * key, weak word-flip distractors, an unanswerable stem, or a rubric mismatch
 * is caught before saving. Returns problems by 0-based index into `questions`;
 * a review that fails or times out returns an empty map so already-valid items
 * are not lost.
 *
 * @example const problems = await reviewQuiz(settings, material, questions, signal);
 */
export async function reviewQuiz(
  settings: ResolvedAiSettings,
  material: readonly QuizMaterialItem[],
  questions: readonly QuizQuestion[],
  abortSignal: AbortSignal,
): Promise<Map<number, string[]>> {
  const problems = new Map<number, string[]>();
  if (questions.length === 0 || abortSignal.aborted) return problems;
  try {
    await generateText({
      // Solving the questions, math included, needs thinking.
      model: getAiModel(withThinking(settings, "medium")),
      instructions: QUIZ_REVIEW_INSTRUCTIONS,
      prompt: formatQuizReviewForModel(material, questions),
      maxOutputTokens: AI_LIMITS.quizReviewMaxOutputTokens,
      abortSignal: AbortSignal.any([
        abortSignal,
        AbortSignal.timeout(AI_LIMITS.quizReviewTimeoutMs),
      ]),
      tools: {
        [QUIZ_REVIEW_TOOL_NAME]: tool({
          description: "Submit one review per question.",
          inputSchema: reviewSchema,
          execute: async ({ reviews }) => {
            for (const review of reviews) {
              const index = review.question - 1;
              const question = questions[index];
              if (!question) continue;
              const found = [
                ...keyMismatch(question, review),
                ...review.problems.map((problem) => problem.trim()),
              ].filter(Boolean);
              if (found.length > 0) problems.set(index, found);
            }
            return "Recorded.";
          },
        }),
      },
      toolChoice: { type: "tool", toolName: QUIZ_REVIEW_TOOL_NAME },
    });
  } catch (error) {
    logServerFailure("ai_task_failed", "quizzes.review", error);
    return new Map();
  }
  return problems;
}

// The reviewer never sees a multiple-choice key, so picking another option
// is independent evidence the key, or the options, are wrong.
function keyMismatch(
  question: QuizQuestion,
  review: { answer: string; chosenOption?: number },
): string[] {
  if (
    question.type !== "multiple_choice" ||
    review.chosenOption === undefined ||
    review.chosenOption === question.correctIndex
  ) {
    return [];
  }
  const chosen = question.options[review.chosenOption];
  return [
    `Answering on its own, a reviewer chose ${chosen === undefined ? `option ${review.chosenOption}` : `"${chosen}"`} rather than the keyed "${question.options[question.correctIndex]}", reasoning: ${review.answer.trim()} Recheck the key and options.`,
  ];
}
