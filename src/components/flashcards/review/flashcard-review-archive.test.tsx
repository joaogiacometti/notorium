import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { Toaster, toast } from "sonner";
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
import type { SetFlashcardsArchivedResult } from "@/features/flashcards/types";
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

const setArchivedMock = vi.mocked(setFlashcardsArchivedInReview);

const saved: SetFlashcardsArchivedResult = { success: true, archivedAt: null };
const failed: SetFlashcardsArchivedResult = {
  success: false,
  errorCode: "common.generic",
};

describe("archiving a card during review", () => {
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
      toast.dismiss();
      root.unmount();
    });
    container.remove();
    vi.resetAllMocks();
    (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = false;
  });

  // Archive writes stay in flight, in order, until the test settles them.
  async function startSession(...cardIds: string[]) {
    const writes: ReturnType<
      typeof createDeferred<SetFlashcardsArchivedResult>
    >[] = [];
    setArchivedMock.mockImplementation(() => {
      const write = createDeferred<SetFlashcardsArchivedResult>();
      writes.push(write);
      return write.promise;
    });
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
          <Toaster />
        </QueryProvider>,
      );
    });
    return async (index: number, result: SetFlashcardsArchivedResult) => {
      await act(async () => writes[index]?.resolve(result));
    };
  }

  async function archiveFirstCard() {
    const settle = await startSession("card-1", "card-2");
    await pressAlt("a");
    await expectCurrentCard(container, "card-2");
    return settle;
  }

  function undoButton() {
    return Array.from(document.querySelectorAll("button")).find(
      (button) => button.textContent === "Undo",
    );
  }

  const clickUndo = () => act(async () => undoButton()?.click());

  it("offers undo at once and brings the card back without waiting", async () => {
    const settle = await archiveFirstCard();
    expect(document.body.textContent).toContain("Card archived");

    await clickUndo();
    await expectCurrentCard(container, "card-1");

    await settle(0, saved);
    await settle(1, saved);
    expect(setArchivedMock.mock.calls).toEqual([
      [{ ids: ["card-1"], archived: true }],
      [{ ids: ["card-1"], archived: false }],
    ]);
    await expectCurrentCard(container, "card-1");
  });

  it("returns the card and withdraws the undo when the archive fails", async () => {
    const settle = await archiveFirstCard();
    await settle(0, failed);

    await expectCurrentCard(container, "card-1");
    await vi.waitFor(() => expect(undoButton()).toBeUndefined());
    expect(setArchivedMock).toHaveBeenCalledTimes(1);
  });

  it("takes the card out again when undoing a saved archive fails", async () => {
    const settle = await archiveFirstCard();
    await settle(0, saved);
    await clickUndo();
    await expectCurrentCard(container, "card-1");

    await settle(1, failed);
    await expectCurrentCard(container, "card-2");
  });

  it("keeps the undone card when neither write reached the server", async () => {
    const settle = await archiveFirstCard();
    await clickUndo();
    await settle(0, failed);
    await settle(1, failed);

    await expectCurrentCard(container, "card-1");
  });

  it("keeps the undone card while a grade is being undone too", async () => {
    vi.mocked(reviewFlashcard).mockResolvedValue(savedReview("card-1"));
    vi.mocked(undoFlashcardReview).mockResolvedValue({ success: true });
    // The server still has card-2 archived when the queue is read again.
    const refresh =
      createDeferred<Awaited<ReturnType<typeof fetchFlashcardReviewState>>>();
    vi.mocked(fetchFlashcardReviewState).mockReturnValue(refresh.promise);
    const settle = await startSession("card-1", "card-2", "card-3");
    await gradeCurrentCard();
    await expectCurrentCard(container, "card-2");
    await pressAlt("a");
    await settle(0, saved);
    await expectCurrentCard(container, "card-3");

    await pressAlt("u");
    await clickUndo();
    await act(async () =>
      refresh.resolve(
        makeReviewState(2, [makeCard("card-1"), makeCard("card-3")]),
      ),
    );

    await expectCurrentCard(container, "card-2");
    expect(container.textContent).toContain("3 left");
  });

  it("lets go of a graded card that turns out to be archived still", async () => {
    const grade = createDeferred<Awaited<ReturnType<typeof reviewFlashcard>>>();
    vi.mocked(reviewFlashcard).mockReturnValue(grade.promise);
    const settle = await archiveFirstCard();
    await settle(0, saved);
    await clickUndo();
    await expectCurrentCard(container, "card-1");
    await gradeCurrentCard();
    await settle(1, failed);
    await act(async () =>
      grade.resolve({
        success: false,
        errorCode: "flashcards.review.archived",
      }),
    );

    await expectCurrentCard(container, "card-2");
    expect(container.textContent).toContain("1 left");
  });
});
