"use server";

import {
  reviewFlashcardForUser,
  undoFlashcardReviewForUser,
} from "@/features/flashcard-review/mutations";
import type {
  ReviewFlashcardResult,
  UndoFlashcardReviewResult,
} from "@/features/flashcard-review/types";
import {
  type ReviewFlashcardForm,
  reviewFlashcardSchema,
  type UndoFlashcardReviewForm,
  undoFlashcardReviewSchema,
} from "@/features/flashcard-review/validation";
import { requireSession } from "@/lib/auth/auth";
import {
  runValidatedAction,
  runValidatedUserAction,
} from "@/lib/server/action-runner";

// Grades and undo deliberately skip `revalidateAppShell`; the review client
// refreshes the sidebar once the session settles. See
// `use-app-shell-refresh-after-review.ts`.
export async function reviewFlashcard(
  data: ReviewFlashcardForm,
): Promise<ReviewFlashcardResult> {
  return runValidatedAction(
    "flashcard-review.reviewFlashcard",
    reviewFlashcardSchema,
    data,
    "flashcards.review.invalidData",
    async (parsedData) => {
      const { user } = await requireSession();
      return reviewFlashcardForUser(user.id, parsedData, user.timeZone);
    },
  );
}

export async function undoFlashcardReview(
  data: UndoFlashcardReviewForm,
): Promise<UndoFlashcardReviewResult> {
  return runValidatedUserAction(
    "flashcard-review.undoFlashcardReview",
    undoFlashcardReviewSchema,
    data,
    "flashcards.review.invalidData",
    async (userId, parsedData) =>
      undoFlashcardReviewForUser(userId, parsedData),
  );
}
