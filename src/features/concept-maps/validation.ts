import { z } from "zod";
import { conceptMapContentSchema } from "@/features/concept-maps/contract";
import { LIMITS } from "@/lib/config/limits";
import { idSchema } from "@/lib/validations/schemas";

const conceptMapTitleSchema = z
  .string()
  .trim()
  .min(1, "Title is required.")
  .max(
    LIMITS.conceptMapTitleMax,
    `Title must be at most ${LIMITS.conceptMapTitleMax} characters.`,
  );

/** A title on its own, for the rename dialog. */
export const conceptMapTitleFormSchema = z.object({
  title: conceptMapTitleSchema,
});

export const createConceptMapSchema = z.object({
  folderId: idSchema,
  title: conceptMapTitleSchema,
});

export type CreateConceptMapForm = z.infer<typeof createConceptMapSchema>;

export const renameConceptMapSchema = z.object({
  id: idSchema,
  title: conceptMapTitleSchema,
});

export type RenameConceptMapForm = z.infer<typeof renameConceptMapSchema>;

export const saveConceptMapSchema = z.object({
  id: idSchema,
  content: conceptMapContentSchema,
});

export type SaveConceptMapForm = z.infer<typeof saveConceptMapSchema>;

export const deleteConceptMapSchema = z.object({ id: idSchema });

export type DeleteConceptMapForm = z.infer<typeof deleteConceptMapSchema>;
