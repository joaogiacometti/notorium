import "server-only";

import { generateText, isStepCount, tool } from "ai";
import {
  QUIZ_LENGTHS,
  type QuizDifficulty,
  type QuizFormat,
  type QuizQuestion,
} from "@/features/quizzes/contract";
import {
  type GeneratedQuiz,
  modelQuizSchema,
  parseModelQuiz,
  questionTypes,
} from "@/features/quizzes/model-schema";
import { createQuizForUser } from "@/features/quizzes/mutations";
import {
  formatQuizRequestForModel,
  QUIZ_INSTRUCTIONS,
  QUIZ_TOOL_NAME,
  type QuizMaterialItem,
} from "@/features/quizzes/prompts";
import { getQuizMaterialForUser } from "@/features/quizzes/queries";
import { repairFlaggedQuestions } from "@/features/quizzes/repair";
import { reviewQuiz } from "@/features/quizzes/review";
import type { GenerateQuizResult } from "@/features/quizzes/types";
import type { GenerateQuizRequest } from "@/features/quizzes/validation";
import { type ResolvedAiSettings, resolveAiSettings } from "@/lib/ai/config";
import { getAiModel } from "@/lib/ai/provider";
import { withThinking } from "@/lib/ai/thinking";
import { AI_LIMITS, LIMITS } from "@/lib/config/limits";
import { documentToModelMarkdown } from "@/lib/editor/document-markdown";
import { logServerFailure } from "@/lib/server/log-failure";
import { actionError } from "@/lib/server/server-action-errors";

// The first generation plus one schema/structure retry, independent of review.
const QUIZ_MODEL_ATTEMPTS = 2;

/**
 * Generates a quiz from the user's selected notes, PDFs, and EPUBs (book/PDF
 * text read by the browser) and saves it in the folder, all or nothing. Every
 * selected source must be the user's and inside the folder's subtree.
 *
 * @example
 * const result = await generateQuizForUser(userId, { folderId, noteIds, pdfs: [], epubs: [], length: "medium", format: "auto", difficulty: "balanced" });
 */
