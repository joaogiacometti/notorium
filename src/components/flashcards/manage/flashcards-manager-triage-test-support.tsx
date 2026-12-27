import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach } from "vitest";
import { FlashcardsManagerTable } from "@/components/flashcards/manage/flashcards-manager-table";
import {
  closeStaleReview,
  reviewedSuggestion,
  startDrafting,
  type TriageDrafting,
} from "@/components/flashcards/manage/triage-draft-dialogs";
import { arrangeDuplicateBlocks } from "@/components/flashcards/manage/triage-rows";
import { TriageProvider } from "@/components/flashcards/manage/triage-suggestion-cell";
import { useFlashcardTriage } from "@/components/flashcards/manage/use-flashcard-triage";
import { useOptimisticCardMarks } from "@/components/flashcards/shared/use-optimistic-card-marks";
import {
  type DraftedSuggestion,
  type FixSuggestion,
  type FlashcardTriageResult,
  suggestionCards,
  type TriageCard,
  type TriageDraft,
  type TriageSuggestion,
} from "@/features/flashcard-triage/contract";
import type {
  FlashcardManageItem,
  FlashcardVersion,
} from "@/features/flashcards/types";
import type { FlashcardFormValues } from "@/features/flashcards/validation";
import { invalidateFlashcardViews } from "@/lib/client-cache/invalidation";
import { testDocument } from "@/test/document";
import { settleAsyncWork } from "@/test/settle-async-work";

// Shared by the manage-list triage tests. Each test file mocks the read API,
// the server actions, and the toasts itself, pointing them at these fakes.

type ReactActEnvironmentGlobal = typeof globalThis & {
  IS_REACT_ACT_ENVIRONMENT?: boolean;
};

/**
 * Stands in for the AI endpoint: answers each run with the queued result, and
 * each draft request, once `releaseDrafts` is called, with a merge's or a
 * rewrite's draft (or a failure, with `failDrafts`).
 */
export class FakeTriageEndpoint {
  readonly requests: string[][] = [];
  readonly draftRequests: Array<{
    suggestion: FixSuggestion;
    signal?: AbortSignal;
  }> = [];
  next: FlashcardTriageResult = { suggestions: [] };
  failDrafts = false;
  private pendingDrafts: Array<() => void> = [];

  async fetch(request: string[]) {
    this.requests.push(request);
    return this.next;
  }

  fetchDrafts(suggestion: FixSuggestion, signal?: AbortSignal) {
    this.draftRequests.push({ suggestion, signal });
    return new Promise<TriageDraft[]>((resolve, reject) => {
      this.pendingDrafts.push(() => {
        if (this.failDrafts) reject(new Error("draft failed"));
        else
          resolve(
            suggestion.kind === "merge" ? [mergedDraft] : [rewrittenDraft],
          );
      });
    });
  }

  releaseDrafts() {
    for (const release of this.pendingDrafts.splice(0)) release();
  }
}

export const TRIAGED_AT = "2026-04-20T10:00:00.000Z";

/**
 * Stands in for the card versions read: every card is active as triage saw
 * it until the test edits it (a move, reset, or edit elsewhere) or removes it
 * (a deletion or archive).
 */
export class FakeLibrary {
  private readonly edited = new Set<string>();
  private readonly removed = new Set<string>();
  failing = false;
  reads = 0;

  edit(id: string) {
    this.edited.add(id);
  }

  remove(id: string) {
    this.removed.add(id);
  }

  async versions(ids: readonly string[]): Promise<FlashcardVersion[]> {
    this.reads += 1;
    if (this.failing) throw new Error("versions read failed");
    return ids
      .filter((id) => !this.removed.has(id))
      .map((id) => ({
        id,
        updatedAt: new Date(
          this.edited.has(id) ? "2026-04-21T10:00:00.000Z" : TRIAGED_AT,
        ),
      }));
  }
}

export function row(id: string, archived = false): FlashcardManageItem {
  return {
    id,
    folderId: "folder-networks",
    type: "basic",
    front: testDocument(`Front ${id}`),
    folderName: "Networks",
    folderPath: "Networks",
    updatedAt: new Date(TRIAGED_AT),
    studyLaterAt: null,
    archivedAt: archived ? new Date() : null,
    lapseCount: 0,
  };
}

export function card(id: string): TriageCard {
  return {
    id,
    frontText: `Front ${id}`,
    backText: `Back ${id}`,
    folderId: "folder-networks",
    folderPath: "Networks",
    lapseCount: 0,
    speakFront: false,
    updatedAt: TRIAGED_AT,
  };
}

export const mergedDraft: TriageDraft = {
  front: testDocument("What does DNS resolve?"),
  back: testDocument("Domain names to IP addresses."),
};

export const rewrittenDraft: TriageDraft = {
  front: testDocument("Why does DNS caching help?"),
  back: testDocument("Answers repeat queries without asking upstream."),
};

export function rewriteOf(
  id: string,
): Extract<TriageSuggestion, { kind: "rewrite" }> {
  return {
    kind: "rewrite",
    card: card(id),
    concept: "How DNS caching speeds up lookups",
    reason: "Exam exercise.",
  };
}

