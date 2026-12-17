"use client";

import { useRef, useState } from "react";
import { toast } from "sonner";
import {
  reviewFlashcard,
  undoFlashcardReview,
} from "@/app/actions/flashcard-review";
import { setFlashcardsArchivedInReview } from "@/app/actions/flashcards";
import {
  countGrades,
  countRecoveredCards,
  useSessionReviews,
} from "@/components/flashcards/review/session-highlights";
import { useAppShellRefreshAfterReview } from "@/components/flashcards/review/use-app-shell-refresh-after-review";
import { useReviewStudyLater } from "@/components/flashcards/review/use-review-study-later";
import { useUnsavedReviewWrites } from "@/components/flashcards/review/use-unsaved-review-writes";
import {
  applyReviewedFlashcardToState,
  gradeFlashcardLocally,
  mergeFlashcardReviewStates,
  removeFlashcardsFromReviewState,
  replaceFlashcardInReviewState,
  restoreFlashcardToFront,
  shouldRefillFlashcardReviewState,
} from "@/features/flashcard-review/state";
import type {
  FlashcardReviewEntity,
  FlashcardReviewState,
  ReviewFlashcardResult,
} from "@/features/flashcard-review/types";
import type { ReviewGrade } from "@/features/flashcards/fsrs";
import { resolveActionErrorMessage } from "@/lib/server/server-action-errors";

interface UseFlashcardReviewControllerParams {
  initialState: FlashcardReviewState;
  folderId?: string;
  resetCardViewState: () => void;
  onWriteError?: () => void;
}

interface UndoableReview {
  cardId: string;
  reviewLogId: string;
  clientReviewId: string;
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
  const [isUndoPending, setIsUndoPending] = useState(false);
  const isPending = isUndoPending;
  const unsavedWrites = useUnsavedReviewWrites({
    folderId,
    onSettled: refillAfterSavesLand,
  });
  const latestReviewIdByCardRef = useRef(new Map<string, string>());
  const refillRequestIdRef = useRef(0);
  const isRefillingRef = useRef(false);
  const [isRefilling, setIsRefilling] = useState(false);
  const undoingReviewIdRef = useRef<string | null>(null);
  const [undoableReview, setUndoableReview] = useState<UndoableReview | null>(
    null,
  );
  const trackShellWrite = useAppShellRefreshAfterReview();

  const currentCard = reviewState.cards[0] ?? null;
  const nextCard = reviewState.cards[1] ?? null;
  const { toggleReviewCardStudyLater, pendingStudyLaterCount } =
    useReviewStudyLater({
      readReviewState: () => reviewStateRef.current,
      commitReturnedReviewState,
      onWriteError,
    });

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
      const requestId = refillRequestIdRef.current + 1;
      refillRequestIdRef.current = requestId;

      const nextState = await unsavedWrites.fetchReviewState();

      if (refillRequestIdRef.current !== requestId) {
        return;
      }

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
      // The card moved out of this session's scope; if the scope cannot be
      // re-read, drop it locally instead of leaving it as the current card.
      const nextState = await unsavedWrites
        .fetchReviewState()
        .catch(() =>
          removeFlashcardsFromReviewState(reviewStateRef.current, [
            updatedFlashcard.id,
          ]),
        );