export async function generateQuizForUser(
  userId: string,
  request: GenerateQuizRequest,
): Promise<GenerateQuizResult> {
  const epubsRequest = request.epubs ?? [];
  const difficulty = request.difficulty ?? "balanced";
  const { notes, pdfs, epubs } = await getQuizMaterialForUser(
    userId,
    request.folderId,
    {
      noteIds: request.noteIds,
      pdfIds: request.pdfs.map((pdf) => pdf.id),
      epubIds: epubsRequest.map((epub) => epub.id),
    },
  );
  if (
    notes.length !== request.noteIds.length ||
    pdfs.length !== request.pdfs.length ||
    epubs.length !== epubsRequest.length
  ) {
    return actionError("quizzes.materialChanged");
  }
  if (
    notes.every((note) => note.blank) &&
    request.pdfs.every((pdf) => pdf.text.trim() === "") &&
    epubsRequest.every((epub) => epub.text.trim() === "")
  ) {
    return actionError("quizzes.materialEmpty");
  }
  // The picker counts note, PDF, and EPUB text; the prompt adds Markdown and escaping.
  const chars =
    notes.reduce((total, note) => total + note.chars, 0) +
    request.pdfs.reduce((total, pdf) => total + pdf.text.length, 0) +
    epubsRequest.reduce((total, epub) => total + epub.text.length, 0);
  if (chars > LIMITS.quizMaterialMaxChars) {
    return materialTooLarge();
  }
  const pdfTitles = new Map(pdfs.map((pdf) => [pdf.id, pdf.title]));
  const epubTitles = new Map(epubs.map((epub) => [epub.id, epub.title]));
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
    ...epubsRequest.map((epub) => ({
      source: "epub" as const,
      title: epubTitles.get(epub.id) ?? "",
      content: epub.text,
    })),
  ];
  const range = QUIZ_LENGTHS[request.length];
  const prompt = formatQuizRequestForModel(material, range, request.format, {
    difficulty,
    focus: request.focus,
  });
  if (prompt.length > LIMITS.quizPromptMaxChars) {
    return materialTooLarge();
  }

  const generated = await requestQuizFromModel(
    resolveAiSettings(),
    { prompt, material },
    { ...range, format: request.format, difficulty, focus: request.focus },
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

interface GenerationShape {
  min: number;
  max: number;
  format: QuizFormat;
  difficulty: QuizDifficulty;
  focus?: string;
}

/**
 * Generates a structurally valid quiz (up to 2 attempts), reviews it blindly,
 * and if any questions are flagged, runs a targeted repair on ONLY the flagged
 * items and re-verifies those repairs before saving. Sound questions stay
 * untouched, and any still-flagged item is dropped rather than saved broken.
 */
async function requestQuizFromModel(
  settings: ResolvedAiSettings,
  request: { prompt: string; material: readonly QuizMaterialItem[] },
  shape: GenerationShape,
): Promise<GeneratedQuiz | null> {
  const abortSignal = AbortSignal.timeout(AI_LIMITS.quizGenerationTimeoutMs);
  const draft = await generateInitialQuiz(
    settings,
    request.prompt,
    shape,
    abortSignal,
  );
  if (!draft) {
    logServerFailure(
      "ai_task_failed",
      "quizzes.generate",
      new QuizRejectedError(),
    );
    return null;
  }

  const problems = await reviewQuiz(
    settings,
    request.material,
    draft.questions,
    abortSignal,
  );
  if (problems.size === 0) {
    return draft;
  }

  const repaired = await repairFlaggedQuestions(
    settings,
    {
      material: request.material,
      questions: draft.questions,
      problems,
      format: shape.format,
      difficulty: shape.difficulty,
      focus: shape.focus,
    },
    abortSignal,
  );

  // Re-verify only the repaired questions so a bad fix never slips through.
  const repairedEntries = [...repaired.entries()];
  const recheckProblems =
    repairedEntries.length > 0
      ? await reviewQuiz(
          settings,
          request.material,
          repairedEntries.map(([, question]) => question),
          abortSignal,
        )
      : new Map<number, string[]>();
  const verifiedRepairs = new Map<number, QuizQuestion>();
  repairedEntries.forEach(([originalIndex, question], repairPosition) => {
    if (!recheckProblems.has(repairPosition)) {
      verifiedRepairs.set(originalIndex, question);
    }
  });

  const finalQuestions: QuizQuestion[] = [];
  draft.questions.forEach((question, index) => {
    if (!problems.has(index)) {
      finalQuestions.push(question);
      return;
    }
    const replacement = verifiedRepairs.get(index);
    if (replacement) finalQuestions.push(replacement);
  });

  if (finalQuestions.length === 0) {
    logServerFailure(
      "ai_task_failed",
      "quizzes.generate",
      new QuizRejectedError(),
    );
    return null;
  }
  return { title: draft.title, questions: finalQuestions };
}

async function generateInitialQuiz(
  settings: ResolvedAiSettings,
  prompt: string,
  shape: GenerationShape,
  abortSignal: AbortSignal,
): Promise<GeneratedQuiz | null> {
  let accepted: GeneratedQuiz | null = null;
  try {
    await generateText({
      // Answer keys must be right, and working problems out needs thinking.
      model: getAiModel(withThinking(settings, "medium")),
      instructions: QUIZ_INSTRUCTIONS,
      prompt,
      maxOutputTokens: AI_LIMITS.quizMaxOutputTokens,
      abortSignal,
      tools: {
        [QUIZ_TOOL_NAME]: tool({
          description: `Submit the whole quiz: ${shape.min} to ${shape.max} questions. A rejected quiz returns the reasons; then call again with the whole corrected quiz.`,
          inputSchema: modelQuizSchema(questionTypes(shape.format)),
          execute: async (input) => {
            const parsed = parseModelQuiz(input, shape);
            if (!parsed.success) {
              return `Rejected:\n${parsed.issues.join("\n")}`;
            }
            accepted = parsed.quiz;
            return "Accepted.";
          },
        }),
      },
      toolChoice: { type: "tool", toolName: QUIZ_TOOL_NAME },
      stopWhen: [isStepCount(QUIZ_MODEL_ATTEMPTS), () => accepted !== null],
    });
  } catch (error) {
    logServerFailure("ai_task_failed", "quizzes.generate", error);
    return accepted;
  }
  return accepted;
}

class QuizRejectedError extends Error {
  override name = "QuizRejectedError";
}
