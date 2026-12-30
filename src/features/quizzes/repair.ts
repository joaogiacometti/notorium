import "server-only";

import { generateText, isStepCount, tool } from "ai";
import type {
  QuizDifficulty,
  QuizFormat,
  QuizQuestion,
} from "@/features/quizzes/contract";
import {
  modelRepairsSchema,
  parseModelRepairs,
  questionTypes,
} from "@/features/quizzes/model-schema";
import {
  formatQuizRepairForModel,
  QUIZ_REPAIR_INSTRUCTIONS,
  QUIZ_REPAIR_TOOL_NAME,
  type QuizMaterialItem,
} from "@/features/quizzes/prompts";
import type { ResolvedAiSettings } from "@/lib/ai/config";
import { getAiModel } from "@/lib/ai/provider";
import { withThinking } from "@/lib/ai/thinking";
import { AI_LIMITS } from "@/lib/config/limits";
import { logServerFailure } from "@/lib/server/log-failure";

const QUIZ_REPAIR_ATTEMPTS = 2;

/**
 * Rewrites or replaces only the questions flagged by `reviewQuiz`, leaving
 * sound questions untouched. Returns a map of 0-based question index to its
 * replacement, or an empty map if repair fails or times out.
 *
 * @example const replacements = await repairFlaggedQuestions(settings, { material, questions, problems, format }, signal);
 */
export async function repairFlaggedQuestions(
  settings: ResolvedAiSettings,
  {
    material,
    questions,
    problems,
    format,
    difficulty,
    focus,
  }: {
    material: readonly QuizMaterialItem[];
    questions: readonly QuizQuestion[];
    problems: ReadonlyMap<number, string[]>;
    format: QuizFormat;
    difficulty?: QuizDifficulty;
    focus?: string;
  },
  abortSignal: AbortSignal,
): Promise<Map<number, QuizQuestion>> {
  const keptStems = questions
    .filter((_, index) => !problems.has(index))
    .map((question) => question.prompt);
  const flagged = [...problems.entries()]
    .map(([index, found]) => {
      const question = questions[index];
      return question ? { number: index + 1, question, problems: found } : null;
    })
    .filter((entry) => entry !== null);
  if (flagged.length === 0 || abortSignal.aborted) return new Map();

  const expectedNumbers = new Set(flagged.map((entry) => entry.number));
  let accepted: Map<number, QuizQuestion> | null = null;
  try {
    await generateText({
      model: getAiModel(withThinking(settings, "medium")),
      instructions: QUIZ_REPAIR_INSTRUCTIONS,
      prompt: formatQuizRepairForModel(material, {
        keptStems,
        flagged,
        format,
        difficulty,
        focus,
      }),
      maxOutputTokens: AI_LIMITS.quizRepairMaxOutputTokens,
      abortSignal: AbortSignal.any([
        abortSignal,
        AbortSignal.timeout(AI_LIMITS.quizRepairTimeoutMs),
      ]),
      tools: {
        [QUIZ_REPAIR_TOOL_NAME]: tool({
          description: `Submit fixed or replacement questions for the ${flagged.length} flagged question numbers.`,
          inputSchema: modelRepairsSchema(questionTypes(format)),
          execute: async (input) => {
            const parsed = parseModelRepairs(input, expectedNumbers, keptStems);
            if (!parsed.success) {
              return `Rejected:\n${parsed.issues.join("\n")}`;
            }
            accepted = parsed.replacements;
            return "Accepted.";
          },
        }),
      },
      toolChoice: { type: "tool", toolName: QUIZ_REPAIR_TOOL_NAME },
      stopWhen: [isStepCount(QUIZ_REPAIR_ATTEMPTS), () => accepted !== null],
    });
  } catch (error) {
    logServerFailure("ai_task_failed", "quizzes.repair", error);
    return new Map();
  }
  return accepted ?? new Map();
}
