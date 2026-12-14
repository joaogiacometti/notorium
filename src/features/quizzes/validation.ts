import { z } from "zod";
import {
  DEFAULT_QUIZ_FORMAT,
  QUIZ_FORMAT_OPTIONS,
  QUIZ_LENGTH_OPTIONS,
} from "@/features/quizzes/contract";
import { LIMITS } from "@/lib/config/limits";
import { idSchema, uniqueIdsSchema } from "@/lib/validations/schemas";

const quizTitleSchema = z
  .string()
  .trim()
  .min(1, "Title is required.")
  .max(
    LIMITS.quizTitleMax,
    `Title must be at most ${LIMITS.quizTitleMax} characters.`,
  );

/**
 * One quiz generation: the notes and PDFs it reads, from the folder's subtree,
 * its length, and its question format. PDF text comes from the browser, which
 * reads the file. An empty title lets the model name the quiz.
 *
 * @example generateQuizRequestSchema.parse({ folderId, noteIds, pdfs: [], length: "medium", format: "auto" });
 */
export const generateQuizRequestSchema = z
  .strictObject({
    folderId: idSchema,
    noteIds: uniqueIdsSchema.max(LIMITS.quizSourceNotesMax),
    pdfs: z
      .array(
        z.strictObject({
          id: idSchema,
          text: z.string().max(LIMITS.quizMaterialMaxChars),
        }),
      )
      .max(LIMITS.quizSourcePdfsMax)
      .refine(
        (pdfs) => uniqueIdsSchema.safeParse(pdfs.map((pdf) => pdf.id)).success,
        "IDs must be unique",
      )
      // The whole selection fits the material limit; the server re-checks
      // it with note text before building the prompt.
      .refine(
        (pdfs) =>
          pdfs.reduce((total, pdf) => total + pdf.text.length, 0) <=
          LIMITS.quizMaterialMaxChars,
        "PDF text is too long.",
      ),
    length: z.enum(QUIZ_LENGTH_OPTIONS),
    // Defaulted so a tab loaded before the picker existed still generates.
    format: z.enum(QUIZ_FORMAT_OPTIONS).default(DEFAULT_QUIZ_FORMAT),
    title: z.string().trim().max(LIMITS.quizTitleMax).optional(),
  })
  .refine(
    (request) => request.noteIds.length + request.pdfs.length > 0,
    "Select at least one note or PDF.",
  );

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
