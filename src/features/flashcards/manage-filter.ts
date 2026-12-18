import { z } from "zod";

export const flashcardManageFilterSchema = z.enum([
  "studyLater",
  "struggling",
  "archived",
  "all",
]);

/**
 * Which cards the manage table lists. No filter means the default: active
 * cards (not archived). `all` adds archived cards back.
 */
export type FlashcardManageFilter = z.infer<typeof flashcardManageFilterSchema>;

/**
 * Resolves a raw `filter` search param, dropping unknown values.
 *
 * Example: resolveFlashcardManageFilter("studyLater") // "studyLater"
 */
export function resolveFlashcardManageFilter(
  filter: string | undefined,
): FlashcardManageFilter | undefined {
  const parsed = flashcardManageFilterSchema.safeParse(filter);
  return parsed.success ? parsed.data : undefined;
}
