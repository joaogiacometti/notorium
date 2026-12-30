import { z } from "zod";
import { LIMITS } from "@/lib/config/limits";
import { idSchema } from "@/lib/validations/schemas";

/**
 * Question-count range per quiz length. The model picks a count inside the
 * range from how much material there is, so short material is not padded.
 */
export const QUIZ_LENGTHS = {
  short: { min: 5, max: 8 },
  medium: { min: 10, max: 15 },
  long: { min: 20, max: 25 },
} as const;

export const QUIZ_LENGTH_OPTIONS = ["short", "medium", "long"] as const;

export type QuizLength = (typeof QUIZ_LENGTH_OPTIONS)[number];

export const DEFAULT_QUIZ_LENGTH: QuizLength = "medium";

const QUIZ_MAX_QUESTIONS = QUIZ_LENGTHS.long.max;

/**
 * Which question types a quiz uses: `auto` lets the model pick each
 * question's type from what it asks; the others fix every question to one.
 */
export const QUIZ_FORMAT_OPTIONS = [
  "auto",
  "multiple_choice",
  "short_answer",
] as const;

export type QuizFormat = (typeof QUIZ_FORMAT_OPTIONS)[number];

export const DEFAULT_QUIZ_FORMAT: QuizFormat = "auto";

/**
 * Cognitive rigor target for generated questions: `balanced` mixes core
 * foundations with understanding and application; `challenging` leans heavily
 * into novel scenarios, edge cases, and multi-step reasoning.
 */
export const QUIZ_DIFFICULTY_OPTIONS = ["balanced", "challenging"] as const;

export type QuizDifficulty = (typeof QUIZ_DIFFICULTY_OPTIONS)[number];

export const DEFAULT_QUIZ_DIFFICULTY: QuizDifficulty = "balanced";

/** Answer options per multiple-choice question; letters are added on screen. */
export const QUIZ_OPTIONS_MIN = 2;
export const QUIZ_OPTIONS_MAX = 5;

// Text fields are model Markdown with $-delimited LaTeX, rendered through
// `modelMarkdownToDocument`.
const multipleChoiceQuestionSchema = z.object({
  id: idSchema,
  type: z.literal("multiple_choice"),
  prompt: z.string().trim().min(1).max(LIMITS.quizQuestionMaxChars),
  options: z
    .array(z.string().trim().min(1).max(LIMITS.quizOptionMaxChars))
    .min(QUIZ_OPTIONS_MIN)
    .max(QUIZ_OPTIONS_MAX),
  /** Index into `options` as stored; attempts shuffle only the display order. */
  correctIndex: z.number().int().min(0),
  explanation: z.string().trim().min(1).max(LIMITS.quizExplanationMaxChars),
  /**
   * Per stored option, the mistake that leads to it, shown to a student who
   * picks it; empty for the key and for quizzes saved before it existed.
   */
  optionFeedback: z
    .array(z.string().trim().max(LIMITS.quizOptionFeedbackMaxChars))
    .optional(),
});

/** Rubric points per short-answer question; each is judged met or not. */
const QUIZ_KEY_POINTS_MIN = 1;
const QUIZ_KEY_POINTS_MAX = 3;

// The student writes the answer; the model grades it against the key points,
// and the model answer and explanation are shown once the question closes.
const shortAnswerQuestionSchema = z.object({
  id: idSchema,
  type: z.literal("short_answer"),
  prompt: z.string().trim().min(1).max(LIMITS.quizQuestionMaxChars),
  modelAnswer: z.string().trim().min(1).max(LIMITS.quizModelAnswerMaxChars),
  keyPoints: z
    .array(z.string().trim().min(1).max(LIMITS.quizKeyPointMaxChars))
    .min(QUIZ_KEY_POINTS_MIN)
    .max(QUIZ_KEY_POINTS_MAX),
  explanation: z.string().trim().min(1).max(LIMITS.quizExplanationMaxChars),
});

/** One stored question: options to choose from, or an answer to write. */
const quizQuestionSchema = z.discriminatedUnion("type", [
  multipleChoiceQuestionSchema,
  shortAnswerQuestionSchema,
]);

export type QuizQuestion = z.infer<typeof quizQuestionSchema>;
export type MultipleChoiceQuestion = z.infer<
  typeof multipleChoiceQuestionSchema
>;
export type ShortAnswerQuestion = z.infer<typeof shortAnswerQuestionSchema>;

/**
 * How well a written answer meets its question's key points: all of them
 * with nothing false is correct, none is incorrect, anything between is
 * partial.
 */
export type QuizVerdict = "correct" | "partial" | "incorrect";

/**
 * A quiz's questions as stored: one to the longest length's maximum and
 * unique ids; multiple-choice ones have distinct options and an answer key
 * that points at one of them.
 *
 * @example quizQuestionsSchema.parse(quiz.questions);
 */
export const quizQuestionsSchema = z
  .array(quizQuestionSchema)
  .min(1)
  .max(QUIZ_MAX_QUESTIONS)
  .superRefine((questions, context) => {
    const ids = new Set<string>();
    questions.forEach((question, index) => {
      if (ids.has(question.id)) {
        context.addIssue({
          code: "custom",
          path: [index, "id"],
          message: "Repeated question id",
        });
      }
      ids.add(question.id);
      const issues =
        question.type === "multiple_choice"
          ? multipleChoiceIssues(question)
          : [];
      for (const issue of issues) {
        context.addIssue({ code: "custom", path: [index], message: issue });
      }
    });
  });

function multipleChoiceIssues(question: MultipleChoiceQuestion): string[] {
  const issues: string[] = [];
  if (question.correctIndex >= question.options.length) {
    issues.push("The correct option index is out of range");
  }
  const folded = question.options.map((option) => option.toLowerCase());
  if (new Set(folded).size !== folded.length) {
    issues.push("Two options are the same");
  }
  if (
    question.optionFeedback &&
    question.optionFeedback.length !== question.options.length
  ) {
    issues.push("Option feedback must have one entry per option");
  }
  return issues;
}
