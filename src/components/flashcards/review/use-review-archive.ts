"use client";

import { toast } from "sonner";
import { setFlashcardsArchivedInReview } from "@/app/actions/flashcards";
import { showUndoToast } from "@/components/flashcards/shared/show-undo-toast";
import {
  type ReviewCardRef,
  removeFlashcardsFromReviewState,
  restoreFlashcardToFront,
} from "@/features/flashcard-review/state";
import type {
  FlashcardReviewEntity,
  FlashcardReviewState,
} from "@/features/flashcard-review/types";
import { resolveActionErrorMessage } from "@/lib/server/server-action-errors";

interface UseReviewArchiveParams {
  readReviewState: () => FlashcardReviewState;
  commitReturnedReviewState: (nextState: FlashcardReviewState) => void;
  /** Tracks a write to a card until it lands, like a grade's. */
  runWrite: <T>(card: ReviewCardRef, write: () => Promise<T>) => Promise<T>;
  onWriteError?: () => void;
}

/**
 * Archives a review card optimistically: the card leaves the queue and a toast
 * offers Undo at once, while the save runs in the background. Undo brings the
 * card back just as fast. A failed save puts the queue back with a toast.
 *
 * @example
 * const { archiveReviewCard } = useReviewArchive({ readReviewState, commitReturnedReviewState, runWrite });
 * archiveReviewCard(currentCard);
 */
export function useReviewArchive({
  readReviewState,
  commitReturnedReviewState,
  runWrite,
  onWriteError,
}: UseReviewArchiveParams) {
  // Resolves to the message to show when the save fails, or null once saved.
  function saveArchived(
    cardId: string,
    archived: boolean,
  ): Promise<string | null> {
    return runWrite({ id: cardId }, async () => {
      try {
        const result = await setFlashcardsArchivedInReview({
          ids: [cardId],
          archived,
        });
        return result.success ? null : resolveActionErrorMessage(result);
      } catch {
        return archived
          ? "Could not save the archive. Please try again."
          : "Could not undo the archive.";
      }
    });
  }

  // In queue order, so the card the learner was on ends up in front.
  function returnCards(cards: FlashcardReviewEntity[]) {
    commitReturnedReviewState(
      cards.reduceRight(restoreFlashcardToFront, readReviewState()),
    );
  }

  function removeCard(cardId: string) {
    commitReturnedReviewState(
      removeFlashcardsFromReviewState(readReviewState(), [{ id: cardId }]),
    );
  }

  function archiveReviewCard(card: FlashcardReviewEntity) {
    let undone = false;
    // Archiving takes out every queued question of the card, not only this one.
    const queued = readReviewState().cards.filter(({ id }) => id === card.id);
    removeCard(card.id);
    const archiveSave = saveArchived(card.id, true);
    const toastId = showUndoToast("Card archived", () => {
      undone = true;
      void undoArchive(card.id, queued, archiveSave);
    });

    void archiveSave.then((error) => {
      // An archive undone before it failed already has its card back.
      if (error === null || undone) return;
      toast.dismiss(toastId);
      toast.error(error);
      returnCards(queued);
      onWriteError?.();
    });
  }

  async function undoArchive(
    cardId: string,
    queued: FlashcardReviewEntity[],
    archiveSave: Promise<string | null>,
  ) {
    // Archiving clears the study-later mark, as the server does.
    returnCards(queued.map((card) => ({ ...card, studyLaterAt: null })));
    // Server Actions run one at a time per client, so this lands after the
    // archive even when that is still saving.
    const error = await saveArchived(cardId, false);
    // If the archive never landed either, the card belongs in the queue.
    if (error === null || (await archiveSave) !== null) return;
    toast.error(error);
    removeCard(cardId);
  }

  return { archiveReviewCard };
}
