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
});

/** One stored question. `type` leaves room for other kinds, such as free response. */
const quizQuestionSchema = z.discriminatedUnion("type", [
  multipleChoiceQuestionSchema,
]);

export type QuizQuestion = z.infer<typeof quizQuestionSchema>;

/**
 * A quiz's questions as stored: one to the longest length's maximum, unique
 * ids, distinct options, and an answer key that points at one of them.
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
      for (const issue of multipleChoiceIssues(question)) {
        context.addIssue({ code: "custom", path: [index], message: issue });
      }
    });
  });

function multipleChoiceIssues(question: QuizQuestion): string[] {
  const issues: string[] = [];
  if (question.correctIndex >= question.options.length) {
    issues.push("The correct option index is out of range");
  }
  const folded = question.options.map((option) => option.toLowerCase());
  if (new Set(folded).size !== folded.length) {
    issues.push("Two options are the same");
  }
  return issues;
}
