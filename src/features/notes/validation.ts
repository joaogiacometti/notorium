import { z } from "zod";
import { LIMITS } from "@/lib/config/limits";
import {
  documentCharacterCount,
  richTextDocumentSchema,
} from "@/lib/editor/document";
import { countInternalAttachmentImages } from "@/lib/editor/document-content";

const noteContentSchema = richTextDocumentSchema
  .refine(
    (value) => documentCharacterCount(value) <= LIMITS.noteContentMax,
    "Content must be at most 100,000 characters.",
  )
  .refine(
    (value) =>
      countInternalAttachmentImages(value) <= LIMITS.maxAttachmentsPerNote,
    `Content can include at most ${LIMITS.maxAttachmentsPerNote} attachments.`,
  );

export const createNoteSchema = z.object({
  title: z
    .string()
    .min(1, "Title is required.")
    .max(
      LIMITS.noteTitleMax,
      `Title must be at most ${LIMITS.noteTitleMax} characters.`,
    ),
  content: noteContentSchema.optional(),
  folderId: z.string().min(1),
});

export type CreateNoteForm = z.infer<typeof createNoteSchema>;

export const editNoteSchema = z.object({
  id: z.string().min(1),
  title: z
    .string()
    .min(1, "Title is required.")
    .max(
      LIMITS.noteTitleMax,
      `Title must be at most ${LIMITS.noteTitleMax} characters.`,
    ),
  content: noteContentSchema.optional(),
});

export type EditNoteForm = z.infer<typeof editNoteSchema>;

export const deleteNoteSchema = z.object({
  id: z.string().min(1),
});

export type DeleteNoteForm = z.infer<typeof deleteNoteSchema>;
