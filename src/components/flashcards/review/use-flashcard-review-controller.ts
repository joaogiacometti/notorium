"use client";

import { useRef, useState } from "react";
import { toast } from "sonner";
import { reviewFlashcard } from "@/app/actions/flashcard-review";
import {
  countGrades,
  countRecoveredCards,
  type SessionReview,
  useSessionReviews,
} from "@/components/flashcards/review/session-highlights";
import { useReviewArchive } from "@/components/flashcards/review/use-review-archive";
import { useReviewStudyLater } from "@/components/flashcards/review/use-review-study-later";
import { useReviewUndo } from "@/components/flashcards/review/use-review-undo";
import { useUnsavedReviewWrites } from "@/components/flashcards/review/use-unsaved-review-writes";
import {
  applyReviewedFlashcardToState,
  gradeFlashcardLocally,
  mergeFlashcardReviewStates,
  removeFlashcardsFromReviewState,
  replaceFlashcardInReviewState,
  restoreFlashcardToFront,
  shouldRefillFlashcardReviewState,
  undoGradeLocally,
} from "@/features/flashcard-review/state";
import type {
  FlashcardReviewEntity,
  FlashcardReviewState,
  ReviewFlashcardResult,
} from "@/features/flashcard-review/types";
import type { ReviewGrade } from "@/features/flashcards/fsrs";
import { resolveActionErrorMessage } from "@/lib/server/server-action-errors";

// Grades the server will keep refusing: the card is gone, archived, or was
// graded elsewhere. It leaves the queue instead of returning for a retry.
const refusedGradeErrors: ReadonlySet<string> = new Set([
  "flashcards.review.archived",
  "flashcards.review.notDue",
  "flashcards.review.notFound",
]);

interface UseFlashcardReviewControllerParams {
  initialState: FlashcardReviewState;
  folderId?: string;
  resetCardViewState: () => void;
  onWriteError?: () => void;
}

/**
 * Owns the due-review session state machine: the working card batch,
 * optimistic apply on edit/delete/reset/study later/archive, optimistic
 * grading with background saves, background refill, and undo.
 *
 * @example
 * const controller = useFlashcardReviewController({
 *   initialState,
 *   folderId,
 *   resetCardViewState,
 * });
 */
