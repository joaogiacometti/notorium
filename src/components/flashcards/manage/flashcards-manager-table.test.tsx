import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FlashcardsManagerTable } from "@/components/flashcards/manage/flashcards-manager-table";
import type { FlashcardManageItem } from "@/features/flashcards/types";
import { testDocument } from "@/test/document";

type ReactActEnvironmentGlobal = typeof globalThis & {
  IS_REACT_ACT_ENVIRONMENT?: boolean;
};

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

vi.mock("@/components/flashcards/manage/flashcards-table-row-actions", () => ({
  FlashcardsTableRowActions: () => null,
}));

function createFlashcard(
  overrides: Partial<FlashcardManageItem> = {},
): FlashcardManageItem {
  return {
    id: "flashcard-1",
    folderId: "deck-1",
    type: "basic",
    front: testDocument("Very long front content for a flashcard manager row"),
    folderName: "Biology",
    folderPath: "Biology::Cells",
    updatedAt: new Date("2026-04-20T10:00:00.000Z"),
    studyLaterAt: null,
    archivedAt: null,
    lapseCount: 0,
    ...overrides,
  };
}

describe("FlashcardsManagerTable", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = false;
    vi.clearAllMocks();
  });

  it("shows the front's text and leaves the cut to CSS", async () => {
    await renderTable([createFlashcard()]);

    expect(container.textContent).toContain(
      "Very long front content for a flashcard manager row",
    );
  });

  it("renders front math instead of its LaTeX source", async () => {
    await renderTable([
      createFlashcard({
        front: testDocument(
          '<p>What is <span data-type="inline-math" data-latex="\\mathcal{N}(\\mu, \\sigma^2)"></span>?</p>',
        ),
      }),
    ]);

    const link = container.querySelector('[data-slot="table-body"] a');
    expect(link?.querySelector(".katex")).not.toBe(null);
    // KaTeX keeps the source in hidden MathML; only the surrounding text is plain.
    const plain = link?.cloneNode(true) as HTMLElement;
    for (const math of plain.querySelectorAll(".katex")) math.remove();
    expect(plain.textContent).toBe("What is  ?");
  });

  it("links each front to its card, so it opens in a new tab like any link", async () => {
    await renderTable([createFlashcard({ id: "card-7" })]);

    const link = container.querySelector<HTMLAnchorElement>(
      '[data-slot="table-body"] a',
    );
    expect(link?.getAttribute("href")).toBe("/flashcards/card-7");
    expect(link?.textContent).toBe(
      "Very long front content for a flashcard manager row",
    );
  });

  it("marks study-later rows like archived ones", async () => {
    await renderTable([
      createFlashcard({ id: "plain" }),
      createFlashcard({ id: "marked", studyLaterAt: new Date() }),
    ]);

    expect(
      container.querySelectorAll(
        '[aria-label="Study later"]:not([aria-hidden="true"])',
      ),
    ).toHaveLength(1);
  });

  it("marks archived rows so they read as out of review", async () => {
    await renderTable([
      createFlashcard({ id: "active" }),
      createFlashcard({ id: "archived", archivedAt: new Date() }),
    ]);

    expect(
      container.querySelectorAll(
        '[aria-label="Archived"]:not([aria-hidden="true"])',
      ),
    ).toHaveLength(1);
  });

  it.each([
    [1, "1 flashcard"],
    [30, "30 flashcards · Page 1 of 2"],
  ])("counts %i matching cards beside the page", async (total, label) => {
    await renderTable([createFlashcard()], { total });

    expect(container.querySelector('[role="status"]')?.textContent).toBe(label);
  });

  it("hides the page arrows when everything fits on one page", async () => {
    await renderTable([createFlashcard()], { total: 1 });

    expect(container.querySelector('[aria-label="Next"]')).toBeNull();
  });

  it("formats stored :: folder paths with slash separators on desktop and phones", async () => {
    await renderTable([createFlashcard({ folderPath: "CS::AI::Search" })]);

    const frontCell = container
      .querySelector('a[href="/flashcards/flashcard-1"]')
      ?.closest('[data-slot="table-cell"]');

    expect(frontCell?.textContent).toContain("CS › AI › Search");
    expect(container.textContent).toContain("CS › AI › Search");
    expect(container.textContent).not.toContain("CS::AI::Search");
  });

  it("shows lapse counts only when asked", async () => {
    const flashcards = [createFlashcard({ lapseCount: 6 })];

    await renderTable(flashcards);
    expect(container.querySelector('[aria-label="Forgotten 6 times"]')).toBe(
      null,
    );

    await renderTable(flashcards, { showLapseCount: true });
    expect(
      container.querySelector('[aria-label="Forgotten 6 times"]')?.textContent,
    ).toBe("6");
  });

  it("distinguishes an empty collection from an empty filter result", async () => {
    await renderTable([]);
    expect(container.textContent).toContain("Create a flashcard");
    await renderTable([], { filtered: true });
    expect(container.textContent).toContain(
      "No flashcards match your filters.",
    );
  });

  async function renderTable(
    flashcards: FlashcardManageItem[],
    {
      filtered = false,
      showLapseCount = false,
      total = flashcards.length,
    }: { filtered?: boolean; showLapseCount?: boolean; total?: number } = {},
  ) {
    await act(async () => {
      root.render(
        <FlashcardsManagerTable
          flashcards={flashcards}
          total={total}
          selectedFlashcardIds={[]}
          pageIndex={0}
          pageSize={25}
          isLoading={false}
          onEmptyAction={() => {}}
          filtered={filtered}
          showLapseCount={showLapseCount}
          onCopyRequested={() => {}}
          onMoveRequested={() => {}}
          onPageIndexChange={() => {}}
          onDeleteRequested={() => {}}
          onResetRequested={() => {}}
          onStudyLaterToggleRequested={() => {}}
          onArchiveToggleRequested={() => {}}
          onSelectedFlashcardIdsChange={() => {}}
          getRowHref={(flashcard) => `/flashcards/${flashcard.id}`}
        />,
      );
    });
  }
});
