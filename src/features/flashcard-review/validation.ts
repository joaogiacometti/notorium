import { z } from "zod";
import { reviewGradeValues } from "@/features/flashcards/fsrs";
import { LIMITS } from "@/lib/config/limits";
import { idSchema } from "@/lib/validations/schemas";

export const reviewGradeSchema = z.enum(reviewGradeValues);

/** One question of a flashcard; see `flashcardParts`. */
const reviewedPartSchema = z.object({
  id: idSchema,
  part: z.number().int().positive(),
});

export const reviewFlashcardSchema = reviewedPartSchema.extend({
  grade: reviewGradeSchema,
  clientReviewId: z.string().min(1).optional(),
});

export type ReviewFlashcardForm = z.infer<typeof reviewFlashcardSchema>;

export const undoFlashcardReviewSchema = reviewedPartSchema.extend({
  clientReviewId: z.string().min(1),
});

export type UndoFlashcardReviewForm = z.infer<typeof undoFlashcardReviewSchema>;

export const flashcardReviewStateQuerySchema = z.object({
  folderId: idSchema.optional(),
  limit: z.number().int().positive().max(LIMITS.reviewDueLimitMax).optional(),
});

export type FlashcardReviewStateQueryInput = z.infer<
  typeof flashcardReviewStateQuerySchema
>;
