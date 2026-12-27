"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { toast } from "sonner";
import {
  mergeFlashcards,
  replaceFlashcard,
} from "@/app/actions/flashcard-triage";
import {
  type DraftedSuggestion,
  type FixSuggestion,
  type MergeFlashcardsResult,
  suggestionCards,
  type TriageDraft,
  type TriageSuggestion,
} from "@/features/flashcard-triage/contract";
import type {
  CreateFlashcardsResult,
  FlashcardManageItem,
  FlashcardVersion,
} from "@/features/flashcards/types";
import type { FlashcardFormValues } from "@/features/flashcards/validation";
import { readAssistantErrorMessage } from "@/lib/ai/chat-error";
import { flashcardVersionsQuery } from "@/lib/client-cache/queries";
import { LIMITS } from "@/lib/config/limits";
import {
  fetchFlashcardTriage,
  fetchTriageDrafts,
} from "@/lib/read-api/flashcard-triage";

export interface TriageEntry {
  key: string;
  suggestion: TriageSuggestion;
  saving: boolean;
  /** The user opened it and its cards are still being drafted. */
  opening: boolean;
  /** Its drafted cards, once ready; opening it then is instant. */
  drafts?: TriageDraft[];
}

/**
 * Triage for the manage list: analyzes the active basic cards on the page
 * and keeps the suggestions by card, so they show on those rows while they
 * are on screen. Analysis only judges; each merge and rewrite
 * then has its cards drafted in the background, a few at a time, so opening
 * it is usually instant. Nothing is written until the user accepts; an
 * accepted or declined suggestion is dropped, and the list itself shows the
 * outcome (archived, or merged away). A suggestion is also dropped once any
 * of its cards is deleted, archived, or changed, here or in another tab.
 *
 * @example
 * const triage = useFlashcardTriage({ archiveCard, onDraft: openDraftInCreateDialog, onStale });
 */
