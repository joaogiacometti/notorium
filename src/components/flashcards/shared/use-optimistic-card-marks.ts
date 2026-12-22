"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { setFlashcardStudyLater } from "@/app/actions/flashcards";
import {
  saveFlashcardMark,
  saveFlashcardsArchived,
} from "@/components/flashcards/shared/save-flashcard-mark";
import type { FlashcardEntity } from "@/features/flashcards/types";
import { setCachedFlashcardMark } from "@/lib/client-cache/invalidation";
import { useBeforeUnload } from "@/lib/editor/use-before-unload";

type MarkedCard = Pick<FlashcardEntity, "id" | "studyLaterAt" | "archivedAt">;
export type CardMarkChange = Pick<MarkedCard, "id"> & Partial<MarkedCard>;

function applyMark<T extends MarkedCard>(cards: T[], change: CardMarkChange) {
  return cards.map((card) =>
    card.id === change.id ? { ...card, ...change } : card,
  );
}

/**
 * Study later and Archive outside a review session. The new mark shows at
 * once and saves in the background; `cards` keeps showing it until the save
 * and the flashcard reads it refreshes land, and the saved mark goes into the
 * cached list pages. A failed save toasts, and the cards fall back to their
 * saved marks. Plain state rather than a transition, so a navigation right
 * after a toggle does not wait for the save.
 *
 * @example
 * const marks = useOptimisticCardMarks(rows);
 * marks.toggleStudyLater(marks.cards[0], clearSelection);
 */
export function useOptimisticCardMarks<T extends MarkedCard>(savedCards: T[]) {
  const queryClient = useQueryClient();
  const [pending, setPending] = useState<CardMarkChange[]>([]);
  useBeforeUnload(pending.length > 0);

  async function save(
    change: CardMarkChange,
    write: () => Promise<CardMarkChange | null>,
    onSaved?: (saved: CardMarkChange) => void,
  ): Promise<boolean> {
    setPending((changes) => [...changes, change]);
    const saved = await write();
    if (saved) {
      setCachedFlashcardMark(queryClient, saved);
      onSaved?.(saved);
    }
    setPending((changes) => changes.filter((pending) => pending !== change));
    return saved !== null;
  }

  function toggleStudyLater(
    card: MarkedCard,
    onSaved: (saved: CardMarkChange) => void,
  ) {
    const studyLater = card.studyLaterAt === null;
    void save(
      { id: card.id, studyLaterAt: studyLater ? new Date() : null },
      async () => {
        const saved = await saveFlashcardMark(queryClient, () =>
          setFlashcardStudyLater({ id: card.id, studyLater }),
        );
        return saved && { id: card.id, studyLaterAt: saved.studyLaterAt };
      },
      onSaved,
    );
  }

  // Archiving clears the study-later mark, as the server does. Takes the side
  // to end on, since `cards` may already show a change still saving. Resolves
  // to whether it was saved.
  function setArchived(
    cardId: string,
    archived: boolean,
    onSaved?: (saved: CardMarkChange) => void,
  ): Promise<boolean> {
    const change = archived
      ? { id: cardId, archivedAt: new Date(), studyLaterAt: null }
      : { id: cardId, archivedAt: null };
    return save(
      change,
      async () => {
        const saved = await saveFlashcardsArchived(
          queryClient,
          [cardId],
          archived,
        );
        return saved && { ...change, archivedAt: saved.archivedAt };
      },
      onSaved,
    );
  }

  return {
    cards: pending.reduce(applyMark<T>, savedCards),
    toggleStudyLater,
    setArchived,
  };
}
