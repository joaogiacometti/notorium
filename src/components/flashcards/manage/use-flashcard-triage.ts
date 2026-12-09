"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { toast } from "sonner";
import {
  mergeFlashcards,
  replaceFlashcard,
} from "@/app/actions/flashcard-triage";
import { saveFlashcardsArchived } from "@/components/flashcards/shared/save-flashcard-mark";
import {
  type DraftedSuggestion,
  type MergeFlashcardsResult,
  type ReplaceFlashcardResult,
  suggestionCards,
  type TriageSuggestion,
} from "@/features/flashcard-triage/contract";
import type { FlashcardManageItem } from "@/features/flashcards/types";
import type { FlashcardFormValues } from "@/features/flashcards/validation";
import { readAssistantErrorMessage } from "@/lib/ai/chat-error";
import { LIMITS } from "@/lib/config/limits";
import { fetchFlashcardTriage } from "@/lib/read-api/flashcard-triage";

export interface TriageEntry {
  key: string;
  suggestion: TriageSuggestion;
  saving: boolean;
}

/**
 * Triage for the manage list: analyzes the active cards on the current page
 * and keeps the suggestions by card, so they show on those rows (and again
 * when the user pages back). Nothing is written until the user accepts; an
 * accepted or declined suggestion is dropped, and the list itself shows the
 * outcome (archived, or merged away).
 *
 * @example
 * const triage = useFlashcardTriage({ onDraft: openDraftInCreateDialog });
 */
export function useFlashcardTriage({
  onDraft,
}: Readonly<{
  /**
   * Open the drafted cards for the user to review, then save them through
   * `saveMerge` or `saveRewrite`.
   */
  onDraft: (suggestion: DraftedSuggestion) => void;
}>) {
  const queryClient = useQueryClient();
  const [entries, setEntries] = useState<TriageEntry[]>([]);
  const [analyzing, setAnalyzing] = useState(false);
  // Only makes entry keys unique across runs; nothing renders it.
  const runCount = useRef(0);

  const byCard = new Map<string, TriageEntry>();
  for (const entry of entries) {
    for (const card of suggestionCards(entry.suggestion)) {
      byCard.set(card.id, entry);
    }
  }

  async function analyze(cards: FlashcardManageItem[]) {
    if (analyzing) return;
    const active = cards.filter((card) => card.archivedAt === null);
    const cardIds = active
      .slice(0, LIMITS.flashcardTriageBatchMax)
      .map((card) => card.id);
    if (cardIds.length === 0) {
      toast.info("No active cards on this page to analyze.");
      return;
    }
    setAnalyzing(true);
    try {
      const result = await fetchFlashcardTriage(cardIds);
      runCount.current += 1;
      const run = runCount.current;
      const analyzed = new Set(cardIds);
      setEntries((current) => [
        // A new run replaces what earlier runs said about these cards.
        ...current.filter((entry) =>
          suggestionCards(entry.suggestion).every(
            (card) => !analyzed.has(card.id),
          ),
        ),
        ...result.suggestions.map((suggestion, index) => ({
          key: `${run}-${index}`,
          suggestion,
          saving: false,
        })),
      ]);
      const partial =
        active.length > cardIds.length
          ? ` Analyzed the first ${cardIds.length} cards on this page.`
          : "";
      if (result.suggestions.length === 0) {
        toast.success(
          `No suggestions: these cards look worth keeping.${partial}`,
        );
      } else if (partial) {
        toast.info(partial.trim());
      }
    } catch (error) {
      toast.error(
        readAssistantErrorMessage(
          error instanceof Error ? error : new Error(String(error)),
        ),
      );
    } finally {
      setAnalyzing(false);
    }
  }

  function setSaving(key: string, saving: boolean) {
    setEntries((current) =>
      current.map((entry) =>
        entry.key === key ? { ...entry, saving } : entry,
      ),
    );
  }

  function drop(key: string) {
    setEntries((current) => current.filter((entry) => entry.key !== key));
  }

  // Saving a drafted suggestion is one write; once it lands, the suggestion
  // is done.
  async function settle<T extends { success?: boolean }>(
    cardId: string,
    save: Promise<T>,
  ): Promise<T> {
    const entry = byCard.get(cardId);
    const result = await save;
    if (result.success && entry) drop(entry.key);
    return result;
  }

  return {
    analyzing,
    analyze,
    suggestionFor: (cardId: string) => byCard.get(cardId),
    /** How many suggestions cover these cards; a merge counts once. */
    countFor: (cardIds: string[]) =>
      new Set(cardIds.flatMap((id) => byCard.get(id) ?? [])).size,
    /** Accept a low-value suggestion: its card is archived. */
    archive: async (entry: TriageEntry) => {
      if (entry.saving || entry.suggestion.kind !== "archive") return;
      setSaving(entry.key, true);
      const saved = await saveFlashcardsArchived(
        queryClient,
        [entry.suggestion.card.id],
        true,
      );
      if (saved) drop(entry.key);
      else setSaving(entry.key, false);
    },
    openDraft: onDraft,
    /**
     * Merge the duplicates into the kept card with the reviewed content: the
     * card keeps the group's strongest review history.
     */
    saveMerge: (
      merge: Extract<DraftedSuggestion, { kind: "merge" }>,
      card: FlashcardFormValues,
    ): Promise<MergeFlashcardsResult> =>
      settle(
        merge.keep.id,
        mergeFlashcards({
          keepId: merge.keep.id,
          duplicateIds: merge.duplicates.map((duplicate) => duplicate.id),
          card,
        }),
      ),
    /** Create the reviewed cards and archive the card they replace. */
    saveRewrite: (
      cardId: string,
      cards: FlashcardFormValues[],
    ): Promise<ReplaceFlashcardResult> =>
      settle(cardId, replaceFlashcard({ cardId, cards })),
    /** Keep the cards as they are: their suggestions are declined. */
    dismiss: (entry: TriageEntry) => drop(entry.key),
    /** Drop every suggestion, back to the plain list. */
    clear: () => setEntries([]),
  };
}

export type FlashcardTriage = ReturnType<typeof useFlashcardTriage>;
