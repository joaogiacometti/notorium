import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FlashcardsManagerTable } from "@/components/flashcards/manage/flashcards-manager-table";
import {
  startDrafting,
  type TriageDrafting,
} from "@/components/flashcards/manage/triage-draft-dialogs";
import { arrangeDuplicateBlocks } from "@/components/flashcards/manage/triage-rows";
import { TriageProvider } from "@/components/flashcards/manage/triage-suggestion-cell";
import { useFlashcardTriage } from "@/components/flashcards/manage/use-flashcard-triage";
import type {
  DraftedSuggestion,
  FixSuggestion,
  FlashcardTriageResult,
  TriageCard,
  TriageDraft,
  TriageSuggestion,
} from "@/features/flashcard-triage/contract";
import {
  suggestionCards,
  triageDraft,
} from "@/features/flashcard-triage/contract";
import type { FlashcardManageItem } from "@/features/flashcards/types";
import { testDocument } from "@/test/document";

type ReactActEnvironmentGlobal = typeof globalThis & {
  IS_REACT_ACT_ENVIRONMENT?: boolean;
};

/**
 * Stands in for the AI endpoint: answers each run with the queued result, and
 * each draft request, once `releaseDrafts` is called, with a merge's or a
 * rewrite's draft (or a failure, with `failDrafts`).
 */
