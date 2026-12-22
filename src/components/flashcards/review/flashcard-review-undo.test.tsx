import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  reviewFlashcard,
  undoFlashcardReview,
} from "@/app/actions/flashcard-review";
import { setFlashcardsArchivedInReview } from "@/app/actions/flashcards";
import {
  expectCurrentCard,
  gradeCurrentCard,
  makeCard,
  makeReviewState,
  pressAlt,
  savedReview,
} from "@/components/flashcards/review/flashcard-review-client-test-support";
import { FlashcardReviewSession } from "@/components/flashcards/review/flashcard-review-session";
import { QueryProvider } from "@/components/shared/query-provider";
import type {
  ReviewFlashcardResult,
  UndoFlashcardReviewResult,
} from "@/features/flashcard-review/types";
import { fetchFlashcardReviewState } from "@/lib/read-api/flashcards";
import { createDeferred } from "@/test/deferred";

type ReactActEnvironmentGlobal = typeof globalThis & {
  IS_REACT_ACT_ENVIRONMENT?: boolean;
};

vi.mock("@/app/actions/flashcard-review", () => ({
  reviewFlashcard: vi.fn(),
  undoFlashcardReview: vi.fn(),
}));

vi.mock("@/app/actions/flashcards", () => ({
  setFlashcardsArchivedInReview: vi.fn(),
}));

vi.mock("@/lib/read-api/flashcards", () => ({
  fetchFlashcardReviewState: vi.fn(),
}));

vi.mock("next/navigation", () => {
  const fakeRouter = { back() {}, refresh() {}, replace() {} };
  return { useRouter: () => fakeRouter };
});

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }),
}));

const reviewFlashcardMock = vi.mocked(reviewFlashcard);
const undoFlashcardReviewMock = vi.mocked(undoFlashcardReview);
const setArchivedMock = vi.mocked(setFlashcardsArchivedInReview);

const failedReview: ReviewFlashcardResult = {
  success: false,
  errorCode: "flashcards.review.unavailable",
};

const refusedUndo: UndoFlashcardReviewResult = {
  success: false,
  errorCode: "flashcards.review.undoUnavailable",
};

describe("undoing a review", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    vi.resetAllMocks();
    (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = false;
  });

  async function renderSession(...cardIds: string[]) {
    await act(async () => {
      root.render(
        <QueryProvider>
          <FlashcardReviewSession
            initialState={makeReviewState(
              cardIds.length,
              cardIds.map(makeCard),
            )}
            folders={[]}
          />
        </QueryProvider>,
      );
    });
  }

  // Each grade's save stays in flight until the test settles it.
  function holdSaves() {
    const saves = new Map<
      string,
      ReturnType<typeof createDeferred<ReviewFlashcardResult>>
    >();
    reviewFlashcardMock.mockImplementation(({ id }) => {
      const save = createDeferred<ReviewFlashcardResult>();
      saves.set(id, save);
      return save.promise;
    });
    return async (cardId: string, result: ReviewFlashcardResult) => {
      await act(async () => saves.get(cardId)?.resolve(result));
    };
  }

  function undoButton() {
    return Array.from(container.querySelectorAll("button")).find((button) =>
      button.textContent?.includes("Undo last review"),
    );
  }

  const gradedIds = () =>
    reviewFlashcardMock.mock.calls.map(([input]) => input.clientReviewId);

  it("brings the card back at once and lets it be graded again", async () => {
    const settleSave = holdSaves();
    undoFlashcardReviewMock.mockReturnValue(new Promise(() => {}));
    await renderSession("card-1");
    await gradeCurrentCard();

    await act(async () => undoButton()?.click());
    await expectCurrentCard(container, "card-1");
    expect(undoButton()).toBeUndefined();

    // The first save landing late must not put its grade back on the card.
    await settleSave("card-1", savedReview("card-1"));
    await expectCurrentCard(container, "card-1");

    await gradeCurrentCard();
    expect(undoFlashcardReviewMock).toHaveBeenCalledExactlyOnceWith({
      id: "card-1",
      clientReviewId: gradedIds()[0],
    });
    // Sent in this order, so the server undoes the first grade before the second.
    const [firstGrade, secondGrade] =
      reviewFlashcardMock.mock.invocationCallOrder;
    const [undo] = undoFlashcardReviewMock.mock.invocationCallOrder;
    expect(firstGrade).toBeLessThan(undo);
    expect(undo).toBeLessThan(secondGrade);
  });

  it("undoes only the latest of several grades still saving", async () => {
    holdSaves();
    undoFlashcardReviewMock.mockReturnValue(new Promise(() => {}));
    await renderSession("card-1", "card-2", "card-3");

    await gradeCurrentCard();
    await gradeCurrentCard();
    await pressAlt("u");

    await expectCurrentCard(container, "card-2");
    expect(undoFlashcardReviewMock).toHaveBeenCalledExactlyOnceWith({
      id: "card-2",
      clientReviewId: gradedIds()[1],
    });
  });

  it("stays quiet when the grade being undone never saved", async () => {
    const settleSave = holdSaves();
    undoFlashcardReviewMock.mockResolvedValue(refusedUndo);
    await renderSession("card-1", "card-2");

    await gradeCurrentCard();
    await pressAlt("u");
    await settleSave("card-1", failedReview);

    await expectCurrentCard(container, "card-1");
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("takes the card away again when a saved grade cannot be undone", async () => {
    const settleSave = holdSaves();
    undoFlashcardReviewMock.mockResolvedValue(refusedUndo);
    vi.mocked(fetchFlashcardReviewState).mockResolvedValue(
      makeReviewState(1, [makeCard("card-2")]),
    );
    await renderSession("card-1", "card-2");

    await gradeCurrentCard();
    await settleSave("card-1", savedReview("card-1"));
    await pressAlt("u");

    await expectCurrentCard(container, "card-2");
    expect(container.textContent).toContain("1 left");
    expect(toast.error).toHaveBeenCalledTimes(1);
  });

  it("falls back to the previous review when the latest save fails", async () => {
    const settleSave = holdSaves();
    undoFlashcardReviewMock.mockReturnValue(new Promise(() => {}));
    await renderSession("card-1", "card-2");

    await gradeCurrentCard();
    await settleSave("card-1", savedReview("card-1"));
    await gradeCurrentCard();
    await settleSave("card-2", failedReview);
    await pressAlt("u");

    expect(undoFlashcardReviewMock).toHaveBeenCalledExactlyOnceWith({
      id: "card-1",
      clientReviewId: gradedIds()[0],
    });
  });

  it("stops offering undo once the graded card is archived", async () => {
    holdSaves();
    setArchivedMock.mockReturnValue(new Promise(() => {}));
    await renderSession("card-1");

    await gradeCurrentCard("again");
    await expectCurrentCard(container, "card-1");
    await pressAlt("a");

    expect(container.textContent).toContain("All caught up");
    expect(undoButton()).toBeUndefined();
  });
});
