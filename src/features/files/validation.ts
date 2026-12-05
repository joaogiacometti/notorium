import { z } from "zod";
import { LIMITS } from "@/lib/config/limits";
import { validationMessage } from "@/lib/validations/validation-messages";

const fileTitleSchema = z
  .string()
  .trim()
  .min(1, validationMessage("Validation.files.titleRequired"))
  .max(
    LIMITS.fileTitleMax,
    validationMessage("Validation.files.titleMaxLength"),
  );

const fileNameSchema = z.string().min(1).max(LIMITS.fileNameMax);

export const prepareFileUploadSchema = z.object({
  folderId: z.string().min(1),
  fileName: fileNameSchema,
  sizeBytes: z.number().int().positive(),
});

export type PrepareFileUploadForm = z.infer<typeof prepareFileUploadSchema>;

export const createFileSchema = z.object({
  folderId: z.string().min(1),
  title: fileTitleSchema,
  fileName: fileNameSchema,
  blobPathname: z.string().min(1).max(512),
});

export type CreateFileForm = z.infer<typeof createFileSchema>;

export const renameFileSchema = z.object({
  id: z.string().min(1),
  title: fileTitleSchema,
});

export type RenameFileForm = z.infer<typeof renameFileSchema>;

export const deleteFileSchema = z.object({
  id: z.string().min(1),
});

export type DeleteFileForm = z.infer<typeof deleteFileSchema>;

export const saveFileReadingPageSchema = z.object({
  id: z.string().min(1),
  page: z.number().int().min(1),
  pageCount: z.number().int().min(1),
});

export type SaveFileReadingPageForm = z.infer<typeof saveFileReadingPageSchema>;

/** An EPUB's position: its CFI, and how far through the book it is. */
export const saveFileReadingLocationSchema = z.object({
  id: z.string().min(1),
  location: z.string().startsWith("epubcfi(").max(LIMITS.fileLocationMax),
  progress: z.number().min(0).max(1),
});

export type SaveFileReadingLocationForm = z.infer<
  typeof saveFileReadingLocationSchema
>;

/** Title-only client form for the Rename dialog. */
export const fileTitleFormSchema = renameFileSchema.pick({ title: true });

/** Client form for the Add file dialog; the file is checked separately. */
export const addFileFormSchema = createFileSchema.pick({
  folderId: true,
  title: true,
});

export type AddFileFormValues = z.infer<typeof addFileFormSchema>;
