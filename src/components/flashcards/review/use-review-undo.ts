"use client";

import { useRef, useState } from "react";
import { toast } from "sonner";
import { undoFlashcardReview } from "@/app/actions/flashcard-review";
import type { SessionReview } from "@/components/flashcards/review/session-highlights";
import {
  type EditedFlashcard,
  type ReviewCardRef,
  withEditedContent,
} from "@/features/flashcard-review/state";
import type { FlashcardReviewEntity } from "@/features/flashcard-review/types";
import { resolveActionErrorMessage } from "@/lib/server/server-action-errors";

interface UndoableReview {
  review: SessionReview;
  /** The card as it was before the grade. */
  card: FlashcardReviewEntity;
  /** Settles with whether the grade was saved. */
  saved: Promise<boolean>;
}

interface UseReviewUndoOptions {
  /** Tracks a write to a card until it lands, like a grade's. */
  runWrite: <T>(card: ReviewCardRef, write: () => Promise<T>) => Promise<T>;
  /** Shows the card again, before the undo is saved. */
  onUndo: (undone: UndoableReview) => void;
  /** The grade stands: the server refused the undo or was out of reach. */
  onUndoFailed: (undone: UndoableReview) => void;
}

/**
 * Undo for the latest grade, offered as soon as the grade is given. The card
 * comes back at once and the undo saves in the background, naming the grade by
 * its client id so it can be sent before the grade's own save has answered.
 *
 * @example
 * const reviewUndo = useReviewUndo({ runWrite, onUndo, onUndoFailed });
 * reviewUndo.add({ review, card, saved });
 */
export function useReviewUndo({
  runWrite,
  onUndo,
  onUndoFailed,
}: UseReviewUndoOptions) {
  // Oldest first. Earlier grades are kept only so the previous one can be
  // offered again when the latest fails to save; one undo clears them all.
  const [reviews, setReviews] = useState<UndoableReview[]>([]);
  const undoneIdRef = useRef<string | null>(null);
  const latest = reviews.at(-1);

  function add(undoable: UndoableReview) {
    setReviews((current) => [...current, undoable]);
    void undoable.saved.then((saved) => {
      if (saved) return;
      setReviews((current) =>
        current.filter(({ review }) => review.id !== undoable.review.id),
      );
    });
  }

  /** Drops the grades up to a card's last one, once it can't be undone. */
  function forget(cardId: string) {
    setReviews((current) =>
      current.slice(
        current.findLastIndex(({ card }) => card.id === cardId) + 1,
      ),
    );
  }

  /**
   * Shows an edited card as saved when one of its grades is undone. Grades up
   * to the last one of a question the edit removed can't be undone.
   */
  function applyEdit(edited: EditedFlashcard) {
    setReviews((current) => {
      const kept: UndoableReview[] = [];
      for (const undoable of current) {
        const card = withEditedContent(undoable.card, edited);
        if (card) kept.push({ ...undoable, card });
        else kept.length = 0;
      }
      return kept;
    });
  }

  function undo() {
    // A second press can arrive before the list re-renders empty.
    if (!latest || undoneIdRef.current === latest.review.id) return;
    undoneIdRef.current = latest.review.id;
    setReviews([]);
    onUndo(latest);
    void saveUndo(latest);
  }

  async function saveUndo(undone: UndoableReview) {
    const { card, review, saved } = undone;
    const { id, part } = card;
    const result = await runWrite({ id, part }, () =>
      undoFlashcardReview({ id, part, clientReviewId: review.id }).catch(
        () => null,
      ),
    );
    // A grade that never saved left nothing to undo.
    if (result?.success || !(await saved)) return;
    toast.error(
      result ? resolveActionErrorMessage(result) : "Could not undo the review.",
    );
    onUndoFailed(undone);
  }

  return { canUndo: latest !== undefined, add, forget, applyEdit, undo };
}