      commitReviewState(nextState);
      resetCardViewState();
      return;
    }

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
    try {
      const nextState = await unsavedWrites.fetchReviewState();
      commitReviewState(nextState);
    } catch {
      commitReviewState(
        removeFlashcardsFromReviewState(reviewStateRef.current, [deletedId]),
      );
      toast.error("Review counts could not be refreshed.");
    }
    resetCardViewState();
  }

  function handleFlashcardReset(updatedFlashcard: FlashcardReviewEntity) {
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

  function handleToggleStudyLater() {
    if (!currentCard || isPending) {
      return;
    }

    toggleReviewCardStudyLater(currentCard);
  }

  // Archiving leaves the session at once; a failed save brings the card back.
  // The toast offers Undo, which unarchives the card and shows it again.
  function handleArchive() {
    if (!currentCard || isPending) {
      return;
    }

    const archivedCard = currentCard;
    commitReturnedReviewState(
      removeFlashcardsFromReviewState(reviewStateRef.current, [
        archivedCard.id,
      ]),
    );
    void saveArchive(archivedCard);

    if (shouldRefillFlashcardReviewState(reviewStateRef.current)) {
      void refillReviewState();
    }
  }

  async function saveArchive(archivedCard: FlashcardReviewEntity) {
    if (!(await persistArchived(archivedCard, true))) {
      commitReturnedReviewState(
        restoreFlashcardToFront(reviewStateRef.current, archivedCard),
      );
      onWriteError?.();
      return;
    }
    toast("Card archived", {
      action: {
        label: "Undo",
        onClick: () => void unarchive(archivedCard),
      },
    });
  }

  async function unarchive(archivedCard: FlashcardReviewEntity) {
    if (await persistArchived(archivedCard, false)) {
      commitReturnedReviewState(
        restoreFlashcardToFront(reviewStateRef.current, {
          ...archivedCard,
          studyLaterAt: null,
        }),
      );
    }
  }

  // Tracked like a grade, so refills skip the card while it saves and the
  // app shell and flashcard caches refresh once on exit.
  async function persistArchived(
    card: FlashcardReviewEntity,
    archived: boolean,
  ): Promise<boolean> {
    return trackShellWrite(
      unsavedWrites.run(card.id, crypto.randomUUID(), async () => {
        try {
          const result = await setFlashcardsArchivedInReview({
            ids: [card.id],
            archived,
          });
          if (result.success) return true;
          toast.error(resolveActionErrorMessage(result));
          return false;
        } catch {
          toast.error("Could not save the archive. Please try again.");
          return false;
        }
      }),
    );
  }

  function handleGrade(grade: ReviewGrade) {
    if (!currentCard || isPending) {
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
    void saveGrade(currentCard, grade);

    if (shouldRefillFlashcardReviewState(nextState)) {
      void refillReviewState();
    }
  }

  async function saveGrade(
    gradedCard: FlashcardReviewEntity,
    grade: ReviewGrade,
  ) {
    const clientReviewId = crypto.randomUUID();
    setLastRating({ id: clientReviewId, grade });
    latestReviewIdByCardRef.current.set(gradedCard.id, clientReviewId);
    // Counted at once, so the session summary never waits on the save.
    sessionReviews.add({
      id: clientReviewId,
      cardId: gradedCard.id,
      grade,
      relearning: gradedCard.state === "relearning",
    });

    // Server Actions run one at a time per client, so background saves still
    // reach the server in grading order.
    await trackShellWrite(
      unsavedWrites.run(gradedCard.id, clientReviewId, async () => {
        try {
          const result = await reviewFlashcard({
            id: gradedCard.id,
            grade,
            clientReviewId,
          });
          applySavedGrade(gradedCard, clientReviewId, result);
        } catch {
          applySavedGrade(gradedCard, clientReviewId, null);
        }
      }),
    );
  }

  // A refill fetched while grades were still saving drops those cards, so the
  // batch can come back without new ones. Once every save has landed the
  // server's batch is current; fetch again if the queue still runs short.
  function refillAfterSavesLand() {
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
      commitReturnedReviewState(
        restoreFlashcardToFront(reviewStateRef.current, gradedCard),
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
    setUndoableReview({
      cardId: result.reviewedCardId,
      reviewLogId: result.reviewLogId,
      clientReviewId,
    });
  }

  async function handleUndoReview() {
    if (!undoableReview) {
      return;
    }

    const { cardId, reviewLogId, clientReviewId } = undoableReview;
    if (undoingReviewIdRef.current === reviewLogId) {
      return;
    }

    undoingReviewIdRef.current = reviewLogId;
    setIsUndoPending(true);

    try {
      const result = await trackShellWrite(
        undoFlashcardReview({ id: cardId, reviewLogId }),
      );

      if (!result.success) {
        setUndoableReview(null);
        toast.error(resolveActionErrorMessage(result));
        return;
      }

      sessionReviews.remove(clientReviewId);
      setUndoableReview(null);
      refillRequestIdRef.current += 1;
      // Undo has already succeeded, even if refreshing the queue fails.
      const nextState = await unsavedWrites.fetchReviewState().catch(() => {
        toast.error("Review counts could not be refreshed.");
        return restoreFlashcardToFront(
          reviewStateRef.current,
          result.flashcard,
        );
      });
      // Cleared with the card it returns: the screen presents a card anew
      // whenever the rating changes, so clearing it first would show the
      // next card arrive again before the undone one does.
      setLastRating(null);
      commitReviewState(nextState);
      resetCardViewState();
    } catch {
      toast.error("Could not undo the review. Please try again.");
    } finally {
      undoingReviewIdRef.current = null;
      setIsUndoPending(false);
    }
  }

  return {
    reviewState,
    currentCard,
    nextCard,
    isPending,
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
    hasPendingWrites:
      unsavedWrites.pendingCount > 0 ||
      pendingStudyLaterCount > 0 ||
      isUndoPending,
    canUndoReview: undoableReview !== null && unsavedWrites.pendingCount === 0,
    // More cards are due than are queued and a refill or save is still in
    // flight, so an empty queue does not mean the session is done.
    isLoadingMoreCards:
      reviewState.cards.length === 0 &&
      reviewState.summary.dueCount > 0 &&
      (isRefilling || unsavedWrites.pendingCount > 0),
    handleGrade,
    handleToggleStudyLater,
    handleArchive,
    handleUndoReview,
    handleFlashcardUpdated,
    handleFlashcardDeleted,
    handleFlashcardReset,
  };
}
