import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ReviewSessionScreen } from "@/components/flashcards/review/review-session-screen";
import type { FlashcardReviewEntity } from "@/features/flashcard-review/types";
import { formatFlashcardsAsMarkdown } from "@/lib/clipboard/flashcard-content";
import type { RichTextDocument } from "@/lib/editor/document";
import { documentToHtml } from "@/lib/editor/document-html";
import { testDocument } from "@/test/document";
import { FakeClipboard } from "@/test/fake-clipboard";

type ReactActEnvironmentGlobal = typeof globalThis & {
  IS_REACT_ACT_ENVIRONMENT?: boolean;
};

vi.mock("@/app/actions/flashcards", () => ({
  editFlashcard: vi.fn(),
}));

vi.mock("@/components/shared/lazy-tiptap-renderer", () => ({
  LazyTiptapRenderer: ({ content }: { content: RichTextDocument }) => (
    <div>{documentToHtml(content)}</div>
  ),
}));

const baseHandlers = {
  onReveal: vi.fn(),
  onGrade: vi.fn(),
  onExit: vi.fn(),
  onEditFlashcard: vi.fn(),
  onResetFlashcard: vi.fn(),
  onDeleteFlashcard: vi.fn(),
  onUndoReview: vi.fn(),
  onStopEditing: vi.fn(),
  onFlashcardUpdated: vi.fn(),
  onToggleStudyLater: vi.fn(),
  onArchiveFlashcard: vi.fn(),
};

function makeCard(): FlashcardReviewEntity {
  return {
    id: "card-1",
    part: 1,
    lastPart: 1,
    type: "basic",
    occlusion: null,
    front: testDocument("<p>Front</p>"),
    back: testDocument("<p>Back</p>"),
    state: "new",
    dueAt: new Date("2026-03-07T11:00:00.000Z"),
    stability: null,
    stabilityFast: null,
    difficulty: null,
    intervalDays: 0,
    learningStep: null,
    lastReviewedAt: null,
    reviewCount: 0,
    lapseCount: 0,
    studyLaterAt: null,
    speakFront: false,
    folderId: "deck-1",
    folderName: "Biology",
    folderPath: "Biology",
  };
}

