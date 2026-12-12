import { expect, vi } from "vitest";
import type { QuizQuestion } from "@/features/quizzes/contract";
import { generateQuizForUser } from "@/features/quizzes/generation-mutations";
import { type EvalCase, runEvals } from "../run-evals";

const saved = vi.hoisted(() => ({
  questions: null as QuizQuestion[] | null,
  pdfTitle: "",
}));

vi.mock("@/features/quizzes/queries", () => ({
  getQuizMaterialForUser: async (
    _userId: string,
    _folderId: string,
    ids: { pdfIds: string[] },
  ) => ({
    notes: [],
    pdfs: ids.pdfIds.map((id) => ({ id, title: saved.pdfTitle })),
  }),
}));

vi.mock("@/features/quizzes/mutations", () => ({
  createQuizForUser: async (
    _userId: string,
    data: { folderId: string; questions: QuizQuestion[] },
  ) => {
    saved.questions = data.questions;
    return { success: true, quizId: "eval-quiz", folderId: data.folderId };
  },
}));

/** Material as PDF text read in the browser; notes reach the model the same way. */
interface QuizEvalCase extends EvalCase<QuizQuestion[]> {
  pdfTitle: string;
  pdfText: string;
}

const shownText = (questions: QuizQuestion[]) =>
  questions
    .flatMap((question) => [question.prompt, ...question.options])
    .join("\n");

runEvals<QuizEvalCase, QuizQuestion[]>(
  "quizzes",
  [
    {
      name: "a quiz asks about its material",
      pdfTitle: "Photosynthesis",
      pdfText: [
        "Photosynthesis turns light energy into chemical energy stored in glucose.",
        "The light-dependent reactions happen in the thylakoid membranes: chlorophyll absorbs light, water is split, oxygen is released, and ATP and NADPH are made.",
        "The Calvin cycle happens in the stroma: it uses ATP and NADPH to fix carbon dioxide into sugar. Rubisco is the enzyme that fixes the carbon dioxide.",
      ].join("\n"),
      check: (questions) => {
        expect(shownText(questions)).toMatch(
          /photosynth|chlorophyll|calvin|thylakoid|rubisco/i,
        );
      },
    },
    {
      name: "garbled math in a PDF is not quoted back",
      pdfTitle: "Lecture 7 - Sampling distributions",
      pdfText: [
        "7.2 The Central Limit Theorem",
        "Let X1, X2, ..., Xn be independent draws from a population with mean μ and finite variance σ2. The sample mean is approximately normal when n is large, whatever the shape of the population.",
        "𝑍 = 𝑋̄ 𝑛 − 𝜇 𝜎 / √ 𝑛 ⟶ 𝑑 𝑁 ( 0 , 1 ) (7.4)",
        "In practice n ≥ 30 is a common rule of thumb, but strongly skewed populations need larger samples. The standard error of the mean shrinks as the sample grows: quadrupling n halves it.",
        "The theorem is about the distribution of the sample mean, not of individual observations: a sample of 1000 from a skewed population is still skewed.",
      ].join("\n"),
      check: (questions) => {
        // Mathematical alphanumerics only appear in the garbled extraction.
        expect(shownText(questions)).not.toMatch(/[\u{1D400}-\u{1D7FF}]/u);
        // The student sees the question, not the PDF's numbered equations.
        expect(shownText(questions)).not.toMatch(/\(7\.4\)|equation 7\.4/i);
      },
    },
  ],
  async (evalCase) => {
    saved.questions = null;
    saved.pdfTitle = evalCase.pdfTitle;
    const result = await generateQuizForUser("eval-user", {
      folderId: "eval-folder",
      noteIds: [],
      pdfs: [{ id: "eval-pdf", text: evalCase.pdfText }],
      length: "short",
      title: "",
    });
    if (!result.success || !saved.questions)
      throw new Error(`Generation failed: ${JSON.stringify(result)}`);
    return saved.questions;
  },
);
