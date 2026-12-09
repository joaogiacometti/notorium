import { z } from "zod";
import { createFlashcardSchema } from "@/features/flashcards/validation";
import { LIMITS } from "@/lib/config/limits";
import { bulkIdsSchema, idSchema } from "@/lib/validations/schemas";

export const mergeFlashcardsSchema = z
  .object({
    keepId: idSchema,
    // The kept card plus its duplicates make at most one merge group.
    duplicateIds: bulkIdsSchema.max(LIMITS.flashcardTriageMergeMax - 1),
    /** The merged card's content, saved on the kept card. */
    card: createFlashcardSchema,
  })
  .refine((data) => !data.duplicateIds.includes(data.keepId), {
    message: "The kept card cannot also be a duplicate",
  });

export type MergeFlashcardsForm = z.infer<typeof mergeFlashcardsSchema>;

export const replaceFlashcardSchema = z.object({
  cardId: idSchema,
  /** The new cards, one or several when the card is split. */
  cards: z
    .array(createFlashcardSchema)
    .min(1)
    .max(LIMITS.flashcardTriageSplitMax),
});

export type ReplaceFlashcardForm = z.infer<typeof replaceFlashcardSchema>;