export function useFlashcardReviewController({
  initialState,
  folderId,
  resetCardViewState,
  onWriteError,
}: UseFlashcardReviewControllerParams) {
  const [reviewState, setReviewState] = useState(initialState);
  const reviewStateRef = useRef(initialState);
  const sessionReviews = useSessionReviews();
  const [lastRating, setLastRating] = useState<{
    id: string;
    grade: ReviewGrade;
  } | null>(null);
  const unsavedWrites = useUnsavedReviewWrites({
    folderId,
    readReviewState,
    // A refill fetched while grades were still saving drops those cards, so
    // the batch can come back without new ones. Once every save has landed the
    // server's batch is current; fetch again if the queue still runs short.
    onSettled: refillIfShort,
  });
  const latestReviewIdByCardRef = useRef(new Map<string, string>());
  const isRefillingRef = useRef(false);
  const [isRefilling, setIsRefilling] = useState(false);
  const reviewUndo = useReviewUndo({
    runWrite: unsavedWrites.run,
    onUndo: ({ review, card }) => {
      // The undone grade's own save must no longer touch the card.
      latestReviewIdByCardRef.current.delete(card.id);
      sessionReviews.remove(review.id);
      setLastRating(null);
      commitReviewState(undoGradeLocally(reviewStateRef.current, card));
      resetCardViewState();
    },
    onUndoFailed: ({ review, card }) => {
      sessionReviews.add(review);
      void reloadWithoutCard(card.id);
    },
  });

  const currentCard = reviewState.cards[0] ?? null;
  const nextCard = reviewState.cards[1] ?? null;
  const { toggleReviewCardStudyLater } = useReviewStudyLater({
    readReviewState,
    commitReturnedReviewState,
    runWrite: unsavedWrites.run,
    onWriteError,
  });
  const { archiveReviewCard } = useReviewArchive({
    readReviewState,
    commitReturnedReviewState,
    runWrite: unsavedWrites.run,
    onWriteError,
  });

  function readReviewState() {
    return reviewStateRef.current;
  }

  function commitReviewState(nextState: FlashcardReviewState) {
    reviewStateRef.current = nextState;
    setReviewState(nextState);
  }

  function commitReturnedReviewState(nextState: FlashcardReviewState) {
    const currentCardId = reviewStateRef.current.cards[0]?.id;
    const nextCardId = nextState.cards[0]?.id;

    commitReviewState(nextState);

    if (currentCardId !== nextCardId) {
      resetCardViewState();
    }
  }

  async function refillReviewState(retryCount = 0) {
    if (isRefillingRef.current) {
      return;
    }
    isRefillingRef.current = true;
    setIsRefilling(true);

    try {
      const nextState = await unsavedWrites.fetchReviewState();

      commitReviewState(
        mergeFlashcardReviewStates(
          reviewStateRef.current,
          nextState,
          new Date(),
        ),
      );
    } catch {
      // The finally block retries while the queue still needs cards; only
      // report once the last retry has failed.
      if (retryCount >= 3) {
        toast.error("Could not load more cards. Please try again.");
      }
    } finally {
      isRefillingRef.current = false;
      setIsRefilling(false);
      if (
        shouldRefillFlashcardReviewState(reviewStateRef.current) &&
        retryCount < 3
      ) {
        void refillReviewState(retryCount + 1);
      }
    }
  }

  async function handleFlashcardUpdated(
    updatedFlashcard: FlashcardReviewState["cards"][number],
  ) {
    if (folderId && updatedFlashcard.folderId !== folderId) {
      // The card moved out of this session's scope.
      reviewUndo.forget(updatedFlashcard.id);
      await reloadWithoutCard(updatedFlashcard.id);
      return;
    }

    replaceCard(updatedFlashcard);
  }

  function replaceCard(updatedFlashcard: FlashcardReviewEntity) {
    const previous = reviewStateRef.current.cards.find(
      (card) => card.id === updatedFlashcard.id,
    );
    // A card moved within scope drops its stale path; the label then comes
    // from the session's folder list.
    const moved = previous && previous.folderId !== updatedFlashcard.folderId;
    commitReviewState(
      replaceFlashcardInReviewState(
        reviewStateRef.current,
        moved
          ? { ...updatedFlashcard, folderPath: undefined }
          : updatedFlashcard,
      ),
    );
    resetCardViewState();
  }

  async function handleFlashcardDeleted(deletedId: string) {
    reviewUndo.forget(deletedId);
    await reloadWithoutCard(deletedId);
  }

  // The server's queue replaces the local one; if it cannot be read, the card
  // that no longer belongs is dropped locally.
  async function reloadWithoutCard(cardId: string) {
    try {
      const nextState = await unsavedWrites.fetchReviewState();
      commitReviewState(nextState);
    } catch {
      commitReviewState(
        removeFlashcardsFromReviewState(reviewStateRef.current, [cardId]),
      );
      toast.error("Review counts could not be refreshed.");
    }
    resetCardViewState();
  }

  function handleFlashcardReset(updatedFlashcard: FlashcardReviewEntity) {
    reviewUndo.forget(updatedFlashcard.id);
    replaceCard(updatedFlashcard);
  }

  function handleToggleStudyLater() {
    if (!currentCard) {
      return;
    }

    toggleReviewCardStudyLater(currentCard);
  }

  function handleArchive() {
    if (!currentCard) {
      return;
    }

    reviewUndo.forget(currentCard.id);
    archiveReviewCard(currentCard);
    refillIfShort();
  }

  function handleGrade(grade: ReviewGrade) {
    if (!currentCard) {
      return;
    }

    // Advance immediately from the locally scheduled card; the server result
    // replaces it once the background save lands.
    const reviewedAt = new Date();
    const nextState = applyReviewedFlashcardToState(
      reviewStateRef.current,
      currentCard.id,
      gradeFlashcardLocally(
        currentCard,
        grade,
        reviewStateRef.current.scheduler,
        reviewedAt,
      ),
      reviewedAt,
    );

    commitReviewState(nextState);
    resetCardViewState();
    saveGrade(currentCard, grade);

    refillIfShort();
  }

  function saveGrade(gradedCard: FlashcardReviewEntity, grade: ReviewGrade) {
    const clientReviewId = crypto.randomUUID();
    setLastRating({ id: clientReviewId, grade });
    latestReviewIdByCardRef.current.set(gradedCard.id, clientReviewId);
    // Counted at once, so the session summary never waits on the save.
    const review: SessionReview = {
      id: clientReviewId,
      cardId: gradedCard.id,
      grade,
      relearning: gradedCard.state === "relearning",
    };
    sessionReviews.add(review);

    // Server Actions run one at a time per client, so background saves still
    // reach the server in grading order.
    const saved = unsavedWrites.run(gradedCard.id, async () => {
      const result = await reviewFlashcard({
        id: gradedCard.id,
        grade,
        clientReviewId,
      }).catch(() => null);
      applySavedGrade(gradedCard, clientReviewId, result);
      return result?.success === true;
    });
    reviewUndo.add({ review, card: gradedCard, saved });
  }

  function refillIfShort() {
    if (shouldRefillFlashcardReviewState(reviewStateRef.current)) {
      void refillReviewState();
    }
  }

  function applySavedGrade(
    gradedCard: FlashcardReviewEntity,
    clientReviewId: string,
    result: ReviewFlashcardResult | null,
  ) {
    if (!result?.success) sessionReviews.remove(clientReviewId);
    // A later grade of the same card supersedes this one's outcome.
    if (latestReviewIdByCardRef.current.get(gradedCard.id) !== clientReviewId) {
      return;
    }

    if (!result?.success) {
      setLastRating(null);
      toast.error(
        result
          ? resolveActionErrorMessage(result)
          : "Could not save the review. Please try again.",
      );
      const refused = result && refusedGradeErrors.has(result.errorCode);
      commitReturnedReviewState(
        refused
          ? removeFlashcardsFromReviewState(reviewStateRef.current, [
              gradedCard.id,
            ])
          : restoreFlashcardToFront(reviewStateRef.current, gradedCard),
      );
      onWriteError?.();
      return;
    }

    commitReviewState(
      replaceFlashcardInReviewState(reviewStateRef.current, {
        ...result.flashcard,
        folderName: gradedCard.folderName,
        folderPath: gradedCard.folderPath,
      }),
    );
  }

  return {
    reviewState,
    currentCard,
    nextCard,
    reviewCount: sessionReviews.reviews.length,
    recoveredCards: currentCard
      ? 0
      : countRecoveredCards(sessionReviews.reviews),
    gradeCounts: currentCard ? undefined : countGrades(sessionReviews.reviews),
    lastRating,
    retryRefill:
      !currentCard && reviewState.summary.dueCount > 0 && !isRefilling
        ? () => void refillReviewState()
        : undefined,
    hasPendingWrites: unsavedWrites.pendingCount > 0,
    canUndoReview: reviewUndo.canUndo,
    // More cards are due than are queued and a refill or save is still in
    // flight, so an empty queue does not mean the session is done.
    isLoadingMoreCards:
      reviewState.cards.length === 0 &&
      reviewState.summary.dueCount > 0 &&
      (isRefilling || unsavedWrites.pendingCount > 0),
    handleGrade,
    handleToggleStudyLater,
    handleArchive,
    handleUndoReview: reviewUndo.undo,
    handleFlashcardUpdated,
    handleFlashcardDeleted,
    handleFlashcardReset,
  };
}
