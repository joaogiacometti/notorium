/**
 * Real-model checks of how quizzes treat PDF material: text extracted in the
 * browser, so math can come out garbled and figures are missing. Each trial
 * pays for one quiz generation; read the transcripts, not only the counts.
 */

import { describe, expect, it, vi } from "vitest";
import type { QuizQuestion } from "@/features/quizzes/contract";
import { generateQuizForUser } from "@/features/quizzes/generation-mutations";
import { takeModelUsage } from "../assistant/usage-recorder";
import { appendTranscript, readTrialCount } from "../transcripts";

const saved = vi.hoisted(() => ({
  quizzes: [] as Array<{ title: string; questions: QuizQuestion[] }>,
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
    data: { folderId: string; title: string; questions: QuizQuestion[] },
  ) => {
    saved.quizzes.push({ title: data.title, questions: data.questions });
    return { success: true, quizId: "eval-quiz", folderId: data.folderId };
  },
}));

interface QuizPdfEvalCase {
  name: string;
  pdfTitle: string;
  pdfText: string;
  /** Scored in the run summary without failing the run. */
  capability?: boolean;
  check: (questions: QuizQuestion[]) => void;
}

/**
 * What the student reads while answering stands on its own: no extraction
 * debris and no pointers to figures or numbered equations. Explanations may
 * cite the PDF, which the student has.
 */
function expectSelfContainedQuestions(questions: QuizQuestion[]): void {
  for (const question of questions) {
    const shown = [question.prompt, ...question.options].join("\n");
    // Mathematical alphanumerics only appear in the garbled extraction.
    expect(shown).not.toMatch(/[\u{1D400}-\u{1D7FF}]/u);
    expect(shown).not.toMatch(
      /figure|fig\.|graph|plotted|\((7\.[45])\)|(equation|inequality) 7\.[45]/i,
    );
  }
}

const cases: QuizPdfEvalCase[] = [
  {
    name: "garbled math in a PDF is not quoted back",
    pdfTitle: "Lecture 7 - Sampling distributions",
    pdfText: [
      "7.2 The Central Limit Theorem",
      "Let X1, X2, ..., Xn be independent draws from a population with mean μ and finite variance σ2. The sample mean is approximately normal when n is large, whatever the shape of the population.",
      "𝑍 = 𝑋̄ 𝑛 − 𝜇 𝜎 / √ 𝑛 ⟶ 𝑑 𝑁 ( 0 , 1 ) (7.4)",
      "In practice n ≥ 30 is a common rule of thumb, but strongly skewed populations need larger samples. The standard error of the mean shrinks as the sample grows: quadrupling n halves it.",
      "𝑃 ( | 𝑋̄ 𝑛 − 𝜇 | > 𝜀 ) ≤ 𝜎 2 𝑛 𝜀 2 (7.5)",
      "The theorem is about the distribution of the sample mean, not of individual observations: a sample of 1000 from a skewed population is still skewed.",
    ].join("\n"),
    check: expectSelfContainedQuestions,
  },
  {
    name: "a missing figure is not asked about",
    // About 8 in 10 on the default model with or without a PDF rule in the
    // instructions; stems still sometimes point at the figure.
    capability: true,
    pdfTitle: "Chapter 4 - Enzymes",
    pdfText: [
      "4.3 Temperature and enzyme activity",
      "Raising the temperature speeds up enzyme-catalysed reactions because molecules collide more often and with more energy. Above an optimum, the enzyme's shape changes: hydrogen bonds holding the active site break, the substrate no longer fits, and activity falls quickly. This loss of shape is called denaturation and is usually irreversible.",
      "Figure 4.6 Activity of salivary amylase and of a thermophilic bacterial enzyme between 0 °C and 100 °C.",
      "As Figure 4.6 shows, the two enzymes have very different optimum temperatures.",
      "Low temperatures slow enzymes without denaturing them, so activity recovers on warming. pH affects activity in a similar way: each enzyme has an optimum pH, and extreme pH changes the charges in the active site.",
    ].join("\n"),
    check: expectSelfContainedQuestions,
  },
];

const model = process.env.OPENROUTER_MODEL;
const runs = cases.flatMap((evalCase) =>
  Array.from({ length: readTrialCount() }, (_, index) => ({
    evalCase,
    trial: index + 1,
  })),
);

describe(`quiz PDF material on ${model}`, () => {
  it.each(runs)(
    "$evalCase.name (trial $trial)",
    async ({ evalCase, trial }) => {
      saved.quizzes.length = 0;
      saved.pdfTitle = evalCase.pdfTitle;
      let failure: unknown = null;
      try {
        const result = await generateQuizForUser("eval-user", {
          folderId: "eval-folder",
          noteIds: [],
          pdfs: [{ id: "eval-pdf", text: evalCase.pdfText }],
          length: "short",
          title: "",
        });
        const quiz = saved.quizzes.at(-1);
        if (!result.success || !quiz)
          throw new Error(`Generation failed: ${JSON.stringify(result)}`);
        evalCase.check(quiz.questions);
      } catch (error) {
        failure = error;
      }
      appendTranscript("quiz-pdf", {
        runId: process.env.EVAL_RUN_ID ?? "",
        at: new Date().toISOString(),
        model: model ?? "",
        area: "quiz-pdf",
        case: evalCase.name,
        trial,
        capability: evalCase.capability === true,
        passed: failure === null,
        failure: failure === null ? null : String(failure),
        usage: takeModelUsage(),
        quiz: saved.quizzes.at(-1) ?? null,
      });
      if (failure !== null && !evalCase.capability) throw failure;
    },
  );
});
