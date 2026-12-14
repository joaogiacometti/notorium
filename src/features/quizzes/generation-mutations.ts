import "server-only";

import { generateText, isStepCount, tool } from "ai";
import { z } from "zod";
import {
  QUIZ_LENGTHS,
  type QuizFormat,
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
import { reviewQuiz } from "@/features/quizzes/review";
import type { GenerateQuizResult } from "@/features/quizzes/types";
import type { GenerateQuizRequest } from "@/features/quizzes/validation";
import type { ResolvedAiSettings } from "@/lib/ai/config";
import { getAiModel } from "@/lib/ai/provider";
import { withThinking } from "@/lib/ai/thinking";
import { acquireUserAiSettings } from "@/lib/ai/user-ai-access";
import { AI_LIMITS, LIMITS } from "@/lib/config/limits";
import { documentToModelMarkdown } from "@/lib/editor/document-markdown";
import { dollarMath } from "@/lib/math/dollar-math";
import { consumeUserDailyRateLimit } from "@/lib/rate-limit/user-rate-limit";
import { logServerFailure } from "@/lib/server/log-failure";
import { actionError } from "@/lib/server/server-action-errors";

// The first answer plus one retry that sees why the first was rejected.
const QUIZ_MODEL_ATTEMPTS = 2;

// Types only: the content rules are checked after the call, so a rejected
// quiz goes back to the model with readable reasons instead of failing parse.
// One flat question shape: a discriminated union becomes `anyOf`, which some
// providers handle poorly in tool schemas. Fields of the other type are left
// out and checked after the call. A fixed format narrows `type` to that one
// value, so the schema itself steers the model and rejects a stray type.
const modelQuizSchema = (types: QuestionTypes) =>
  z.object({
    title: z
      .string()
      .describe(
        "A short title naming what the quiz covers, under 60 characters.",
      ),
    concepts: z
      .array(z.string())
      .describe(
        "Written before the questions: the ideas in the material most worth testing for an exam, most important first, a few words each.",
      ),
    questions: z.array(
      z.object({
        concept: z
          .string()
          .describe("Which of the concepts this question tests."),
        level: z
          .enum(["recall", "understand", "apply", "analyze"])
          .describe(
            "What the question asks the student to do: recall a definition or fact; understand, by explaining why or how or comparing ideas; apply a method to a new case or work out a result; or analyze, by reasoning about a situation, predicting an outcome, or finding an error.",
          ),
        source: z
          .string()
          .describe(
            "A short quote from the material, under 25 words, that the answer rests on; empty when the question uses standard knowledge the material assumes.",
          ),
        type: z
          .enum(types)
          .describe(
            "Whether the student picks an option or writes the answer.",
          ),
        prompt: z.string().describe("The question stem."),
        options: z
          .array(
            z.object({
              text: z.string().describe("The option, without a letter prefix."),
              mistake: z
                .string()
                .optional()
                .describe(
                  "Wrong options only: one sentence to a student who picked it, saying what reasoning leads here and why it fails.",
                ),
            }),
          )
          .optional()
          .describe(
            "multiple_choice only: two to five answer options. Exactly one is correct.",
          ),
        correctOption: z
          .number()
          .int()
          .optional()
          .describe(
            "multiple_choice only: zero-based index of the correct option.",
          ),
        modelAnswer: z
          .string()
          .optional()
          .describe(
            "short_answer only: a complete, concise answer, one to three sentences or a worked result.",
          ),
        keyPoints: z
          .array(z.string())
          .optional()
          .describe(
            "short_answer only: one to three distinct ideas a correct answer must state, each judged on its own.",
          ),
        explanation: z
          .string()
          .describe(
            "Why the answer is right, under about 80 words; for short_answer, add the most common mistake when it helps.",
          ),
      }),
    ),
  });

type QuestionTypes = [QuizQuestion["type"], ...QuizQuestion["type"][]];

type ModelQuiz = z.infer<ReturnType<typeof modelQuizSchema>>;

function questionTypes(format: QuizFormat): QuestionTypes {
  return format === "auto" ? ["multiple_choice", "short_answer"] : [format];
}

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
  const prompt = formatQuizRequestForModel(material, range, request.format);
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

  const generated = await requestQuizFromModel(
    access.settings,
    { prompt, material },
    { ...range, format: request.format },
  );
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

/**
 * Asks the model for a quiz until one passes the checks, within two attempts.
 * The first quiz that passes is reviewed once: flagged questions go back to
 * the model to fix, and if that fails or no attempt is left, the quiz is kept
 * without them. A rewritten quiz is not reviewed again, to bound the time.
 */
async function requestQuizFromModel(
  settings: ResolvedAiSettings,
  request: { prompt: string; material: readonly QuizMaterialItem[] },
  shape: { min: number; max: number; format: QuizFormat },
): Promise<GeneratedQuiz | null> {
  // The best quiz so far: an accepted one, or the reviewed one without its
  // flagged questions while the rewrite is pending.
  const best: { quiz: GeneratedQuiz | null; done: boolean } = {
    quiz: null,
    done: false,
  };
  let attempts = 0;
  let reviewed = false;
  const abortSignal = AbortSignal.timeout(AI_LIMITS.quizGenerationTimeoutMs);
  try {
    await generateText({
      // Answer keys must be right, and working problems out needs thinking.
      model: getAiModel(withThinking(settings, "medium")),
      instructions: QUIZ_INSTRUCTIONS,
      prompt: request.prompt,
      maxOutputTokens: AI_LIMITS.quizMaxOutputTokens,
      abortSignal,
      tools: {
        [QUIZ_TOOL_NAME]: tool({
          description: `Submit the whole quiz: ${shape.min} to ${shape.max} questions. A rejected quiz returns the reasons; then call again with the whole corrected quiz.`,
          inputSchema: modelQuizSchema(questionTypes(shape.format)),
          execute: async (input) => {
            attempts += 1;
            const parsed = parseModelQuiz(input, shape);
            if (!parsed.success) {
              return `Rejected:\n${parsed.issues.join("\n")}`;
            }
            if (reviewed) {
              best.quiz = parsed.quiz;
              best.done = true;
              return "Accepted.";
            }
            reviewed = true;
            const problems = await reviewQuiz(
              settings,
              request.material,
              parsed.quiz.questions,
              abortSignal,
            );
            if (problems.size === 0) {
              best.quiz = parsed.quiz;
              best.done = true;
              return "Accepted.";
            }
            const kept = parsed.quiz.questions.filter(
              (_, index) => !problems.has(index),
            );
            best.quiz =
              kept.length > 0 ? { ...parsed.quiz, questions: kept } : null;
            if (attempts >= QUIZ_MODEL_ATTEMPTS) {
              best.done = true;
              return "Accepted without the flagged questions.";
            }
            return reviewRejection(problems);
          },
        }),
      },
      toolChoice: { type: "tool", toolName: QUIZ_TOOL_NAME },
      stopWhen: [isStepCount(QUIZ_MODEL_ATTEMPTS), () => best.done],
    });
  } catch (error) {
    logServerFailure("ai_task_failed", "quizzes.generate", error);
    return best.quiz;
  }

  const quiz = best.quiz;
  if (!quiz) {
    logServerFailure(
      "ai_task_failed",
      "quizzes.generate",
      new QuizRejectedError(),
    );
  }
  return quiz;
}

function reviewRejection(problems: ReadonlyMap<number, string[]>): string {
  const lines = [...problems].flatMap(([index, found]) =>
    found.map((problem) => `Question ${index + 1}: ${problem}`),
  );
  return [
    "Rejected after an independent review:",
    ...lines,
    "Fix or replace these questions, keep the sound ones, and call again with the whole quiz.",
  ].join("\n");
}

// Flaws the item-writing rules forbid that code can catch: a repeated stem,
// and options that point at other options instead of answering.
const OPTION_REFERENCE =
  /\b(?:all|none|both|neither) of the (?:above|options)\b|\b(?:todas|nenhuma|ambas) (?:as|das) (?:anteriores|alternativas|acima)\b|\b(?:todas|ninguna) (?:las|de las) anteriores\b/i;

function itemFlaws(questions: ModelQuiz["questions"]): string[] {
  const issues: string[] = [];
  const stems = new Set<string>();
  questions.forEach((question, index) => {
    const stem = question.prompt
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim();
    if (stems.has(stem)) {
      issues.push(`Question ${index + 1} repeats an earlier question.`);
    }
    stems.add(stem);
    if (
      question.options?.some((option) => OPTION_REFERENCE.test(option.text))
    ) {
      issues.push(
        `Question ${index + 1}: replace "all/none of the above" style options with real answers.`,
      );
    }
  });
  return issues;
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

  issues.push(...itemFlaws(input.questions));

  const parsed = quizQuestionsSchema.safeParse(
    input.questions.map((question) => ({
      id: crypto.randomUUID(),
      type: question.type,
      prompt: dollarMath(question.prompt),
      explanation: dollarMath(question.explanation),
      ...(question.type === "short_answer"
        ? {
            modelAnswer:
              question.modelAnswer && dollarMath(question.modelAnswer),
            keyPoints: question.keyPoints?.map(dollarMath),
          }
        : {
            options: question.options?.map((option) => dollarMath(option.text)),
            correctIndex: question.correctOption,
            // The key needs none; a missing mistake falls back to the explanation.
            optionFeedback: question.options?.map((option, index) =>
              index === question.correctOption
                ? ""
                : dollarMath(option.mistake ?? ""),
            ),
          }),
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
