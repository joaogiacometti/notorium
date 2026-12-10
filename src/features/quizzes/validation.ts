import { z } from "zod";
import { QUIZ_LENGTH_OPTIONS } from "@/features/quizzes/contract";
import { LIMITS } from "@/lib/config/limits";
import { bulkIdsSchema, idSchema } from "@/lib/validations/schemas";

const quizTitleSchema = z
  .string()
  .trim()
  .min(1, "Title is required.")
  .max(
    LIMITS.quizTitleMax,
    `Title must be at most ${LIMITS.quizTitleMax} characters.`,
  );

/**
 * One quiz generation: the notes it reads, from the folder's subtree, and its
 * length. An empty title lets the model name the quiz.
 *
 * @example generateQuizRequestSchema.parse({ folderId, noteIds, length: "medium" });
 */
export const generateQuizRequestSchema = z.strictObject({
  folderId: idSchema,
  noteIds: bulkIdsSchema.max(LIMITS.quizSourceNotesMax),
  length: z.enum(QUIZ_LENGTH_OPTIONS),
  title: z.string().trim().max(LIMITS.quizTitleMax).optional(),
});

export type GenerateQuizRequest = z.infer<typeof generateQuizRequestSchema>;

export const renameQuizSchema = z.object({
  id: idSchema,
  title: quizTitleSchema,
});

export type RenameQuizForm = z.infer<typeof renameQuizSchema>;

export const quizTitleFormSchema = renameQuizSchema.pick({ title: true });

export const deleteQuizSchema = z.object({ id: idSchema });

export type DeleteQuizForm = z.infer<typeof deleteQuizSchema>;

export const removeQuizQuestionSchema = z.object({
  id: idSchema,
  questionId: idSchema,
});

export type RemoveQuizQuestionForm = z.infer<typeof removeQuizQuestionSchema>;
