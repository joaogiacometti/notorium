"use client";

import { useRouter } from "next/navigation";
import { ExamExitConfirmationDialog } from "@/components/flashcards/review/exam-exit-confirmation-dialog";
import { ExamResultsScreen } from "@/components/flashcards/review/exam-results-screen";
import { ReviewSessionDialogs } from "@/components/flashcards/review/review-session-dialogs";
import { ReviewSessionScreen } from "@/components/flashcards/review/review-session-screen";
import { useFlashcardExamController } from "@/components/flashcards/review/use-flashcard-exam-controller";
import { useFrontSpeech } from "@/components/flashcards/review/use-front-speech";
import { usePreloadCardImages } from "@/components/flashcards/review/use-preload-card-images";
import { useSessionCardView } from "@/components/flashcards/review/use-session-card-view";
import { useShortcutsDialogOpen } from "@/components/shortcuts/shortcuts-suspension-context";
import { useFlashcardReviewShortcuts } from "@/features/flashcard-review/shortcuts";
import type { FlashcardReviewEntity } from "@/features/flashcard-review/types";
import type { FolderEntity, FolderOption } from "@/features/folders/types";
import { getFlashcardsHref } from "@/lib/navigation/detail-page-back-link";

interface FlashcardExamSessionProps {
  initialCards: FlashcardReviewEntity[];
  folders: Array<FolderEntity | FolderOption>;
  folderId?: string;
}

/**
 * Exam session page: practice over every card in scope without changing
 * review scheduling. Progress lives only in client state, so a reload starts
 * a fresh exam.
 *
 * @example
 * <FlashcardExamSession initialCards={cards} folders={folders} />
 */
export function FlashcardExamSession({
  initialCards,
  folders,
  folderId,
}: Readonly<FlashcardExamSessionProps>) {
  const router = useRouter();
  const shortcutsSuspended = useShortcutsDialogOpen();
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

  const exam = useFlashcardExamController({
    initialCards,
    resetCardViewState,
    onExit: () => router.push(getFlashcardsHref("review", folderId)),
  });
  const { currentCard, session } = exam;
  usePreloadCardImages(currentCard, exam.nextCard);
  const frontSpeech = useFrontSpeech(currentCard);

  useFlashcardReviewShortcuts({
    shortcutsSuspended,
    revealed,
    hasCurrentCard: currentCard !== null,
    canUndoReview: false,
    isPending: false,
    isDialogOpen,
    onReveal: () => setRevealed(true),
    onEdit: () => setEditing(true),
    onDelete: () => setDeleteOpen(true),
    onReset: () => setResetOpen(true),
    onUndo: () => {},
    onToggleStudyLater: exam.handleToggleStudyLater,
    onSpeak: frontSpeech.status === "ready" ? frontSpeech.speak : undefined,
    onGrade: exam.handleGrade,
    onExit: exam.handleExit,
  });

  if (session && exam.sessionComplete) {
    return (
      <ExamResultsScreen
        totalCards={session.cards.length}
        ratings={session.ratings}
        duration={Math.floor((Date.now() - session.startedAt.getTime()) / 1000)}
        onClose={exam.handleExit}
        onRetryWeak={exam.handleRetryWeakCards}
      />
    );
  }

  return (
    <>
      <ReviewSessionScreen
        isExamMode
        currentCard={currentCard}
        headerText={`Card ${(session?.currentIndex ?? 0) + 1} of ${session?.cards.length ?? 0}`}
        folders={folders}
        progress={exam.progress}
        revealed={revealed}
        frontSpeech={frontSpeech}
        isPending={false}
        onReveal={() => setRevealed(true)}
        onGrade={exam.handleGrade}
        canUndoReview={false}
        onUndoReview={() => {}}
        onExit={exam.handleExit}
        onEditFlashcard={() => setEditing(true)}
        editing={editing}
        onStopEditing={() => setEditing(false)}
        onFlashcardUpdated={exam.updateExamCard}
        onResetFlashcard={() => setResetOpen(true)}
        onDeleteFlashcard={() => setDeleteOpen(true)}
        onToggleStudyLater={exam.handleToggleStudyLater}
      />
      <ReviewSessionDialogs
        currentCard={currentCard}
        deleteOpen={deleteOpen}
        resetOpen={resetOpen}
        onDeleteOpenChange={setDeleteOpen}
        onResetOpenChange={setResetOpen}
        onDeleted={exam.removeExamCard}
        onReset={exam.updateExamCard}
      />
      <ExamExitConfirmationDialog
        open={exam.showExitConfirmation}
        onOpenChange={exam.setShowExitConfirmation}
        onConfirm={exam.handleConfirmExit}
      />
    </>
  );
}
