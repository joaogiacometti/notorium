"use client";

import { useRef, useState } from "react";
import { useAppShellRefreshAfterReview } from "@/components/flashcards/review/use-app-shell-refresh-after-review";
import { keepUnsavedFlashcards } from "@/features/flashcard-review/state";
import type { FlashcardReviewState } from "@/features/flashcard-review/types";
import { LIMITS } from "@/lib/config/limits";
import { useBeforeUnload } from "@/lib/editor/use-before-unload";
import { fetchFlashcardReviewState } from "@/lib/read-api/flashcards";

interface UseUnsavedReviewWritesOptions {
  folderId: string | undefined;
  readReviewState: () => FlashcardReviewState;
  /** Called each time the last unsaved write lands. */
  onSettled: () => void;
}

/**
 * Tracks every review write (grades, archives, Study later, and undos) that
 * saves in the background. Reads of the review state keep the cards those
 * writes touched as the local queue has them, since the server may not reflect
 * them yet; leaving the page asks to confirm while any write is unsaved; and
 * the app shell and flashcard caches refresh once on exit.
 *
 * @example
 * const unsavedWrites = useUnsavedReviewWrites({ folderId, readReviewState, onSettled: refill });
 * await unsavedWrites.run(card.id, () => save(card));
 * const nextState = await unsavedWrites.fetchReviewState();
 */
export function useUnsavedReviewWrites({
  folderId,
  readReviewState,
  onSettled,
}: UseUnsavedReviewWritesOptions) {
  // One entry per in-flight save, as a card can have several; every written
  // card id is logged in order so a fetch can tell which writes it may not
  // reflect yet.
  const savingRef = useRef(new Set<{ cardId: string }>());
  const writtenCardIdsRef = useRef<string[]>([]);
  const [pendingCount, setPendingCount] = useState(0);
  const trackShellWrite = useAppShellRefreshAfterReview();

  // Leaving the page cancels queued Server Action calls, so unsaved grades
  // would be lost silently; ask the browser to confirm first.
  useBeforeUnload(pendingCount > 0);

  function run<T>(cardId: string, write: () => Promise<T>): Promise<T> {
    const saving = savingRef.current;
    const entry = { cardId };
    saving.add(entry);
    writtenCardIdsRef.current.push(cardId);
    setPendingCount(saving.size);

    return trackShellWrite(
      write().finally(() => {
        saving.delete(entry);
        setPendingCount(saving.size);
        if (saving.size === 0) {
          onSettled();
        }
      }),
    );
  }

  // Single entry point for review-state reads. Cards written after the
  // read started, or still saving when it started, may come back outdated; the
  // local queue decides those.
  async function fetchReviewState(): Promise<FlashcardReviewState> {
    const writtenCountAtStart = writtenCardIdsRef.current.length;
    const savingIdsAtStart = [...savingRef.current].map(
      (entry) => entry.cardId,
    );
    const fetchedState = await fetchFlashcardReviewState({
      folderId,
      limit: LIMITS.reviewDueLimitDefault,
    });
    const unsavedIds = new Set([
      ...savingIdsAtStart,
      ...writtenCardIdsRef.current.slice(writtenCountAtStart),
    ]);

    return keepUnsavedFlashcards(
      fetchedState,
      readReviewState().cards,
      unsavedIds,
      new Date(),
    );
  }

  return { pendingCount, run, fetchReviewState };
}
