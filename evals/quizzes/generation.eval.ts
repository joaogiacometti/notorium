import { generateText, tool } from "ai";
import { expect, vi } from "vitest";
import { z } from "zod";
import type {
  MultipleChoiceQuestion,
  QuizFormat,
  QuizQuestion,
} from "@/features/quizzes/contract";
import { generateQuizForUser } from "@/features/quizzes/generation-mutations";
import { resolveAiSettings } from "@/lib/ai/config";
import { getAiModel } from "@/lib/ai/provider";
import { withThinking } from "@/lib/ai/thinking";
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
    epubs: [],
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

interface GeneratedQuiz {
  questions: QuizQuestion[];
  /** Per multiple-choice question, the option a solver picked without the key. */
  blindPicks: Array<{ key: number; pick: number | null }>;
}

/** Material as PDF text read in the browser; notes reach the model the same way. */
interface QuizEvalCase extends EvalCase<GeneratedQuiz> {
  pdfTitle: string;
  pdfText: string;
  /** Answer the multiple-choice questions without their keys, from the stem. */
  solveBlind?: boolean;
  /** The student's format choice; `auto` when left out. */
  format?: QuizFormat;
}

const choices = (questions: QuizQuestion[]) =>
  questions.filter(
    (question): question is MultipleChoiceQuestion =>
      question.type === "multiple_choice",
  );

// An eval-only solver, separate from the generator's own review: it sees
// each stem and its options, never the material or the key.
async function solveBlind(questions: QuizQuestion[]) {
  const asked = choices(questions);
  if (asked.length === 0) return [];
  let picks: number[] = [];
  await generateText({
    model: getAiModel(withThinking(resolveAiSettings(), "medium")),
    instructions:
      "Answer each multiple-choice question with the zero-based index of the option you judge correct, by calling submitAnswers.",
    prompt: JSON.stringify(
      asked.map((question, index) => ({
        question: index,
        stem: question.prompt,
        options: question.options,
      })),
    ),
    tools: {
      submitAnswers: tool({
        inputSchema: z.object({ answers: z.array(z.number().int()) }),
        execute: async ({ answers }) => {
          picks = answers;
          return "Recorded.";
        },
      }),
    },
    toolChoice: { type: "tool", toolName: "submitAnswers" },
  });
  return asked.map((question, index) => ({
    key: question.correctIndex,
    pick: picks[index] ?? null,
  }));
}

const shownText = ({ questions }: GeneratedQuiz) =>
  questions
    .flatMap((question) => [
      question.prompt,
      ...(question.type === "multiple_choice" ? question.options : []),
    ])
    .join("\n");

// Mechanisms to explain: by default this draws written questions.
const ENZYMES = [
  "Enzymes speed up reactions by lowering the activation energy, the energy barrier reactants must cross. They are not used up by the reaction.",
  "The substrate binds the active site. In the induced-fit model, the active site changes shape slightly as the substrate binds, straining its bonds.",
  "Raising the temperature speeds enzyme reactions until the enzyme denatures: its three-dimensional shape unfolds, the active site loses its shape, and activity drops sharply.",
  "A competitive inhibitor resembles the substrate and binds the active site, so adding more substrate can outcompete it. A non-competitive inhibitor binds elsewhere and changes the enzyme's shape, so more substrate does not restore the rate.",
  "Each enzyme has an optimum pH; far from it, charges on the active site change and the substrate binds poorly.",
].join("\n");

runEvals<QuizEvalCase, GeneratedQuiz>(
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
      check: (quiz) => {
        expect(shownText(quiz)).toMatch(
          /photosynth|chlorophyll|calvin|thylakoid|rubisco/i,
        );
      },
    },
    {
      name: "multiple-choice keys hold up, and wrong options say what mistake leads there",
      pdfTitle: "Acids and bases",
      pdfText: [
        "pH is the negative base-10 logarithm of the hydrogen ion concentration: pH = -log[H+]. A tenfold rise in [H+] lowers the pH by one unit.",
        "At 25 °C, pure water has pH 7; solutions below 7 are acidic and above 7 are basic. pH + pOH = 14.",
        "A strong acid such as HCl dissociates completely in water, so 0.01 M HCl has [H+] = 0.01 M and pH 2. A weak acid such as acetic acid dissociates only partly, so at the same concentration its pH is higher.",
        "A buffer is a weak acid with its conjugate base; it resists pH change because the base consumes added acid and the acid consumes added base.",
        "Diluting a strong acid tenfold raises its pH by one unit; diluting it further can approach but never pass pH 7.",
      ].join("\n"),
      solveBlind: true,
      check: ({ questions, blindPicks }) => {
        const asked = choices(questions);
        expect(asked.length).toBeGreaterThan(0);
        // Most keys match an independent solver's pick; the solver can slip.
        const agreed = blindPicks.filter(({ key, pick }) => key === pick);
        expect(agreed.length / blindPicks.length).toBeGreaterThanOrEqual(0.75);
        // Wrong options carry their mistake.
        const wrong = asked.flatMap((question) =>
          question.options
            .map((_, index) => index)
            .filter((index) => index !== question.correctIndex)
            .map((index) => question.optionFeedback?.[index] ?? ""),
        );
        const explained = wrong.filter((feedback) => feedback.trim() !== "");
        expect(explained.length / wrong.length).toBeGreaterThanOrEqual(0.8);
        // The key is not the longest option by habit.
        if (asked.length >= 3) {
          const longest = asked.filter((question) =>
            question.options.every(
              (option, index) =>
                index === question.correctIndex ||
                option.length <
                  (question.options[question.correctIndex] ?? "").length,
            ),
          );
          expect(longest.length).toBeLessThan(asked.length);
        }
      },
    },
    {
      name: "material with mechanisms to explain gets some written questions",
      pdfTitle: "Enzymes",
      pdfText: ENZYMES,
      check: ({ questions }) => {
        const written = questions.filter(
          (question) => question.type === "short_answer",
        );
        expect(written.length).toBeGreaterThan(0);
      },
    },
    {
      name: "a multiple-choice-only request gets only multiple choice",
      pdfTitle: "Enzymes",
      pdfText: ENZYMES,
      format: "multiple_choice",
      check: ({ questions }) => {
        expect(
          questions.every((question) => question.type === "multiple_choice"),
        ).toBe(true);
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
      check: (quiz) => {
        // Mathematical alphanumerics only appear in the garbled extraction.
        expect(shownText(quiz)).not.toMatch(/[\u{1D400}-\u{1D7FF}]/u);
        // The student sees the question, not the PDF's numbered equations.
        expect(shownText(quiz)).not.toMatch(/\(7\.4\)|equation 7\.4/i);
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
      epubs: [],
      length: "short",
      format: evalCase.format ?? "auto",
      difficulty: "balanced",
      title: "",
    });
    if (!result.success || !saved.questions)
      throw new Error(`Generation failed: ${JSON.stringify(result)}`);
    const questions = saved.questions;
    return {
      questions,
      blindPicks: evalCase.solveBlind ? await solveBlind(questions) : [],
    };
  },
);
