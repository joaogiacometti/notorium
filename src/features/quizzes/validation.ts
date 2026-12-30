import { z } from "zod";
import {
  DEFAULT_QUIZ_DIFFICULTY,
  DEFAULT_QUIZ_FORMAT,
  QUIZ_DIFFICULTY_OPTIONS,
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

const extractedFileSchema = z.strictObject({
  id: idSchema,
  text: z.string().max(LIMITS.quizMaterialMaxChars),
});

/**
 * One quiz generation: the notes, PDFs, and EPUBs it reads, from the folder's
 * subtree, its length, question format, difficulty, and optional focus. File
 * text comes from the browser, which reads the file. An empty title lets the
 * model name the quiz.
 *
 * @example generateQuizRequestSchema.parse({ folderId, noteIds, pdfs: [], epubs: [], length: "medium", format: "auto", difficulty: "balanced" });
 */
export const generateQuizRequestSchema = z
  .strictObject({
    folderId: idSchema,
    noteIds: uniqueIdsSchema.max(LIMITS.quizSourceNotesMax),
    pdfs: z
      .array(extractedFileSchema)
      .max(LIMITS.quizSourcePdfsMax)
      .refine(
        (pdfs) => uniqueIdsSchema.safeParse(pdfs.map((pdf) => pdf.id)).success,
        "IDs must be unique",
      ),
    epubs: z
      .array(extractedFileSchema)
      .max(LIMITS.quizSourceEpubsMax)
      .refine(
        (epubs) =>
          uniqueIdsSchema.safeParse(epubs.map((epub) => epub.id)).success,
        "IDs must be unique",
      )
      .default([]),
    length: z.enum(QUIZ_LENGTH_OPTIONS),
    // Defaulted so a tab loaded before a control existed still generates.
    format: z.enum(QUIZ_FORMAT_OPTIONS).default(DEFAULT_QUIZ_FORMAT),
    difficulty: z
      .enum(QUIZ_DIFFICULTY_OPTIONS)
      .default(DEFAULT_QUIZ_DIFFICULTY),
    focus: z.string().trim().max(LIMITS.quizFocusMaxChars).optional(),
    title: z.string().trim().max(LIMITS.quizTitleMax).optional(),
  })
  .refine(
    (request) =>
      request.noteIds.length + request.pdfs.length + request.epubs.length > 0,
    "Select at least one note, PDF, or book.",
  )
  // The whole file selection fits the material limit; the server re-checks
  // it together with note text before building the prompt.
  .refine(
    (request) =>
      request.pdfs.reduce((total, pdf) => total + pdf.text.length, 0) +
        request.epubs.reduce((total, epub) => total + epub.text.length, 0) <=
      LIMITS.quizMaterialMaxChars,
    "Selected files are too long.",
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