class FakeTriageEndpoint {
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

const {
  endpoint,
  setFlashcardsArchivedMock,
  mergeFlashcardsMock,
  replaceFlashcardMock,
  toastMock,
} = vi.hoisted(() => ({
  endpoint: { current: null as FakeTriageEndpoint | null },
  setFlashcardsArchivedMock: vi.fn(),
  mergeFlashcardsMock: vi.fn(),
  replaceFlashcardMock: vi.fn(),
  toastMock: { success: vi.fn(), info: vi.fn(), error: vi.fn() },
}));

vi.mock("@/lib/read-api/flashcard-triage", () => ({
  fetchFlashcardTriage: (request: string[]) => endpoint.current?.fetch(request),
  fetchTriageDrafts: (suggestion: FixSuggestion, signal?: AbortSignal) =>
    endpoint.current?.fetchDrafts(suggestion, signal),
}));
vi.mock("@/app/actions/flashcards", () => ({
  setFlashcardsArchived: setFlashcardsArchivedMock,
  bulkSetFlashcardsStudyLater: vi.fn(),
}));
vi.mock("@/app/actions/flashcard-triage", () => ({
  mergeFlashcards: mergeFlashcardsMock,
  replaceFlashcard: replaceFlashcardMock,
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/components/flashcards/manage/flashcards-table-row-actions", () => ({
  FlashcardsTableRowActions: () => null,
}));
vi.mock("sonner", () => ({ toast: toastMock }));

function row(id: string, archived = false): FlashcardManageItem {
  return {
    id,
    folderId: "folder-networks",
    front: testDocument(`Front ${id}`),
    folderName: "Networks",
    folderPath: "Networks",
    updatedAt: new Date("2026-04-20T10:00:00.000Z"),
    studyLaterAt: null,
    archivedAt: archived ? new Date() : null,
    lapseCount: 0,
  };
}

function card(id: string): TriageCard {
  return {
    id,
    frontText: `Front ${id}`,
    backText: `Back ${id}`,
    folderId: "folder-networks",
    folderPath: "Networks",
    lapseCount: 0,
    speakFront: false,
  };
}

const mergedDraft: TriageDraft = {
  front: testDocument("What does DNS resolve?"),
  back: testDocument("Domain names to IP addresses."),
};

const rewrittenDraft: TriageDraft = {
  front: testDocument("Why does DNS caching help?"),
  back: testDocument("Answers repeat queries without asking upstream."),
};

function rewriteOf(id: string): Extract<TriageSuggestion, { kind: "rewrite" }> {
  return {
    kind: "rewrite",
    card: card(id),
    concept: "How DNS caching speeds up lookups",
    reason: "Exam exercise.",
  };
}

function mergeOf(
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

const draftValues = {
  folderId: "folder-networks",
  front: testDocument("What does DNS resolve?"),
  back: testDocument("Domain names to IP addresses."),
  speakFront: false,
};

function reviewedCards(reviewing: TriageDrafting | null): string {
  if (!reviewing) return "none";
  const suggestion =
    reviewing.kind === "single" ? reviewing.suggestion : reviewing.rewrite;
  return suggestionCards(suggestion)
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
  const triage = useFlashcardTriage({
    onDraft: (suggestion) => {
      onDraft(suggestion);
      setReviewing((current) => current ?? startDrafting(suggestion));
    },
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
          showLapseCount={false}
          onCopyRequested={() => {}}
          onMoveRequested={() => {}}
          onPageIndexChange={() => {}}
          onPageSizeChange={() => {}}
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

describe("triage in the manage list", () => {
  let container: HTMLDivElement;
  let root: Root;
  const onDraft = vi.fn();

  beforeEach(() => {
    (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = true;
    endpoint.current = new FakeTriageEndpoint();
    setFlashcardsArchivedMock.mockResolvedValue({
      success: true,
      archivedAt: new Date(),
    });
    mergeFlashcardsMock.mockResolvedValue({
      success: true,
      flashcard: { id: "a" },
    });
    replaceFlashcardMock.mockResolvedValue({ success: true, flashcards: [] });
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = false;
    vi.clearAllMocks();
  });

  async function render(cards: FlashcardManageItem[], total?: number) {
    await act(async () => {
      root.render(
        <QueryClientProvider client={new QueryClient()}>
          <TriageHarness cards={cards} onDraft={onDraft} total={total} />
        </QueryClientProvider>,
      );
    });
  }

  function buttons(label: string): HTMLButtonElement[] {
    return Array.from(container.querySelectorAll("button")).filter(
      (candidate) =>
        candidate.getAttribute("aria-label") === label ||
        candidate.textContent?.trim() === label,
    );
  }

  function rowFronts(): string[] {
    return Array.from(
      container.querySelectorAll('[data-slot="table-body"] a'),
      (link) => link.textContent ?? "",
    );
  }

  async function click(label: string, index = 0) {
    const target = buttons(label)[index];
    if (!target) throw new Error(`No button "${label}" #${index}`);
    await act(async () => target.click());
  }

  it("analyzes the page's active cards and shows only the suggested ones, duplicates in one block", async () => {
    if (endpoint.current) {
      endpoint.current.next = {
        suggestions: [mergeOf("a", "c")],
      };
    }
    await render([row("a"), row("b"), row("c"), row("d", true)]);

    await click("Analyze");

    expect(endpoint.current?.requests).toEqual([["a", "b", "c"]]);
    expect(rowFronts()).toEqual(["Front a", "Front c"]);
    expect(container.textContent).toContain("1 suggestions");
    expect(buttons("Merge 2 cards")).toHaveLength(1);
  });

  it("pulls a duplicate from another page into the block", async () => {
    if (endpoint.current) {
      endpoint.current.next = {
        suggestions: [mergeOf("a", "elsewhere")],
      };
    }
    await render([row("a"), row("b")]);

    await click("Analyze");

    expect(rowFronts()).toEqual(["Front a", "Front elsewhere"]);
  });

  it("drafts in the background and opens the merged card once ready, merging the duplicates when saved", async () => {
    if (endpoint.current) {
      endpoint.current.next = {
        suggestions: [mergeOf("a", "b")],
      };
    }
    await render([row("a"), row("b")]);
    await click("Analyze");
    expect(endpoint.current?.draftRequests[0]?.suggestion).toEqual(
      mergeOf("a", "b"),
    );

    await click("Merge 2 cards");
    expect(buttons("Drafting…")[0]?.disabled).toBe(true);
    expect(onDraft).not.toHaveBeenCalled();
    await act(async () => endpoint.current?.releaseDrafts());

    expect(endpoint.current?.draftRequests).toHaveLength(1);
    expect(onDraft).toHaveBeenCalledWith({
      ...mergeOf("a", "b"),
      drafts: [mergedDraft],
    });
    expect(mergeFlashcardsMock).not.toHaveBeenCalled();
    await click("Merged draft saved");
    expect(mergeFlashcardsMock).toHaveBeenCalledWith({
      keepId: "a",
      duplicateIds: ["b"],
      card: draftValues,
    });
    expect(buttons("Merge 2 cards")).toHaveLength(0);
  });

  it("opens a suggestion drafted in the background right away", async () => {
    if (endpoint.current) {
      endpoint.current.next = { suggestions: [rewriteOf("c")] };
    }
    await render([row("c")]);
    await click("Analyze");
    await act(async () => endpoint.current?.releaseDrafts());
    expect(onDraft).not.toHaveBeenCalled();

    await click("Rewrite");

    expect(onDraft).toHaveBeenCalledWith({
      ...rewriteOf("c"),
      drafts: [rewrittenDraft],
    });
    expect(endpoint.current?.draftRequests).toHaveLength(1);
  });

  it("drafts a few suggestions at a time, then the rest", async () => {
    const ids = ["c1", "c2", "c3", "c4", "c5", "c6"];
    if (endpoint.current) {
      endpoint.current.next = { suggestions: ids.map((id) => rewriteOf(id)) };
    }
    await render(ids.map((id) => row(id)));
    await click("Analyze");
    expect(endpoint.current?.draftRequests).toHaveLength(4);

    await act(async () => endpoint.current?.releaseDrafts());

    expect(
      endpoint.current?.draftRequests.map(
        ({ suggestion }) => suggestionCards(suggestion)[0]?.id,
      ),
    ).toEqual(ids);
  });

  it("keeps a merged card read aloud when one of the duplicates was", () => {
    const merge = { ...mergeOf("a", "b"), drafts: [mergedDraft] };
    const spoken = {
      ...merge,
      duplicates: [{ ...card("b"), speakFront: true }],
    };

    expect(triageDraft(merge)?.speakFront).toBe(false);
    expect(triageDraft(spoken)?.speakFront).toBe(true);
  });

  it("archives a low-value card when its suggestion is accepted", async () => {
    if (endpoint.current) {
      endpoint.current.next = {
        suggestions: [
          { kind: "archive", card: card("x"), reason: "Course logistics." },
          { kind: "archive", card: card("y"), reason: "Slide reference." },
        ],
      };
    }
    await render([row("x"), row("y")]);
    await click("Analyze");
    // Archiving needs no drafted cards.
    expect(endpoint.current?.draftRequests).toEqual([]);

    await click("Archive", 0);

    expect(setFlashcardsArchivedMock).toHaveBeenCalledWith({
      ids: ["x"],
      archived: true,
    });
    expect(buttons("Archive")).toHaveLength(1);
  });

  it("keeps the suggestion when the merge cannot be saved", async () => {
    if (endpoint.current) {
      endpoint.current.next = { suggestions: [mergeOf("a", "b")] };
    }
    mergeFlashcardsMock.mockResolvedValueOnce({
      success: false,
      errorCode: "flashcards.duplicateFront",
    });
    await render([row("a"), row("b")]);
    await click("Analyze");

    await click("Merged draft saved");

    expect(rowFronts()).toEqual(["Front a", "Front b"]);
    expect(buttons("Merge 2 cards")).toHaveLength(1);
  });

  it("opens the rewrite's draft and replaces the old card once it is saved", async () => {
    if (endpoint.current) {
      endpoint.current.next = {
        suggestions: [rewriteOf("c")],
      };
    }
    await render([row("c")]);
    await click("Analyze");
    expect(container.textContent).toContain(
      "Better as: How DNS caching speeds up lookups",
    );

    await click("Rewrite");
    await act(async () => endpoint.current?.releaseDrafts());

    expect(onDraft).toHaveBeenCalledWith({
      ...rewriteOf("c"),
      drafts: [rewrittenDraft],
    });
    expect(replaceFlashcardMock).not.toHaveBeenCalled();
    await click("Draft saved");
    expect(replaceFlashcardMock).toHaveBeenCalledWith({
      cardId: "c",
      cards: [draftValues],
    });
    expect(buttons("Rewrite")).toHaveLength(0);
  });

  it("keeps a card as is without writing anything", async () => {
    if (endpoint.current) {
      endpoint.current.next = {
        suggestions: [
          { kind: "archive", card: card("a"), reason: "Course logistics." },
        ],
      };
    }
    await render([row("a")]);
    await click("Analyze");

    await click("Dismiss");

    expect(setFlashcardsArchivedMock).not.toHaveBeenCalled();
    expect(container.textContent).not.toContain("Course logistics.");
  });

  it("returns to the plain list when the user is done", async () => {
    if (endpoint.current) {
      endpoint.current.next = {
        suggestions: [
          { kind: "archive", card: card("a"), reason: "Course logistics." },
          { kind: "archive", card: card("b"), reason: "Slide reference." },
        ],
      };
    }
    await render([row("a"), row("b"), row("c")]);
    await click("Analyze");
    expect(buttons("Archive")).toHaveLength(2);
    expect(rowFronts()).toEqual(["Front a", "Front b"]);

    await click("Clear suggestions");

    expect(buttons("Archive")).toHaveLength(0);
    expect(rowFronts()).toEqual(["Front a", "Front b", "Front c"]);
    expect(container.textContent).toContain("0 suggestions");
    expect(setFlashcardsArchivedMock).not.toHaveBeenCalled();
  });

  it("drafts again when opened after a quiet background failure, and says so if it fails", async () => {
    if (endpoint.current) {
      endpoint.current.next = { suggestions: [rewriteOf("c")] };
      endpoint.current.failDrafts = true;
    }
    await render([row("c")]);
    await click("Analyze");
    await act(async () => endpoint.current?.releaseDrafts());
    expect(toastMock.error).not.toHaveBeenCalled();

    await click("Rewrite");
    await act(async () => endpoint.current?.releaseDrafts());

    expect(endpoint.current?.draftRequests).toHaveLength(2);
    expect(onDraft).not.toHaveBeenCalled();
    expect(toastMock.error).toHaveBeenCalled();
    expect(buttons("Rewrite")[0]?.disabled).toBe(false);
  });

  it("cancels the drafting and opens nothing when the suggestion is dismissed", async () => {
    if (endpoint.current) {
      endpoint.current.next = { suggestions: [rewriteOf("c")] };
    }
    await render([row("c")]);
    await click("Analyze");

    await click("Rewrite");
    await click("Dismiss");
    await act(async () => endpoint.current?.releaseDrafts());

    expect(endpoint.current?.draftRequests[0]?.signal?.aborted).toBe(true);
    expect(onDraft).not.toHaveBeenCalled();
    expect(toastMock.error).not.toHaveBeenCalled();
    expect(container.textContent).not.toContain("Better as:");
  });

  it("opens the first ready of several opened suggestions without replacing its review", async () => {
    if (endpoint.current) {
      endpoint.current.next = {
        suggestions: [mergeOf("a", "b"), rewriteOf("c")],
      };
    }
    await render([row("a"), row("b"), row("c")]);
    await click("Analyze");

    await click("Rewrite");
    await click("Merge 2 cards");
    expect(buttons("Drafting…")).toHaveLength(2);
    await act(async () => endpoint.current?.releaseDrafts());

    expect(container.textContent).toContain("Reviewing: a,b");
    expect(endpoint.current?.draftRequests).toHaveLength(2);

    // The rewrite waits, drafted, until the user is done with the merge.
    await click("Close review");
    await click("Rewrite");

    expect(container.textContent).toContain("Reviewing: c");
    expect(endpoint.current?.draftRequests).toHaveLength(2);
  });

  it("reopens a drafted suggestion without drafting it again", async () => {
    if (endpoint.current) {
      endpoint.current.next = { suggestions: [mergeOf("a", "b")] };
    }
    await render([row("a"), row("b")]);
    await click("Analyze");
    await click("Merge 2 cards");
    await act(async () => endpoint.current?.releaseDrafts());
    await click("Close review");

    await click("Merge 2 cards");

    expect(endpoint.current?.draftRequests).toHaveLength(1);
    expect(onDraft).toHaveBeenCalledTimes(2);
    expect(container.textContent).toContain("Reviewing: a,b");
  });

  it("cancels a pending draft when its cards are analyzed again", async () => {
    if (endpoint.current) {
      endpoint.current.next = { suggestions: [rewriteOf("c")] };
    }
    await render([row("c")]);
    await click("Analyze");
    await click("Rewrite");

    await click("Analyze");
    await act(async () => endpoint.current?.releaseDrafts());

    expect(endpoint.current?.draftRequests[0]?.signal?.aborted).toBe(true);
    expect(onDraft).not.toHaveBeenCalled();
  });

  it("stays on the analyzed page until its suggestions are cleared", async () => {
    if (endpoint.current) {
      endpoint.current.next = {
        suggestions: [
          { kind: "archive", card: card("a"), reason: "Course logistics." },
        ],
      };
    }
    await render([row("a"), row("b")], 40);
    expect(buttons("Next")).toHaveLength(1);

    await click("Analyze");

    expect(buttons("Next")).toHaveLength(0);
    expect(buttons("Previous")).toHaveLength(0);
    expect(buttons("Rows")).toHaveLength(0);
    expect(container.textContent).toContain("Suggestions for page 1 of 2");

    await click("Clear suggestions");

    expect(buttons("Next")).toHaveLength(1);
    expect(container.textContent).toContain("40 flashcards");
  });

  it("cancels background drafting and starts no more when the list unmounts", async () => {
    const ids = ["c1", "c2", "c3", "c4", "c5", "c6"];
    if (endpoint.current) {
      endpoint.current.next = { suggestions: ids.map((id) => rewriteOf(id)) };
    }
    await render(ids.map((id) => row(id)));
    await click("Analyze");

    await act(async () => root.render(<div />));
    await act(async () => endpoint.current?.releaseDrafts());

    expect(endpoint.current?.draftRequests).toHaveLength(4);
    expect(
      endpoint.current?.draftRequests.every(
        (request) => request.signal?.aborted,
      ),
    ).toBe(true);
  });
});