describe("ReviewSessionScreen", () => {
  let container: HTMLDivElement;
  let root: Root;
  let clipboard: FakeClipboard | null = null;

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
    document.body.replaceChildren();
    clipboard?.uninstall();
    clipboard = null;
    vi.useRealTimers();
    vi.clearAllMocks();
    (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = false;
  });

  it("shows the scratchpad toggle and card actions menu before the exit button", async () => {
    await renderReviewSessionScreen();

    const headerButtons = container.querySelectorAll("button");

    expect(headerButtons[0]?.getAttribute("aria-label")).toBe("Draw");
    expect(headerButtons[1]?.getAttribute("aria-label")).toBe(
      "Open review actions",
    );
    expect(headerButtons[2]?.getAttribute("aria-label")).toBe("Exit review");
  });

  it("uses distinct icons for Draw in the header and Edit in the actions menu", async () => {
    await renderReviewSessionScreen();

    const drawIcon = container.querySelector(
      'button[aria-label="Draw"] svg',
    )?.innerHTML;
    const editItem = await clickMenuItem("Edit");
    const editIcon = editItem?.querySelector("svg")?.innerHTML;

    expect(drawIcon).toBeTruthy();
    expect(editIcon).toBeTruthy();
    expect(drawIcon).not.toBe(editIcon);
  });

  it("runs edit, reset, and delete from the card actions menu", async () => {
    await renderReviewSessionScreen();

    await clickMenuItem("Edit");
    await clickMenuItem("Reset");
    await clickMenuItem("Delete");

    expect(baseHandlers.onEditFlashcard).toHaveBeenCalledOnce();
    expect(baseHandlers.onResetFlashcard).toHaveBeenCalledOnce();
    expect(baseHandlers.onDeleteFlashcard).toHaveBeenCalledOnce();
  });

  it("marks the card study later from the card actions menu", async () => {
    const onToggleStudyLater = vi.fn();
    await renderReviewSessionScreen({ onToggleStudyLater });

    const item = await clickMenuItem("Study later");

    expect(item?.getAttribute("aria-checked")).toBe("false");
    expect(onToggleStudyLater).toHaveBeenCalledOnce();
    expect(container.textContent).not.toContain("Study later");
  });

  it("labels a marked card and shows the menu item checked", async () => {
    const onToggleStudyLater = vi.fn();
    await renderReviewSessionScreen({
      currentCard: { ...makeCard(), studyLaterAt: new Date() },
      onToggleStudyLater,
    });

    expect(container.textContent).toContain("Study later");
    const item = await clickMenuItem("Study later");

    expect(item?.getAttribute("aria-checked")).toBe("true");
    expect(onToggleStudyLater).toHaveBeenCalledOnce();
  });

  it("copies the current card as Markdown from the card actions menu", async () => {
    clipboard = new FakeClipboard().install();
    await renderReviewSessionScreen();

    await clickMenuItem("Copy");

    expect(clipboard?.lastText()).toBe(
      formatFlashcardsAsMarkdown([
        {
          front: testDocument("<p>Front</p>"),
          back: testDocument("<p>Back</p>"),
          occlusion: null,
          folderPath: "Biology",
        },
      ]),
    );
  });

  it("offers the latest review undo from the card actions menu", async () => {
    await renderReviewSessionScreen({ canUndoReview: true });

    await clickMenuItem("Undo last review");

    expect(baseHandlers.onUndoReview).toHaveBeenCalledOnce();
  });

  it("clears the rating while the learner reads the next card", async () => {
    vi.useFakeTimers();
    await renderReviewSessionScreen({
      lastRating: { id: "turn-1", grade: "hard" },
    });
    expect(container.textContent).toContain("Rated Hard");
    act(() => {
      vi.advanceTimersByTime(1500);
    });
    expect(container.textContent).not.toContain("Rated Hard");
  });

  it("acknowledges the chosen grade without exposing it during the next answer", async () => {
    const lastRating = { id: "turn-1", grade: "easy" } as const;
    await renderReviewSessionScreen({ lastRating });
    expect(container.querySelector('[role="status"]')?.textContent).toBe(
      "Rated Easy",
    );
    await renderReviewSessionScreen({ lastRating, revealed: true });
    expect(container.textContent).not.toContain("Rated Easy");
  });

  // The grade exit captures the next card too; a stamp on it would linger
  // over that card until the exit ends.
  it("stamps no grade on the next card while its answer is hidden", async () => {
    await renderReviewSessionScreen({
      lastRating: { id: "turn-1", grade: "good" },
    });
    const card = container.querySelector("[data-review-card]");
    expect(card?.textContent).toContain("Front");
    expect(card?.textContent).not.toContain("Good");
  });

  it("sums up a finished session by the reviews the learner did", async () => {
    await renderReviewSessionScreen({
      currentCard: null,
      reviewCount: 2,
      gradeCounts: { again: 1, hard: 0, good: 1, easy: 0 },
    });
    expect(container.textContent).toContain("All caught up");
    expect(container.textContent).toContain("2 reviews done");
    expect(
      container.querySelector('[aria-label="Your ratings"]')?.textContent,
    ).toContain("1Again");
  });

  it("mentions learning cards returning later today when the queue empties", async () => {
    const now = new Date("2026-04-12T10:02:00.000Z");
    vi.useFakeTimers();
    vi.setSystemTime(now);

    await renderReviewSessionScreen({
      currentCard: null,
      reviewCount: 3,
      learningLaterTodayCount: 1,
      nextLearningDueAt: new Date("2026-04-12T10:40:00.000Z"),
    });

    expect(container.textContent).toContain("All caught up for now");
    expect(container.textContent).toContain(
      "1 learning card returns later today, in 18 minutes.",
    );

    await renderReviewSessionScreen({
      currentCard: null,
      reviewCount: 0,
      learningLaterTodayCount: 3,
      nextLearningDueAt: new Date("2026-04-12T13:20:00.000Z"),
    });

    expect(container.textContent).toContain("All caught up for now");
    expect(container.textContent).toContain(
      "3 learning cards return later today, starting in about 3 hours.",
    );
  });

  it("keeps the summary while exit waits for saves to land", async () => {
    await renderReviewSessionScreen({
      currentCard: null,
      reviewCount: 1,
      exiting: true,
    });

    expect(container.textContent).toContain("All caught up");
    const exit = Array.from(container.querySelectorAll("button")).find(
      (button) => button.textContent === "Exit review",
    );
    expect(exit?.disabled).toBe(true);
    expect(exit?.getAttribute("aria-busy")).toBe("true");
  });

  it("keeps undo available after the last due card is graded", async () => {
    await renderReviewSessionScreen({
      currentCard: null,
      canUndoReview: true,
    });

    await act(async () =>
      Array.from(container.querySelectorAll("button"))
        .find((b) => b.textContent === "Undo last review")
        ?.click(),
    );

    expect(baseHandlers.onUndoReview).toHaveBeenCalledOnce();
  });

  it("offers to retry an incomplete queue without claiming completion", async () => {
    const retry = vi.fn();
    await renderReviewSessionScreen({
      currentCard: null,
      reviewCount: 1,
      onRetry: retry,
    });
    expect(container.textContent).not.toContain("All caught up");
    expect(container.querySelector('[role="alert"]')?.textContent).toContain(
      "more cards",
    );
    await act(async () =>
      Array.from(container.querySelectorAll("button"))
        .find((b) => b.textContent === "Retry")
        ?.click(),
    );
    expect(retry).toHaveBeenCalledOnce();
  });

  it("shows loading instead of caught up while more due cards are loading", async () => {
    await renderReviewSessionScreen({
      currentCard: null,
      isLoadingMoreCards: true,
    });

    expect(document.body.textContent).toContain("Loading more cards");
    expect(document.body.textContent).not.toContain("All caught up");

    await act(async () => {
      Array.from(document.body.querySelectorAll("button"))
        .find((button) => button.textContent === "Exit review")
        ?.click();
    });

    expect(baseHandlers.onExit).toHaveBeenCalledOnce();
  });

  it("does not show scheduling outcomes before the user grades the card", async () => {
    await renderReviewSessionScreen({
      revealed: true,
    });

    const gradeButtons = Array.from(
      container.querySelectorAll<HTMLButtonElement>(
        // The scratchpad toggle is the one with a pressed state.
        "button[aria-keyshortcuts]:not([aria-pressed])",
      ),
    );

    expect(gradeButtons.map((button) => button.textContent)).toEqual([
      "Again",
      "Hard",
      "Good",
      "Easy",
    ]);
    expect(
      gradeButtons.map((button) => button.getAttribute("aria-keyshortcuts")),
    ).toEqual(["1", "2", "3", "4"]);
  });

  async function clickMenuItem(label: string) {
    await act(async () => {
      container
        .querySelector<HTMLButtonElement>(
          'button[aria-label="Open review actions"]',
        )
        ?.dispatchEvent(
          new PointerEvent("pointerdown", {
            bubbles: true,
            button: 0,
            ctrlKey: false,
          }),
        );
    });

    const item = Array.from(
      document.body.querySelectorAll(
        '[role="menuitem"], [role="menuitemcheckbox"]',
      ),
    ).find((menuItem) => menuItem.textContent?.includes(label));

    expect(item).toBeTruthy();

    await act(async () => {
      item?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    return item;
  }

  async function renderReviewSessionScreen(
    overrides: Partial<Parameters<typeof ReviewSessionScreen>[0]> = {},
  ) {
    const currentCard = makeCard();

    await act(async () => {
      root.render(
        <ReviewSessionScreen
          currentCard={currentCard}
          headerText="1 left"
          folders={[]}
          progress={0}
          revealed={false}
          frontSpeech={{ status: "off" }}
          canUndoReview={false}
          editing={false}
          onToggleScratchpad={vi.fn()}
          reviewCount={0}
          recoveredCards={0}
          {...baseHandlers}
          {...overrides}
        />,
      );
    });
  }
});
