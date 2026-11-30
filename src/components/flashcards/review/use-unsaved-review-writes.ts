"use client";

import { useRef, useState } from "react";
import { excludeFlashcardsFromFetchedState } from "@/features/flashcard-review/state";
import type { FlashcardReviewState } from "@/features/flashcard-review/types";
import { LIMITS } from "@/lib/config/limits";
import { useBeforeUnload } from "@/lib/editor/use-before-unload";
import { fetchFlashcardReviewState } from "@/lib/read-api/flashcards";

interface UseUnsavedReviewWritesOptions {
  folderId: string | undefined;
  /** Called each time the last unsaved write lands. */
  onSettled: () => void;
}

/**
 * Tracks review writes (grades, archives) that save in the background. Reads
 * of the review state drop the cards those writes touched, since the server
 * may not reflect them yet, and leaving the page asks to confirm while any
 * write is unsaved.
 *
 * @example
 * const unsavedWrites = useUnsavedReviewWrites({ folderId, onSettled: refill });
 * await unsavedWrites.run(card.id, crypto.randomUUID(), () => save(card));
 * const nextState = await unsavedWrites.fetchReviewState();
 */
export function useUnsavedReviewWrites({
  folderId,
  onSettled,
}: UseUnsavedReviewWritesOptions) {
  // In-flight saves are keyed by a client write id; every written card id is
  // logged in order so a fetch can tell which writes it may not reflect yet.
  const savingCardIdsRef = useRef(new Map<string, string>());
  const writtenCardIdsRef = useRef<string[]>([]);
  const [pendingCount, setPendingCount] = useState(0);

  // Leaving the page cancels queued Server Action calls, so unsaved grades
  // would be lost silently; ask the browser to confirm first.
  useBeforeUnload(pendingCount > 0);

  function run<T>(
    cardId: string,
    writeId: string,
    write: () => Promise<T>,
  ): Promise<T> {
    const saving = savingCardIdsRef.current;
    saving.set(writeId, cardId);
    writtenCardIdsRef.current.push(cardId);
    setPendingCount(saving.size);

    return write().finally(() => {
      saving.delete(writeId);
      setPendingCount(saving.size);
      if (saving.size === 0) {
        onSettled();
      }
    });
  }

  // Single entry point for review-state reads. Cards graded or archived after
  // the read started, or still saving when it started, may come back as due;
  // drop them.
  async function fetchReviewState(): Promise<FlashcardReviewState> {
    const writtenCountAtStart = writtenCardIdsRef.current.length;
    const savingIdsAtStart = [...savingCardIdsRef.current.values()];
    const fetchedState = await fetchFlashcardReviewState({
      folderId,
      limit: LIMITS.reviewDueLimitDefault,
    });
    const unsavedIds = new Set([
      ...savingIdsAtStart,
      ...writtenCardIdsRef.current.slice(writtenCountAtStart),
    ]);

    return excludeFlashcardsFromFetchedState(fetchedState, unsavedIds);
  }

  return { pendingCount, run, fetchReviewState };
}
