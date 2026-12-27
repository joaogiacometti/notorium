import { z } from "zod";
import { noteTitleSchema } from "@/features/notes/title-validation";
import { LIMITS } from "@/lib/config/limits";
import { documentCharacterCount } from "@/lib/editor/document";
import {
  documentImageSources,
  internalAttachmentPathnames,
} from "@/lib/editor/document-content";
import { richTextDocumentSchema } from "@/lib/editor/document-schema";

const noteContentSchema = richTextDocumentSchema
  .refine(
    (value) => documentCharacterCount(value) <= LIMITS.noteContentMax,
    "Content must be at most 100,000 characters.",
  )
  .refine(
    (value) =>
      internalAttachmentPathnames(documentImageSources(value)).length <=
      LIMITS.maxAttachmentsPerNote,
    `Content can include at most ${LIMITS.maxAttachmentsPerNote} attachments.`,
  );

export const createNoteSchema = z.object({
  title: noteTitleSchema,
  content: noteContentSchema.optional(),
  folderId: z.string().min(1),
});

export type CreateNoteForm = z.infer<typeof createNoteSchema>;

export const editNoteSchema = z.object({
  id: z.string().min(1),
  title: noteTitleSchema,
  content: noteContentSchema.optional(),
});

export type EditNoteForm = z.infer<typeof editNoteSchema>;

export const deleteNoteSchema = z.object({
  id: z.string().min(1),
});

export type DeleteNoteForm = z.infer<typeof deleteNoteSchema>;
