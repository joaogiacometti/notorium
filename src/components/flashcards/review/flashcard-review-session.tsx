"use client";

import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { toast } from "sonner";
import { useSoundEffects } from "@/components/audio/sound-effects-provider";
import { ReviewScratchpad } from "@/components/flashcards/review/review-scratchpad";
import { ReviewSessionDialogs } from "@/components/flashcards/review/review-session-dialogs";
import { ReviewSessionScreen } from "@/components/flashcards/review/review-session-screen";
import { useFlashcardReviewController } from "@/components/flashcards/review/use-flashcard-review-controller";
import { useFrontSpeech } from "@/components/flashcards/review/use-front-speech";
import { usePreloadCardImages } from "@/components/flashcards/review/use-preload-card-images";
import { useReviewScratchpad } from "@/components/flashcards/review/use-review-scratchpad";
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
  const soundEffects = useSoundEffects();
  const [exitRequested, setExitRequested] = useState(false);
  const hasExitedRef = useRef(false);
  const wasCompletedRef = useRef(false);
  const showSavedToastOnExitRef = useRef(false);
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
    onWriteError: () => setExitRequested(false),
  });
  const {
    reviewState,
    currentCard,
    nextCard,
    hasPendingWrites,
    reviewCount,
    isLoadingMoreCards,
  } = controller;
  const { dueCount } = reviewState.summary;
  // The session's size: what was due on entry, grown if the queue outgrows
  // it. Progress is the share done, so the bar starts empty however large the
  // deck is, and steps back when a card returns (undo, a failed save).
  const [sessionSize, setSessionSize] = useState(dueCount);
  if (dueCount > sessionSize) setSessionSize(dueCount);
  usePreloadCardImages(currentCard, nextCard);

  // The "All caught up" summary shows without waiting on saves; a failed one
  // brings its card back.
  const showsSummary =
    currentCard === null &&
    !isLoadingMoreCards &&
    controller.retryRefill === undefined;

  function requestExit() {
    if (exitRequested) return;
    // Only toast on exit when the learner hasn't already seen the summary
    // (mid-session exit, refill error, or more cards loading).
    showSavedToastOnExitRef.current = !showsSummary;
    setExitRequested(true);
  }

  useEffect(() => {
    if (!exitRequested || hasPendingWrites || hasExitedRef.current) {
      return;
    }

    hasExitedRef.current = true;
    // Every write has landed and a failed one cancels the exit, so each
    // review counted here is saved.
    if (showSavedToastOnExitRef.current && reviewCount > 0) {
      toast.success(
        reviewCount === 1 ? "1 review saved." : `${reviewCount} reviews saved.`,
      );
    }
    const target = getReviewExitTarget({
      folderId,
      deletedCardIds: deletedCardIdsRef.current,
    });
    if (target.kind === "back") {
      router.back();
    } else {
      router.replace(target.href);
    }
  }, [
    exitRequested,
    hasPendingWrites,
    reviewCount,
    router,
    folderId,
    getReviewExitTarget,
  ]);

  const isCompletedSession = showsSummary && !exitRequested && reviewCount > 0;

  const playCompletionSound = useEffectEvent(() => {
    soundEffects.play("complete");
  });

  useEffect(() => {
    if (isCompletedSession && !wasCompletedRef.current) {
      playCompletionSound();
    }
    wasCompletedRef.current = isCompletedSession;
  }, [isCompletedSession]);

  const isPending = controller.isPending || exitRequested;
  const frontSpeech = useFrontSpeech(currentCard);
  const scratchpad = useReviewScratchpad();
  // The graded card is stamped with its grade and drops back toward its side
  // (Again/Hard left, Good/Easy right) before the next one rises.
  const handleGrade = (grade: ReviewGrade) => {
    soundEffects.unlock();
    runViewMotion("review-exit", grade, () => controller.handleGrade(grade));
  };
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
    onToggleScratchpad: scratchpad.toggle,
    onGrade: handleGrade,
    onExit: requestExit,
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
        isPending={controller.isPending}
        exiting={exitRequested}
        onReveal={() => setRevealed(true)}
        onGrade={handleGrade}
        canUndoReview={controller.canUndoReview}
        reviewCount={reviewCount}
        recoveredCards={controller.recoveredCards}
        gradeCounts={controller.gradeCounts}
        lastRating={controller.lastRating}
        onRetry={controller.retryRefill}
        isLoadingMoreCards={isLoadingMoreCards}
        onUndoReview={controller.handleUndoReview}
        onExit={requestExit}
        onEditFlashcard={() => setEditing(true)}
        editing={editing}
        onStopEditing={() => setEditing(false)}
        onFlashcardUpdated={controller.handleFlashcardUpdated}
        onResetFlashcard={() => setResetOpen(true)}
        onDeleteFlashcard={() => setDeleteOpen(true)}
        onToggleStudyLater={controller.handleToggleStudyLater}
        onArchiveFlashcard={controller.handleArchive}
        onToggleScratchpad={scratchpad.toggle}
        scratchpad={
          scratchpad.open && currentCard ? (
            // Keyed by card and grade, so every card starts blank, even one
            // graded Again that comes straight back.
            <ReviewScratchpad
              key={`${currentCard.id}:${controller.lastRating?.id ?? ""}`}
              controls={scratchpad}
              keysEnabled={!shortcutsSuspended && !isDialogOpen}
            />
          ) : null
        }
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
