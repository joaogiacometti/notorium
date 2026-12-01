"use client";

import { useQueryClient } from "@tanstack/react-query";

import { useState } from "react";
import { toggleStudyLater } from "@/components/flashcards/shared/toggle-study-later";
import type { FlashcardReviewEntity } from "@/features/flashcard-review/types";
import type { ReviewGrade } from "@/features/flashcards/fsrs";
import { useExamSession } from "./use-exam-session";

interface UseFlashcardExamControllerParams {
  initialCards: FlashcardReviewEntity[];
  resetCardViewState: () => void;
  onExit: () => void;
}

/**
 * Coordinates one exam run on the exam page: grading, exit confirmation,
 * weak-card retries, and in-session card edits. Study later only saves the
 * mark for future due reviews; the exam keeps its order and current card.
 *
 * @example
 * const exam = useFlashcardExamController({
 *   initialCards,
 *   resetCardViewState,
 *   onExit: () => router.push(hubHref),
 * });
 */
export function useFlashcardExamController({
  initialCards,
  resetCardViewState,
  onExit,
}: UseFlashcardExamControllerParams) {
  const queryClient = useQueryClient();
  const [showExitConfirmation, setShowExitConfirmation] = useState(false);
  const examSession = useExamSession(initialCards);

  function handleGrade(grade: ReviewGrade) {
    if (!examSession.currentCard) {
      return;
    }

    examSession.rateCard(grade);
    resetCardViewState();
  }

  function handleExit() {
    if (examSession.hasStarted && !examSession.sessionComplete) {
      setShowExitConfirmation(true);
      return;
    }

    onExit();
  }

  function handleConfirmExit() {
    setShowExitConfirmation(false);
    onExit();
  }

  function handleRetryWeakCards() {
    const session = examSession.session;
    if (!session) {
      return;
    }

    const weakCards = session.cards.filter((_card, index) => {
      const rating = session.ratings[index];
      return rating === "again" || rating === "hard";
    });

    if (weakCards.length === 0) {
      return;
    }

    examSession.startSession(weakCards);
    resetCardViewState();
  }

  function updateExamCard(updatedFlashcard: FlashcardReviewEntity) {
    examSession.updateCard(updatedFlashcard);
    resetCardViewState();
  }

  function handleToggleStudyLater() {
    const card = examSession.currentCard;
    if (!card) {
      return;
    }

    void toggleStudyLater(queryClient, card, (studyLaterAt) =>
      examSession.updateCard({ id: card.id, studyLaterAt }),
    );
  }

  function removeExamCard(deletedId: string) {
    examSession.removeCard(deletedId);
    resetCardViewState();
  }

  return {
    currentCard: examSession.currentCard,
    nextCard: examSession.nextCard,
    session: examSession.session,
    progress: examSession.progress,
    sessionComplete: examSession.sessionComplete,
    showExitConfirmation,
    setShowExitConfirmation,
    handleGrade,
    handleExit,
    handleConfirmExit,
    handleRetryWeakCards,
    handleToggleStudyLater,
    updateExamCard,
    removeExamCard,
  };
}
