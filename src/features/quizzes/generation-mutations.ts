import "server-only";

import { generateText, isStepCount, tool } from "ai";
import { z } from "zod";
import {
  QUIZ_LENGTHS,
  type QuizQuestion,
  quizQuestionsSchema,
} from "@/features/quizzes/contract";
import { createQuizForUser } from "@/features/quizzes/mutations";
import {
  formatQuizRequestForModel,
  QUIZ_INSTRUCTIONS,
  QUIZ_TOOL_NAME,
  type QuizMaterialItem,
} from "@/features/quizzes/prompts";
import { getQuizMaterialForUser } from "@/features/quizzes/queries";
import type { GenerateQuizResult } from "@/features/quizzes/types";
import type { GenerateQuizRequest } from "@/features/quizzes/validation";
import type { ResolvedAiSettings } from "@/lib/ai/config";
import { getAiModel } from "@/lib/ai/provider";
import { acquireUserAiSettings } from "@/lib/ai/user-ai-access";
import { AI_LIMITS, LIMITS } from "@/lib/config/limits";
import { documentToModelMarkdown } from "@/lib/editor/document-markdown";
import { consumeUserDailyRateLimit } from "@/lib/rate-limit/user-rate-limit";
import { logServerFailure } from "@/lib/server/action-failure";
import { actionError } from "@/lib/server/server-action-errors";

// The first answer plus one retry that sees why the first was rejected.
const QUIZ_MODEL_ATTEMPTS = 2;

// Types only: the content rules are checked after the call, so a rejected
// quiz goes back to the model with readable reasons instead of failing parse.
const modelQuizSchema = z.object({
  title: z
    .string()
    .describe(
      "A short title naming what the quiz covers, under 60 characters.",
    ),
  questions: z.array(
    z.object({
      prompt: z.string().describe("The question stem."),
      options: z
        .array(z.string())
        .describe(
          "Two to five answer options without letter prefixes. Exactly one is correct.",
        ),
      correctOption: z
        .number()
        .int()
        .describe("Zero-based index of the correct option."),
      explanation: z
        .string()
        .describe("Why the correct option is right, under about 80 words."),
    }),
  ),
});

type ModelQuiz = z.infer<typeof modelQuizSchema>;

interface GeneratedQuiz {
  title: string;
  questions: QuizQuestion[];
}

/**
 * Generates a quiz from the user's selected notes and PDFs (text read by the
 * browser) and saves it in the folder, all or nothing. The notes and PDFs
 * must be the user's and inside the folder's subtree. Each generation takes one unit of the quiz safety limit and of the
 * shared assistant budget, checked after the material so a refused request
 * costs nothing.
 *
 * @example
 * const result = await generateQuizForUser(userId, { folderId, noteIds, length: "medium" });
 */
export async function generateQuizForUser(
  userId: string,
  request: GenerateQuizRequest,
): Promise<GenerateQuizResult> {
  const { notes, pdfs } = await getQuizMaterialForUser(
    userId,
    request.folderId,
    { noteIds: request.noteIds, pdfIds: request.pdfs.map((pdf) => pdf.id) },
  );
  if (
    notes.length !== request.noteIds.length ||
    pdfs.length !== request.pdfs.length
  ) {
    return actionError("quizzes.materialChanged");
  }
  if (
    notes.every((note) => note.blank) &&
    request.pdfs.every((pdf) => pdf.text.trim() === "")
  ) {
    return actionError("quizzes.materialEmpty");
  }
  // The picker counts note and PDF text; the prompt adds Markdown and escaping.
  const chars =
    notes.reduce((total, note) => total + note.chars, 0) +
    request.pdfs.reduce((total, pdf) => total + pdf.text.length, 0);
  if (chars > LIMITS.quizMaterialMaxChars) {
    return materialTooLarge();
  }
  const pdfTitles = new Map(pdfs.map((pdf) => [pdf.id, pdf.title]));
  const material: QuizMaterialItem[] = [
    ...notes.map((note) => ({
      source: "note" as const,
      title: note.title,
      content: documentToModelMarkdown(note.content),
    })),
    ...request.pdfs.map((pdf) => ({
      source: "pdf" as const,
      title: pdfTitles.get(pdf.id) ?? "",
      content: pdf.text,
    })),
  ];
  const range = QUIZ_LENGTHS[request.length];
  const prompt = formatQuizRequestForModel(material, range);
  if (prompt.length > LIMITS.quizPromptMaxChars) {
    return materialTooLarge();
  }

  const safetyLimit = await consumeUserDailyRateLimit({
    prefix: LIMITS.quizGenerationRateLimitPrefix,
    userId,
    limit: LIMITS.quizGenerationsPerDay,
  });
  if (safetyLimit.limited) {
    return actionError("limits.quizGenerationsPerDay");
  }
  const access = await acquireUserAiSettings(userId, {
    prefix: LIMITS.aiAssistantRateLimitPrefix,
    limit: LIMITS.aiAssistantRateLimitPerDay,
  });
  if (!access.granted) {
    return actionError("limits.aiAssistantPerDay");
  }

  const generated = await requestQuizFromModel(access.settings, prompt, range);
  if (!generated) {
    return actionError("quizzes.generationFailed");
  }

  return createQuizForUser(userId, {
    folderId: request.folderId,
    title: request.title || generated.title,
    questions: generated.questions,
  });
}

