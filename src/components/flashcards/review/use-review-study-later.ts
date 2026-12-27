"use client";

import { toast } from "sonner";
import { setFlashcardStudyLater } from "@/app/actions/flashcards";
import {
  type ReviewCardRef,
  setFlashcardStudyLaterInState,
} from "@/features/flashcard-review/state";
import type {
  FlashcardReviewEntity,
  FlashcardReviewState,
} from "@/features/flashcard-review/types";
import { resolveActionErrorMessage } from "@/lib/server/server-action-errors";

interface UseReviewStudyLaterParams {
  readReviewState: () => FlashcardReviewState;
  commitReturnedReviewState: (nextState: FlashcardReviewState) => void;
  /** Tracks a write to a card until it lands, like a grade's. */
  runWrite: <T>(card: ReviewCardRef, write: () => Promise<T>) => Promise<T>;
  onWriteError?: () => void;
}

/**
 * Toggles a review card's study-later mark optimistically: marking sends the
 * card to the end of the queue at once, the save runs in the background, and
 * a failed save puts the previous mark back with a toast.
 *
 * @example
 * const studyLater = useReviewStudyLater({ readReviewState, commitReturnedReviewState, runWrite });
 * studyLater.toggleReviewCardStudyLater(currentCard);
 */
export function useReviewStudyLater({
  readReviewState,
  commitReturnedReviewState,
  runWrite,
  onWriteError,
}: UseReviewStudyLaterParams) {
  // Only the marked/unmarked side matters: a save that confirms the side the
  // queue already shows is a no-op, while one landing after the card's own
  // grade result replaced the optimistic mark re-applies it.
  function applyStudyLater(cardId: string, studyLaterAt: Date | null) {
    const state = readReviewState();
    const card = state.cards.find((queued) => queued.id === cardId);
    if (!card || (card.studyLaterAt === null) === (studyLaterAt === null)) {
      return;
    }

    commitReturnedReviewState(
      setFlashcardStudyLaterInState(state, cardId, studyLaterAt),
    );
  }

  function toggleReviewCardStudyLater(card: FlashcardReviewEntity) {
    const studyLaterAt = card.studyLaterAt ? null : new Date();
    applyStudyLater(card.id, studyLaterAt);
    void saveStudyLater(card, studyLaterAt !== null);
  }

  async function saveStudyLater(
    card: FlashcardReviewEntity,
    studyLater: boolean,
  ) {
    const result = await runWrite({ id: card.id }, () =>
      setFlashcardStudyLater({ id: card.id, studyLater }).catch(() => null),
    );
    if (result?.success) {
      applyStudyLater(card.id, result.studyLaterAt);
      return;
    }
    toast.error(
      result
        ? resolveActionErrorMessage(result)
        : "Could not save Study later. Please try again.",
    );
    applyStudyLater(card.id, card.studyLaterAt);
    onWriteError?.();
  }

  return { toggleReviewCardStudyLater };
}
