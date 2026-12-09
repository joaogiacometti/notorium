"use server";

import type { MergeFlashcardsResult } from "@/features/flashcard-triage/contract";
import {
  mergeFlashcardsForUser,
  replaceFlashcardForUser,
} from "@/features/flashcard-triage/mutations";
import {
  type MergeFlashcardsForm,
  mergeFlashcardsSchema,
  type ReplaceFlashcardForm,
  replaceFlashcardSchema,
} from "@/features/flashcard-triage/validation";
import type { CreateFlashcardsResult } from "@/features/flashcards/types";
import { runValidatedUserAction } from "@/lib/server/action-runner";
import { revalidateAppShell } from "@/lib/server/revalidate-views";

/** Merge duplicates into one card with the content the user saved. */
export async function mergeFlashcards(
  data: MergeFlashcardsForm,
): Promise<MergeFlashcardsResult> {
  const result = await runValidatedUserAction(
    "flashcards.mergeFlashcards",
    mergeFlashcardsSchema,
    data,
    "flashcards.invalidData",
    async (userId, parsedData) => mergeFlashcardsForUser(userId, parsedData),
  );

  if (result.success) {
    revalidateAppShell();
  }

  return result;
}

/** Replace a card with the cards it was rewritten into, archiving it. */
export async function replaceFlashcard(
  data: ReplaceFlashcardForm,
): Promise<CreateFlashcardsResult> {
  const result = await runValidatedUserAction(
    "flashcards.replaceFlashcard",
    replaceFlashcardSchema,
    data,
    "flashcards.invalidData",
    async (userId, parsedData) => replaceFlashcardForUser(userId, parsedData),
  );

  if (result.success) {
    revalidateAppShell();
  }

  return result;
}
