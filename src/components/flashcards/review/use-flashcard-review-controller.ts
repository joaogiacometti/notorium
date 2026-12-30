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
import { isLearningDueLaterToday } from "@/features/flashcard-review/constants";
import {
  applyReviewedFlashcardToState,
  gradeFlashcardLocally,
  mergeFlashcardReviewStates,
  type ReviewCardRef,
  removeFlashcardsFromReviewState,
  rescheduleInReviewState,
  restoreFlashcardToFront,
  reviewCardKey,
  shouldRefillFlashcardReviewState,
  undoGradeLocally,
  updateFlashcardInReviewState,
} from "@/features/flashcard-review/state";
import type {
  FlashcardReviewEntity,
  FlashcardReviewState,
  ReviewFlashcardResult,
} from "@/features/flashcard-review/types";
import {
  getInitialFlashcardSchedulingState,
  type ReviewGrade,
} from "@/features/flashcards/fsrs";
import type { FlashcardEntity } from "@/features/flashcards/types";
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
  timeZone?: string;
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
  timeZone = "UTC",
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
    timeZone,
    readReviewState,
    // A refill fetched while grades were still saving drops those cards, so
    // the batch can come back without new ones. Once every save has landed the
    // server's batch is current; fetch again if the queue still runs short.
    onSettled: refillIfShort,
  });
  const latestReviewIdByCardRef = useRef(new Map<string, string>());
  const isRefillingRef = useRef(false);
  const [isRefilling, setIsRefilling] = useState(false);
  // Before showing "All caught up", verify with the server that no learning
  // card entered the learn-ahead window or rolled over during the session.
  const needsEndCheckRef = useRef(false);
  const [needsEndCheck, setNeedsEndCheck] = useState(false);
  const reviewUndo = useReviewUndo({
    runWrite: unsavedWrites.run,
    onUndo: ({ review, card }) => {
      // The undone grade's own save must no longer touch the card.
      latestReviewIdByCardRef.current.delete(reviewCardKey(card));
      sessionReviews.remove(review.id);
      setLastRating(null);
      clearEndCheck();
      commitReviewState(undoGradeLocally(reviewStateRef.current, card));
      resetCardViewState();
    },
    onUndoFailed: ({ review, card }) => {
      sessionReviews.add(review);
      void reloadWithoutCard(card);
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

  function clearEndCheck() {
    needsEndCheckRef.current = false;
    setNeedsEndCheck(false);
  }

  function requestEndCheck() {
    needsEndCheckRef.current = true;
    setNeedsEndCheck(true);
    void refillReviewState();
  }

  function commitReviewState(nextState: FlashcardReviewState) {
    reviewStateRef.current = nextState;
    setReviewState(nextState);
  }

  function commitReturnedReviewState(nextState: FlashcardReviewState) {
    const [shown] = reviewStateRef.current.cards;
    const [next] = nextState.cards;

    if (nextState.cards.length > 0) {
      clearEndCheck();
    }
    commitReviewState(nextState);

    if (shown?.id !== next?.id || shown?.part !== next?.part) {
      resetCardViewState();
    }
  }

  async function refillReviewState(retryCount = 0) {
    if (isRefillingRef.current) {
      return;
    }
    const checkingEndAtStart = needsEndCheckRef.current;
    isRefillingRef.current = true;
    setIsRefilling(true);
    let succeeded = false;

    try {
      const nextState = await unsavedWrites.fetchReviewState();
      succeeded = true;

      if (checkingEndAtStart) {
        clearEndCheck();
      }
      commitReviewState(
        mergeFlashcardReviewStates(
          reviewStateRef.current,
          nextState,
          new Date(),
          timeZone,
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
      if (succeeded && !checkingEndAtStart && needsEndCheckRef.current) {
        void refillReviewState(0);
      } else if (
        retryCount < 3 &&
        (shouldRefillFlashcardReviewState(reviewStateRef.current) ||
          needsEndCheckRef.current)
      ) {
        void refillReviewState(retryCount + 1);
      }
    }
  }

  async function handleFlashcardUpdated(updatedFlashcard: FlashcardEntity) {
    if (folderId && updatedFlashcard.folderId !== folderId) {
      // The card moved out of this session's scope.
      reviewUndo.forget(updatedFlashcard.id);
      await reloadWithoutCard({ id: updatedFlashcard.id });
      return;
    }

    reviewUndo.applyEdit(updatedFlashcard);
    commitReviewState(
      updateFlashcardInReviewState(reviewStateRef.current, updatedFlashcard),
    );
    resetCardViewState();
    // A blank or hidden area added in the edit is due now, and only the server
    // knows which of a card's questions comes up today.
    if (updatedFlashcard.type !== "basic") void refillReviewState();
  }

  async function handleFlashcardDeleted(deletedId: string) {
    reviewUndo.forget(deletedId);
    await reloadWithoutCard({ id: deletedId });
  }

  // The server's queue replaces the local one; if it cannot be read, the card
  // that no longer belongs is dropped locally.
  async function reloadWithoutCard(card: ReviewCardRef) {
    try {
      const nextState = await unsavedWrites.fetchReviewState();
      clearEndCheck();
      commitReviewState(nextState);
    } catch {
      commitReviewState(
        removeFlashcardsFromReviewState(reviewStateRef.current, [card]),
      );
      toast.error("Review counts could not be refreshed.");
    }
    resetCardViewState();
  }

  function handleFlashcardReset(flashcardId: string) {
    reviewUndo.forget(flashcardId);
    commitReviewState(
      rescheduleInReviewState(
        reviewStateRef.current,
        { id: flashcardId },
        getInitialFlashcardSchedulingState(),
      ),
    );
    resetCardViewState();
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
    checkQueueAfterAdvance();
  }

  function handleGrade(grade: ReviewGrade) {
    if (!currentCard) {
      return;
    }

    // Advance immediately from the locally scheduled card; the server result
    // replaces it once the background save lands.
    const reviewedAt = new Date();
    const graded = gradeFlashcardLocally(
      currentCard,
      grade,
      reviewStateRef.current.scheduler,
      reviewedAt,
    );
    const nextState = applyReviewedFlashcardToState(
      reviewStateRef.current,
      graded,
      reviewedAt,
      timeZone,
    );

    commitReviewState(nextState);
    resetCardViewState();
    saveGrade(
      currentCard,
      grade,
      isLearningDueLaterToday(graded, reviewedAt, timeZone)
        ? graded.dueAt
        : undefined,
    );

    checkQueueAfterAdvance();
  }

  function saveGrade(
    gradedCard: FlashcardReviewEntity,
    grade: ReviewGrade,
    learningLaterDueAt?: Date,
  ) {
    const clientReviewId = crypto.randomUUID();
    const cardKey = reviewCardKey(gradedCard);
    const { id, part } = gradedCard;
    setLastRating({ id: clientReviewId, grade });
    latestReviewIdByCardRef.current.set(cardKey, clientReviewId);
    // Counted at once, so the session summary never waits on the save.
    const review: SessionReview = {
      id: clientReviewId,
      cardKey,
      grade,
      relearning: gradedCard.state === "relearning",
    };
    sessionReviews.add(review);

    // Server Actions run one at a time per client, so background saves still
    // reach the server in grading order.
    const saved = unsavedWrites.run(
      { id, part },
      async () => {
        const result = await reviewFlashcard({
          id,
          part,
          grade,
          clientReviewId,
        }).catch(() => null);
        applySavedGrade(gradedCard, clientReviewId, result);
        return result?.success === true;
      },
      { learningLaterDueAt },
    );
    reviewUndo.add({ review, card: gradedCard, saved });
  }

  function checkQueueAfterAdvance() {
    const state = reviewStateRef.current;
    if (state.cards.length === 0 && state.summary.dueCount === 0) {
      requestEndCheck();
      return;
    }
    refillIfShort();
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
    if (
      latestReviewIdByCardRef.current.get(reviewCardKey(gradedCard)) !==
      clientReviewId
    ) {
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
      if (!refused) {
        clearEndCheck();
      }
      commitReturnedReviewState(
        refused
          ? removeFlashcardsFromReviewState(reviewStateRef.current, [
              gradedCard,
            ])
          : restoreFlashcardToFront(reviewStateRef.current, gradedCard),
      );
      onWriteError?.();
      return;
    }

    commitReviewState(
      rescheduleInReviewState(
        reviewStateRef.current,
        gradedCard,
        result.scheduling,
      ),
    );
  }

  const needsMoreCards =
    reviewState.cards.length === 0 &&
    (reviewState.summary.dueCount > 0 || needsEndCheck);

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
      needsMoreCards && !isRefilling
        ? () => void refillReviewState()
        : undefined,
    hasPendingWrites: unsavedWrites.pendingCount > 0,
    canUndoReview: reviewUndo.canUndo,
    // More cards are due (or the session-end re-check is still running), so
    // an empty queue does not mean the session is done.
    isLoadingMoreCards:
      needsMoreCards &&
      (isRefilling ||
        (reviewState.summary.dueCount > 0 && unsavedWrites.pendingCount > 0)),
    handleGrade,
    handleToggleStudyLater,
    handleArchive,
    handleUndoReview: reviewUndo.undo,
    handleFlashcardUpdated,
    handleFlashcardDeleted,
    handleFlashcardReset,
  };
}