export function useFlashcardTriage({
  archiveCard,
  onDraft,
  onStale,
}: Readonly<{
  /** Archives a card; resolves to whether that was saved. */
  archiveCard: (cardId: string) => Promise<boolean>;
  /**
   * The user opened a suggestion and its drafted cards are ready. Open them
   * for review unless another review is open: a suggestion opened while its
   * cards were drafting opens when they finish, and must not replace the
   * cards being edited. Its drafts stay on the entry for the user to open
   * again. Save the reviewed cards through `saveMerge` or `saveRewrite`.
   */
  onDraft: (suggestion: DraftedSuggestion) => void;
  /**
   * Suggestions about these cards were dropped because the cards were
   * deleted, archived, or changed. Close a review of any of them.
   */
  onStale: (cardIds: ReadonlySet<string>) => void;
}>) {
  const [entries, setEntries] = useState<TriageEntry[]>([]);
  const [analyzing, setAnalyzing] = useState(false);
  // Only makes entry keys unique across runs; nothing renders it.
  const runCount = useRef(0);
  // Drafting in the background: suggestions waiting their turn, and those in
  // flight by entry key. Dropping an entry or leaving the page cancels its
  // model call. `waiting` holds the ones the user opened before their cards
  // were ready, read when a draft finishes; `opening` renders the same.
  const draftQueue = useRef<QueuedDraft[]>([]);
  const draftRequests = useRef(new Map<string, AbortController>());
  const waiting = useRef(new Set<string>());
  const unmounted = useRef(false);
  useEffect(() => {
    // Set again on mount: Strict Mode unmounts and remounts once in dev.
    unmounted.current = false;
    const requests = draftRequests.current;
    return () => {
      unmounted.current = true;
      for (const controller of requests.values()) controller.abort();
    };
  }, []);

  const byCard = new Map<string, TriageEntry>();
  for (const entry of entries) {
    // An accepted archive is done as far as the list shows.
    if (entry.saving && entry.suggestion.kind === "archive") continue;
    for (const card of suggestionCards(entry.suggestion)) {
      byCard.set(card.id, entry);
    }
  }

  // Every card write and every return to the tab reads the suggested cards
  // again; a suggestion whose cards moved on from what triage judged is
  // dropped, with its drafting. Only a settled read counts, and only for the
  // ids it read. A failed read keeps the suggestions until the next one.
  const suggestedIds = [...byCard.keys()];
  const versions = useQuery({
    ...flashcardVersionsQuery(suggestedIds),
    enabled: suggestedIds.length > 0,
  });
  const checked = versions.isFetching ? undefined : versions.data;
  const dropStale = useEffectEvent((read: VersionsRead) => {
    const stale = staleEntries(entries, read);
    if (stale.length === 0) return;
    for (const entry of stale) drop(entry.key);
    onStale(
      new Set(
        stale.flatMap((entry) =>
          suggestionCards(entry.suggestion).map((card) => card.id),
        ),
      ),
    );
  });
  useEffect(() => {
    if (checked) dropStale(checked);
  }, [checked]);

  async function analyze(cards: FlashcardManageItem[]) {
    if (analyzing) return;
    // What the server triages, so other cards take no place in the batch.
    const triageable = cards.filter(
      (card) => card.archivedAt === null && card.type === "basic",
    );
    const cardIds = triageable
      .slice(0, LIMITS.flashcardTriageBatchMax)
      .map((card) => card.id);
    if (cardIds.length === 0) {
      toast.info("No active basic cards on this page to analyze.");
      return;
    }
    setAnalyzing(true);
    try {
      const result = await fetchFlashcardTriage(cardIds);
      runCount.current += 1;
      const run = runCount.current;
      const analyzed = new Set(cardIds);
      // A new run replaces what earlier runs said about these cards.
      const replaced = (entry: TriageEntry) =>
        suggestionCards(entry.suggestion).some((card) => analyzed.has(card.id));
      for (const entry of entries.filter(replaced)) cancelDraft(entry.key);
      const added = result.suggestions.map(
        (suggestion, index): TriageEntry => ({
          key: `${run}-${index}`,
          suggestion,
          saving: false,
          opening: false,
        }),
      );
      setEntries((current) => [
        ...current.filter((entry) => !replaced(entry)),
        ...added,
      ]);
      for (const { key, suggestion } of added) {
        if (suggestion.kind !== "archive") {
          draftQueue.current.push({ key, suggestion });
        }
      }
      drainDraftQueue();
      const partial =
        triageable.length > cardIds.length
          ? ` Analyzed the first ${cardIds.length} basic cards on this page.`
          : "";
      if (result.suggestions.length === 0) {
        toast.success(
          `No suggestions: these cards look worth keeping.${partial}`,
        );
      } else if (partial) {
        toast.info(partial.trim());
      }
    } catch (error) {
      toastAssistantError(error);
    } finally {
      setAnalyzing(false);
    }
  }

  function update(key: string, change: Partial<TriageEntry>) {
    setEntries((current) =>
      current.map((entry) =>
        entry.key === key ? { ...entry, ...change } : entry,
      ),
    );
  }

  function cancelDraft(key: string) {
    draftQueue.current = draftQueue.current.filter(
      (entry) => entry.key !== key,
    );
    waiting.current.delete(key);
    draftRequests.current.get(key)?.abort();
    draftRequests.current.delete(key);
  }

  function drop(key: string) {
    cancelDraft(key);
    setEntries((current) => current.filter((entry) => entry.key !== key));
  }

  // Start queued drafts while fewer than the cap are in flight.
  function drainDraftQueue() {
    while (
      !unmounted.current &&
      draftRequests.current.size < LIMITS.flashcardTriageDraftsInFlightMax
    ) {
      const next = draftQueue.current.shift();
      if (!next) return;
      void draft(next.key, next.suggestion);
    }
  }

  async function draft(key: string, suggestion: FixSuggestion) {
    if (draftRequests.current.has(key)) return;
    const controller = new AbortController();
    draftRequests.current.set(key, controller);
    try {
      const drafts = await fetchTriageDrafts(suggestion, controller.signal);
      if (controller.signal.aborted) return;
      update(key, { drafts, opening: false });
      if (waiting.current.delete(key)) onDraft({ ...suggestion, drafts });
    } catch (error) {
      if (controller.signal.aborted) return;
      // A background failure stays quiet: opening the suggestion retries.
      if (waiting.current.delete(key)) toastAssistantError(error);
      update(key, { opening: false });
    } finally {
      draftRequests.current.delete(key);
      drainDraftQueue();
    }
  }

  function openDraft(entry: TriageEntry) {
    const { suggestion } = entry;
    if (entry.saving || suggestion.kind === "archive") return;
    if (entry.drafts) {
      onDraft({ ...suggestion, drafts: entry.drafts });
      return;
    }
    waiting.current.add(entry.key);
    update(entry.key, { opening: true });
    // Opened ahead of its turn: draft it now rather than after the queue.
    draftQueue.current = draftQueue.current.filter(
      (queued) => queued.key !== entry.key,
    );
    void draft(entry.key, suggestion);
  }

  // Saving a drafted suggestion is one write; once it lands, the suggestion
  // is done. While it is saving, the write itself changes its cards, so the
  // staleness check leaves it alone.
  async function settle<T extends { success?: boolean }>(
    cardId: string,
    save: Promise<T>,
  ): Promise<T> {
    const entry = byCard.get(cardId);
    if (entry) update(entry.key, { saving: true });
    let saved = false;
    try {
      const result = await save;
      saved = result.success === true;
      return result;
    } finally {
      if (entry && saved) drop(entry.key);
      else if (entry) update(entry.key, { saving: false });
    }
  }

  return {
    analyzing,
    analyze,
    suggestionFor: (cardId: string) => byCard.get(cardId),
    /** How many suggestions cover these cards; a merge counts once. */
    countFor: (cardIds: string[]) =>
      new Set(cardIds.flatMap((id) => byCard.get(id) ?? [])).size,
    /**
     * Accept a low-value suggestion: its card is archived. The suggestion goes
     * at once and returns if the save fails.
     */
    archive: async ({ suggestion }: TriageEntry) => {
      if (suggestion.kind !== "archive") return;
      const cardId = suggestion.card.id;
      await settle(
        cardId,
        archiveCard(cardId).then((success) => ({ success })),
      );
    },
    /**
     * Open a merge's or rewrite's drafted cards for review, as soon as they
     * are ready.
     */
    openDraft,
    /**
     * Merge the duplicates into the kept card with the reviewed content: the
     * card keeps the group's strongest review history.
     */
    saveMerge: (
      merge: Extract<TriageSuggestion, { kind: "merge" }>,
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
    ): Promise<CreateFlashcardsResult> =>
      settle(cardId, replaceFlashcard({ cardId, cards })),
    /** Keep the cards as they are: their suggestions are declined. */
    dismiss: (entry: TriageEntry) => drop(entry.key),
    /** Drop every suggestion, back to the plain list. */
    clear: () => {
      for (const entry of entries) cancelDraft(entry.key);
      setEntries([]);
    },
  };
}

export type FlashcardTriage = ReturnType<typeof useFlashcardTriage>;

interface QueuedDraft {
  key: string;
  suggestion: FixSuggestion;
}

interface VersionsRead {
  ids: readonly string[];
  versions: FlashcardVersion[];
}

// Entries with a card that is gone, archived, or changed since triage read
// it. Cards the read did not ask about are left to the next one, and entries
// being saved to their own write.
function staleEntries(
  entries: TriageEntry[],
  { ids, versions }: VersionsRead,
): TriageEntry[] {
  const read = new Set(ids);
  const current = new Map(
    versions.map((version) => [version.id, version.updatedAt.getTime()]),
  );
  return entries.filter(
    (entry) =>
      !entry.saving &&
      suggestionCards(entry.suggestion).some(
        (card) =>
          read.has(card.id) &&
          current.get(card.id) !== Date.parse(card.updatedAt),
      ),
  );
}

function toastAssistantError(error: unknown) {
  toast.error(readAssistantErrorMessage(error));
}