export function mergeOf(
  keep: string,
  duplicate: string,
): Extract<TriageSuggestion, { kind: "merge" }> {
  return {
    kind: "merge",
    keep: card(keep),
    duplicates: [card(duplicate)],
    reason: "Same question.",
  };
}

export const draftValues: FlashcardFormValues = {
  folderId: "folder-networks",
  type: "basic",
  occlusion: null,
  front: testDocument("What does DNS resolve?"),
  back: testDocument("Domain names to IP addresses."),
  speakFront: false,
};

function reviewedCards(reviewing: TriageDrafting | null): string {
  if (!reviewing) return "none";
  return suggestionCards(reviewedSuggestion(reviewing))
    .map((card) => card.id)
    .join(",");
}

// The manager's wiring, reduced to the table and the toolbar's triggers.
function TriageHarness({
  cards,
  onDraft,
  total = cards.length,
}: Readonly<{
  cards: FlashcardManageItem[];
  onDraft: (suggestion: DraftedSuggestion) => void;
  /** Cards across every page; the harness shows the first. */
  total?: number;
}>) {
  const [reviewing, setReviewing] = useState<TriageDrafting | null>(null);
  const { setArchived } = useOptimisticCardMarks(cards);
  const triage = useFlashcardTriage({
    archiveCard: (cardId) => setArchived(cardId, true),
    onDraft: (suggestion) => {
      onDraft(suggestion);
      setReviewing((current) => current ?? startDrafting(suggestion));
    },
    onStale: (cardIds) => closeStaleReview(reviewing, cardIds, setReviewing),
  });
  const ids = cards.map((item) => item.id);
  const arranged = arrangeDuplicateBlocks(cards, triage.suggestionFor);
  return (
    <>
      <button type="button" onClick={() => void triage.analyze(cards)}>
        Analyze
      </button>
      <button type="button" onClick={triage.clear}>
        Clear suggestions
      </button>
      {/* Stand in for the create dialog saving the opened draft. */}
      <button
        type="button"
        onClick={() => void triage.saveRewrite("c", [draftValues])}
      >
        Draft saved
      </button>
      <button
        type="button"
        onClick={() => void triage.saveMerge(mergeOf("a", "b"), draftValues)}
      >
        Merged draft saved
      </button>
      <p>{`${triage.countFor(ids)} suggestions`}</p>
      {/* Stands in for the review dialogs the manager opens. */}
      <p>{`Reviewing: ${reviewedCards(reviewing)}`}</p>
      <button type="button" onClick={() => setReviewing(null)}>
        Close review
      </button>
      <TriageProvider triage={triage} blockPositions={arranged.positions}>
        <FlashcardsManagerTable
          flashcards={arranged.rows}
          triaging={arranged.triaging}
          total={total}
          selectedFlashcardIds={[]}
          pageIndex={0}
          pageSize={25}
          isLoading={false}
          onEmptyAction={() => {}}
          filtered={false}
          showLapseCount={false}
          onCopyRequested={() => {}}
          onMoveRequested={() => {}}
          onPageIndexChange={() => {}}
          onDeleteRequested={() => {}}
          onResetRequested={() => {}}
          onStudyLaterToggleRequested={() => {}}
          onArchiveToggleRequested={() => {}}
          onSelectedFlashcardIdsChange={() => {}}
          getRowHref={(item) => `/flashcards/${item.id}`}
        />
      </TriageProvider>
    </>
  );
}

/**
 * Mount the harness for each test of the calling `describe`, and drive it.
 *
 * @example
 * const { render, click, text } = setupTriageList(onDraft);
 */
export function setupTriageList(
  onDraft: (suggestion: DraftedSuggestion) => void,
) {
  let container: HTMLDivElement;
  let root: Root;
  let client: QueryClient;

  beforeEach(() => {
    (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = false;
  });

  function buttons(label: string): HTMLButtonElement[] {
    return Array.from(container.querySelectorAll("button")).filter(
      (candidate) =>
        candidate.getAttribute("aria-label") === label ||
        candidate.textContent?.trim() === label,
    );
  }

  // Query results reach their observers on a timer.
  async function queriesSettled() {
    await act(() => settleAsyncWork(0));
  }

  return {
    buttons,
    queriesSettled,
    text: () => container.textContent ?? "",
    async render(cards: FlashcardManageItem[], total?: number) {
      client = new QueryClient();
      await act(async () => {
        root.render(
          <QueryClientProvider client={client}>
            <TriageHarness cards={cards} onDraft={onDraft} total={total} />
          </QueryClientProvider>,
        );
      });
    },
    rowFronts(): string[] {
      return Array.from(
        container.querySelectorAll('[data-slot="table-body"] a'),
        (link) => link.textContent ?? "",
      );
    },
    async click(label: string, index = 0) {
      const target = buttons(label)[index];
      if (!target) throw new Error(`No button "${label}" #${index}`);
      await act(async () => target.click());
    },
    /** What every card write in the manager does once it is saved. */
    async cardsSaved() {
      await act(async () => invalidateFlashcardViews(client));
      await queriesSettled();
    },
    /** Navigate away: the list unmounts. */
    async leaveList() {
      await act(async () => root.render(<div />));
    },
  };
}