function materialTooLarge() {
  return actionError("quizzes.materialTooLarge", {
    errorParams: { max: LIMITS.quizMaterialMaxChars.toLocaleString("en-US") },
  });
}

async function requestQuizFromModel(
  settings: ResolvedAiSettings,
  prompt: string,
  range: { min: number; max: number },
): Promise<GeneratedQuiz | null> {
  const accepted: { quiz: GeneratedQuiz | null } = { quiz: null };
  try {
    await generateText({
      // Answer keys must be right, and working problems out needs thinking.
      model: getAiModel(
        settings.reasoningEffort === "none"
          ? { ...settings, reasoningEffort: "medium" }
          : settings,
      ),
      instructions: QUIZ_INSTRUCTIONS,
      prompt,
      maxOutputTokens: AI_LIMITS.quizMaxOutputTokens,
      abortSignal: AbortSignal.timeout(AI_LIMITS.quizGenerationTimeoutMs),
      tools: {
        [QUIZ_TOOL_NAME]: tool({
          description: `Submit the whole quiz: ${range.min} to ${range.max} questions. A rejected quiz returns the reasons; then call again with the whole corrected quiz.`,
          inputSchema: modelQuizSchema,
          execute: async (input) => {
            const parsed = parseModelQuiz(input, range);
            if (parsed.success) {
              accepted.quiz = parsed.quiz;
              return "Accepted.";
            }
            return `Rejected:\n${parsed.issues.join("\n")}`;
          },
        }),
      },
      toolChoice: { type: "tool", toolName: QUIZ_TOOL_NAME },
      stopWhen: [
        isStepCount(QUIZ_MODEL_ATTEMPTS),
        () => accepted.quiz !== null,
      ],
    });
  } catch (error) {
    logServerFailure("ai_task_failed", "quizzes.generate", error);
    return null;
  }

  if (!accepted.quiz) {
    logServerFailure(
      "ai_task_failed",
      "quizzes.generate",
      new QuizRejectedError(),
    );
  }
  return accepted.quiz;
}

class QuizRejectedError extends Error {
  override name = "QuizRejectedError";
}

/**
 * The model's quiz as stored questions, or every reason it cannot be stored.
 *
 * @example parseModelQuiz(input, { min: 10, max: 15 });
 */
function parseModelQuiz(
  input: ModelQuiz,
  range: { min: number; max: number },
):
  | { success: true; quiz: GeneratedQuiz }
  | { success: false; issues: string[] } {
  const issues: string[] = [];
  const count = input.questions.length;
  if (count < range.min || count > range.max) {
    issues.push(
      `Write ${range.min} to ${range.max} questions; this quiz has ${count}.`,
    );
  }

  const parsed = quizQuestionsSchema.safeParse(
    input.questions.map((question) => ({
      id: crypto.randomUUID(),
      type: "multiple_choice" as const,
      prompt: question.prompt,
      options: question.options,
      correctIndex: question.correctOption,
      explanation: question.explanation,
    })),
  );
  if (!parsed.success) {
    issues.push(z.prettifyError(parsed.error));
  }
  if (!parsed.success || issues.length > 0) {
    return { success: false, issues };
  }

  const title = input.title.trim().slice(0, LIMITS.quizTitleMax) || "Quiz";
  return { success: true, quiz: { title, questions: parsed.data } };
}
