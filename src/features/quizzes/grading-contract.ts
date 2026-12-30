import { z } from "zod";
import type { QuizVerdict } from "@/features/quizzes/contract";
import { LIMITS } from "@/lib/config/limits";
import { idSchema } from "@/lib/validations/schemas";

/** The tool whose call is the model's only answer to a grading request. */
export const QUIZ_GRADE_TOOL_NAME = "gradeAnswer";

const previousTrySchema = z.strictObject({
  answer: z.string().trim().min(1).max(LIMITS.quizWrittenAnswerMaxChars),
  verdict: z.enum(["correct", "partial", "incorrect"]),
  feedback: z.string().trim().max(LIMITS.quizGradeFeedbackMaxChars),
});

export type QuizPreviousTry = z.infer<typeof previousTrySchema>;

/**
 * One written answer to grade. The server reads the question, its model
 * answer, and its key points from the user's saved quiz; the client sends
 * only what the student wrote, which try it is, and optional prior tries so
 * later hints progress without repeating earlier feedback.
 *
 * @example quizGradeRequestSchema.parse({ intent: "grade-quiz-answer", quizId, questionId, answer, attempt: 1 });
 */
export const quizGradeRequestSchema = z.strictObject({
  intent: z.literal("grade-quiz-answer"),
  quizId: idSchema,
  questionId: idSchema,
  answer: z.string().trim().min(1).max(LIMITS.quizWrittenAnswerMaxChars),
  attempt: z.number().int().positive(),
  previousTries: z
    .array(previousTrySchema)
    .max(LIMITS.quizPreviousTriesMax)
    .optional(),
});

export type QuizGradeRequest = z.infer<typeof quizGradeRequestSchema>;

/** A grading request without its routing field, as features pass it on. */
export type QuizGradeInput = Omit<QuizGradeRequest, "intent">;

/** The grading tool's output: the verdict and feedback for the student. */
export interface QuizGrade {
  verdict: QuizVerdict;
  feedback: string;
}
