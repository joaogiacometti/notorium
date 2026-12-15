"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ReviewSessionDialogs } from "@/components/flashcards/review/review-session-dialogs";
import { ReviewSessionScreen } from "@/components/flashcards/review/review-session-screen";
import { useFlashcardReviewController } from "@/components/flashcards/review/use-flashcard-review-controller";
import { useFrontSpeech } from "@/components/flashcards/review/use-front-speech";
import { usePreloadCardImages } from "@/components/flashcards/review/use-preload-card-images";
import { useSessionCardView } from "@/components/flashcards/review/use-session-card-view";
import { useReviewExitTarget } from "@/components/shared/review-return-context";
import { useShortcutsDialogOpen } from "@/components/shortcuts/shortcuts-suspension-context";
import { useFlashcardReviewShortcuts } from "@/features/flashcard-review/shortcuts";
import type { FlashcardReviewState } from "@/features/flashcard-review/types";
import type { ReviewGrade } from "@/features/flashcards/fsrs";
import type { FolderEntity, FolderOption } from "@/features/folders/types";
import { runViewMotion } from "@/lib/ui/view-motion";

interface FlashcardReviewSessionProps {
  initialState: FlashcardReviewState;
  folders: Array<FolderEntity | FolderOption>;
  folderId?: string;
}

/**
 * Due-card review session page. Exiting waits for in-flight grade saves so the
 * page it returns to reflects every grade, falling back to the flashcards list
 * when opened directly.
 *
 * @example
 * <FlashcardReviewSession initialState={state} folders={folders} />
 */
export function FlashcardReviewSession({
  initialState,
  folders,
  folderId,
}: Readonly<FlashcardReviewSessionProps>) {
  const router = useRouter();
  const getReviewExitTarget = useReviewExitTarget();
  const shortcutsSuspended = useShortcutsDialogOpen();
  const [exitRequested, setExitRequested] = useState(false);
  const hasExitedRef = useRef(false);
  const deletedCardIdsRef = useRef(new Set<string>());
  const {
    revealed,
    setRevealed,
    editing,
    setEditing,
    deleteOpen,
    setDeleteOpen,
    resetOpen,
    setResetOpen,
    isDialogOpen,
    resetCardViewState,
  } = useSessionCardView();

  const controller = useFlashcardReviewController({
    initialState,
    folderId,
    resetCardViewState,
  });
  const { reviewState, currentCard, nextCard, hasPendingWrites } = controller;
  const { dueCount } = reviewState.summary;
  // The session's size: what was due on entry, grown if the queue outgrows
  // it. Progress is the share done, so the bar starts empty however large the
  // deck is, and steps back when a card returns (undo, a failed save).
  const [sessionSize, setSessionSize] = useState(dueCount);
  if (dueCount > sessionSize) setSessionSize(dueCount);
  usePreloadCardImages(currentCard, nextCard);

  useEffect(() => {
    if (!exitRequested || hasPendingWrites || hasExitedRef.current) {
      return;
    }

    hasExitedRef.current = true;
    const target = getReviewExitTarget({
      folderId,
      deletedCardIds: deletedCardIdsRef.current,
    });
    if (target.kind === "back") {
      router.back();
    } else {
      router.replace(target.href);
    }
  }, [exitRequested, hasPendingWrites, router, folderId, getReviewExitTarget]);

  const isPending = controller.isPending || exitRequested;
  const frontSpeech = useFrontSpeech(currentCard);
  // The graded card is stamped with its grade and drops back toward its side
  // (Again/Hard left, Good/Easy right) before the next one rises.
  const handleGrade = (grade: ReviewGrade) =>
    runViewMotion("review-exit", grade, () => controller.handleGrade(grade));
  useFlashcardReviewShortcuts({
    shortcutsSuspended,
    revealed,
    hasCurrentCard: currentCard !== null,
    canUndoReview: controller.canUndoReview,
    isPending,
    isDialogOpen,
    onReveal: () => setRevealed(true),
    onEdit: () => setEditing(true),
    onDelete: () => setDeleteOpen(true),
    onReset: () => setResetOpen(true),
    onUndo: controller.handleUndoReview,
    onToggleStudyLater: controller.handleToggleStudyLater,
    onArchive: controller.handleArchive,
    onSpeak: frontSpeech.status === "ready" ? frontSpeech.speak : undefined,
    onGrade: handleGrade,
    onExit: () => setExitRequested(true),
  });

  return (
    <>
      <ReviewSessionScreen
        currentCard={currentCard}
        headerText={getDueReviewHeaderText(dueCount)}
        folders={folders}
        progress={sessionSize > 0 ? (sessionSize - dueCount) / sessionSize : 0}
        revealed={revealed}
        frontSpeech={frontSpeech}
        isPending={isPending}
        onReveal={() => setRevealed(true)}
        onGrade={handleGrade}
        canUndoReview={controller.canUndoReview}
        savedReviews={controller.savedReviews}
        recoveredCards={controller.recoveredCards}
        gradeCounts={controller.gradeCounts}
        lastRating={controller.lastRating}
        onRetry={controller.retryRefill}
        saving={hasPendingWrites}
        isLoadingMoreCards={controller.isLoadingMoreCards}
        onUndoReview={controller.handleUndoReview}
        onExit={() => setExitRequested(true)}
        onEditFlashcard={() => setEditing(true)}
        editing={editing}
        onStopEditing={() => setEditing(false)}
        onFlashcardUpdated={controller.handleFlashcardUpdated}
        onResetFlashcard={() => setResetOpen(true)}
        onDeleteFlashcard={() => setDeleteOpen(true)}
        onToggleStudyLater={controller.handleToggleStudyLater}
        onArchiveFlashcard={controller.handleArchive}
      />
      <ReviewSessionDialogs
        currentCard={currentCard}
        deleteOpen={deleteOpen}
        resetOpen={resetOpen}
        onDeleteOpenChange={setDeleteOpen}
        onResetOpenChange={setResetOpen}
        onDeleted={(deletedId) => {
          deletedCardIdsRef.current.add(deletedId);
          void controller.handleFlashcardDeleted(deletedId);
        }}
        onReset={(updated) => {
          if (!currentCard) return;
          controller.handleFlashcardReset({
            ...updated,
            folderName: currentCard.folderName,
            folderPath: currentCard.folderPath,
          });
        }}
      />
    </>
  );
}

function getDueReviewHeaderText(dueCount: number) {
  if (dueCount === 0) {
    return "No cards due right now";
  }

  return `${dueCount} left`;
}
