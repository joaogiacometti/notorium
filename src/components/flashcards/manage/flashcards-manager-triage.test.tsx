import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FlashcardsManagerTable } from "@/components/flashcards/manage/flashcards-manager-table";
import { arrangeDuplicateBlocks } from "@/components/flashcards/manage/triage-rows";
import { TriageProvider } from "@/components/flashcards/manage/triage-suggestion-cell";
import { useFlashcardTriage } from "@/components/flashcards/manage/use-flashcard-triage";
import type {
  FlashcardTriageResult,
  TriageCard,
  TriageSuggestion,
} from "@/features/flashcard-triage/contract";
import { triageDraft } from "@/features/flashcard-triage/contract";
import type { FlashcardManageItem } from "@/features/flashcards/types";
import { testDocument } from "@/test/document";

type ReactActEnvironmentGlobal = typeof globalThis & {
  IS_REACT_ACT_ENVIRONMENT?: boolean;
};

/** Stands in for the AI endpoint: answers each run with the queued result. */
class FakeTriageEndpoint {
  readonly requests: string[][] = [];
  next: FlashcardTriageResult = { suggestions: [] };

  async fetch(request: string[]) {
    this.requests.push(request);
    return this.next;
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

function rewriteOf(id: string, splitInto = 1): TriageSuggestion {
  return {
    kind: "rewrite",
    card: card(id),
    concept: "How DNS caching speeds up lookups",
    reason: "Exam exercise.",
    drafts: Array.from({ length: splitInto }, (_, index) => ({
      front: testDocument(`Why does DNS caching help, part ${index + 1}?`),
      back: testDocument("Answers repeat queries without asking upstream."),
    })),
  };
}

function mergeOf(keep: string, duplicate: string): TriageSuggestion {
  return {
    kind: "merge",
    keep: card(keep),
    duplicates: [card(duplicate)],
    reason: "Same question.",
    draft: {
      front: testDocument("What does DNS resolve?"),
      back: testDocument("Domain names to IP addresses."),
    },
  };
}

const draftValues = {
  folderId: "folder-networks",
  front: testDocument("What does DNS resolve?"),
  back: testDocument("Domain names to IP addresses."),
  speakFront: false,
};

// The manager's wiring, reduced to the table and the toolbar's triggers.
function TriageHarness({
  cards,
  onDraft,
}: Readonly<{
  cards: FlashcardManageItem[];
  onDraft: (suggestion: TriageSuggestion) => void;
}>) {
  const triage = useFlashcardTriage({ onDraft });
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
        onClick={() => {
          const merge = mergeOf("a", "b");
          if (merge.kind === "merge") void triage.saveMerge(merge, draftValues);
        }}
      >
        Merged draft saved
      </button>
      <p>{`${triage.countFor(ids)} suggestions`}</p>
      <TriageProvider triage={triage} blockPositions={arranged.positions}>
        <FlashcardsManagerTable
          flashcards={arranged.rows}
          total={cards.length}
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

  async function render(cards: FlashcardManageItem[]) {
    await act(async () => {
      root.render(
        <QueryClientProvider client={new QueryClient()}>
          <TriageHarness cards={cards} onDraft={onDraft} />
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

  it("opens the merged draft and merges the duplicates into it once saved", async () => {
    if (endpoint.current) {
      endpoint.current.next = {
        suggestions: [mergeOf("a", "b")],
      };
    }
    await render([row("a"), row("b")]);
    await click("Analyze");

    await click("Merge 2 cards");

    expect(onDraft).toHaveBeenCalledWith(mergeOf("a", "b"));
    expect(mergeFlashcardsMock).not.toHaveBeenCalled();
    await click("Merged draft saved");
    expect(mergeFlashcardsMock).toHaveBeenCalledWith({
      keepId: "a",
      duplicateIds: ["b"],
      card: draftValues,
    });
    expect(buttons("Merge 2 cards")).toHaveLength(0);
  });

  it("keeps a merged card read aloud when one of the duplicates was", () => {
    const merge = mergeOf("a", "b");
    if (merge.kind !== "merge") throw new Error("not a merge");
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

    expect(onDraft).toHaveBeenCalledWith(rewriteOf("c"));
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
});
