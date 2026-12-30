import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  reviewFlashcard,
  undoFlashcardReview,
} from "@/app/actions/flashcard-review";
import { setFlashcardStudyLater } from "@/app/actions/flashcards";
import {
  installFakePreloadImage,
  makeCard,
  makeCardWithImages,
  makeReviewState,
  savedReview,
} from "@/components/flashcards/review/flashcard-review-client-test-support";
import { FlashcardReviewSession } from "@/components/flashcards/review/flashcard-review-session";
import { QueryProvider } from "@/components/shared/query-provider";
import type {
  FlashcardReviewEntity,
  FlashcardReviewState,
} from "@/features/flashcard-review/types";
import { fetchFlashcardReviewState } from "@/lib/read-api/flashcards";
import { createDeferred } from "@/test/deferred";
import { waitForReact } from "@/test/wait-for-react";

vi.mock("@/app/actions/flashcard-review", () => ({
  reviewFlashcard: vi.fn(),
  undoFlashcardReview: vi.fn(),
}));

vi.mock("@/app/actions/flashcards", () => ({
  setFlashcardStudyLater: vi.fn(),
}));

// Records navigation in place of the Next.js App Router.
class FakeAppRouter {
  replacedHrefs: string[] = [];
  backCalls = 0;
  replace = (href: string): void => {
    this.replacedHrefs.push(href);
  };
  back = (): void => {
    this.backCalls += 1;
  };
  refresh = (): void => {};
}

const appRouterStandIn = vi.hoisted(() => ({
  current: null as null | FakeAppRouter,
}));

vi.mock("next/navigation", () => ({
  useRouter: () => appRouterStandIn.current,
}));

vi.mock("@/lib/read-api/flashcards", () => ({
  fetchFlashcardReviewState: vi.fn(),
}));

vi.mock("@/components/flashcards/dialogs/delete-flashcard-dialog", () => ({
  DeleteFlashcardDialog: () => null,
}));

vi.mock("@/components/flashcards/dialogs/reset-flashcard-dialog", () => ({
  ResetFlashcardDialog: ({ open }: { open: boolean }) =>
    open ? <div data-testid="reset-flashcard-dialog" /> : null,
}));

vi.mock("@/components/flashcards/review/review-session-screen", () => ({
  ReviewSessionScreen: ({
    currentCard,
    headerText,
    reviewCount,
    onRetry,
    progress,
    isLoadingMoreCards,
    canUndoReview,
    onGrade,
    onUndoReview,
    onEditFlashcard,
    onExit,
    editing,
    onFlashcardUpdated,
    lastRating,
  }: {
    currentCard?: { id: string; folderId: string | null } | null;
    headerText: string;
    reviewCount: number;
    onRetry?: () => void;
    progress: number;
    isLoadingMoreCards?: boolean;
    canUndoReview: boolean;
    onGrade: (grade: "good") => void;
    onUndoReview: () => void;
    onEditFlashcard: () => void;
    onExit: () => void;
    editing: boolean;
    onFlashcardUpdated: (card: { id: string; folderId: string }) => void;
    lastRating: { grade: string } | null;
  }) => (
    <div
      data-current-card-id={currentCard?.id}
      data-last-rating={lastRating?.grade ?? ""}
      data-header-text={headerText}
      data-reviews={reviewCount}
      data-progress={progress}
      data-loading-more-cards={isLoadingMoreCards ? "true" : "false"}
      data-testid="review-session"
    >
      {onRetry && (
        <button type="button" onClick={onRetry}>
          Retry
        </button>
      )}
      <button type="button" onClick={() => onGrade("good")}>
        Grade good
      </button>
      <button type="button" onClick={onEditFlashcard}>
        Edit card
      </button>
      <button type="button" onClick={onExit}>
        Exit session
      </button>
      {editing && currentCard ? (
        <div data-testid="review-card-editor">
          <button
            type="button"
            onClick={() =>
              onFlashcardUpdated({ ...currentCard, folderId: "deck-9" })
            }
          >
            Save moved card
          </button>
        </div>
      ) : null}
      {canUndoReview ? (
        <button type="button" onClick={onUndoReview}>
          Undo last review
        </button>
      ) : null}
    </div>
  ),
}));

vi.mock("@/components/shortcuts/shortcuts-suspension-context", () => ({
  useShortcutsDialogOpen: () => false,
}));

vi.mock("sonner", () => ({
  toast: {
    error: vi.fn(),
    success: vi.fn(),
  },
}));

const getFlashcardReviewStateMock = vi.mocked(fetchFlashcardReviewState);
const reviewFlashcardMock = vi.mocked(reviewFlashcard);
const undoFlashcardReviewMock = vi.mocked(undoFlashcardReview);
const setFlashcardStudyLaterMock = vi.mocked(setFlashcardStudyLater);

// Review shortcuts are Alt (Option) chords, matched by physical key.
function altKeyDown(code: string) {
  return new KeyboardEvent("keydown", { key: "Dead", code, altKey: true });
}

describe("FlashcardReviewSession", () => {
  let container: HTMLDivElement;
  let root: Root;
  let router: FakeAppRouter;

  beforeEach(() => {
    router = new FakeAppRouter();
    appRouterStandIn.current = router;
    getFlashcardReviewStateMock.mockResolvedValue(makeReviewState(0, []));
    window.sessionStorage.clear();
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    window.sessionStorage.clear();
    vi.resetAllMocks();
    vi.unstubAllGlobals();
  });

  it("submits grades through the review server action", async () => {
    const card = makeCard("card-1");
    reviewFlashcardMock.mockResolvedValue({
      success: true,
      scheduling: { ...card, reviewCount: 1 },
    });
    undoFlashcardReviewMock.mockResolvedValue({ success: true });

    await renderSession(makeReviewState(1, [card]));

    await clickButton("Grade good");

    expect(reviewFlashcardMock).toHaveBeenCalledWith({
      id: "card-1",
      part: 1,
      grade: "good",
      clientReviewId: expect.any(String),
    });
  });

  it("keeps the review session and shows a toast when grading throws", async () => {
    const card = makeCard("card-1");
    reviewFlashcardMock.mockRejectedValue(new Error("network down"));

    await renderSession(makeReviewState(1, [card]));

    await clickButton("Grade good");

    expect(toast.error).toHaveBeenCalledWith(
      "Could not save the review. Please try again.",
    );
    expect(currentCardId()).toBe("card-1");
  });

  it("opens reset confirmation on Alt+R in the session", async () => {
    await renderSession(makeReviewState(1, [makeCard("card-1")]));

    await act(async () => {
      document.dispatchEvent(altKeyDown("KeyR"));
    });

    expect(
      document.body.querySelector('[data-testid="reset-flashcard-dialog"]'),
    ).toBeTruthy();
  });

  it("stays on the session on Escape while editing the card", async () => {
    await renderSession(makeReviewState(1, [makeCard("card-1")]));

    await act(async () => {
      document.dispatchEvent(altKeyDown("KeyE"));
    });

    expect(
      document.body.querySelector('[data-testid="review-card-editor"]'),
    ).toBeTruthy();

    await act(async () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });

    expect(
      document.body.querySelector('[data-testid="review-session"]'),
    ).toBeTruthy();
  });

  async function clickButton(label: string) {
    const button = Array.from(container.querySelectorAll("button")).find(
      (candidate) => candidate.textContent === label,
    );
    if (!button) throw new Error(`Missing review button "${label}"`);
    await act(async () => button.click());
  }

  it("reports once when refilling the review queue keeps failing", async () => {
    getFlashcardReviewStateMock.mockRejectedValue(new TypeError("offline"));
    reviewFlashcardMock.mockResolvedValue(savedReview());
    await renderSession(makeReviewState(3, [makeCard("card-1")]), "deck-1");

    await clickButton("Grade good");

    await waitForReact(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "Could not load more cards. Please try again.",
      ),
    );
    expect(getFlashcardReviewStateMock).toHaveBeenCalledTimes(4);
    expect(toast.error).toHaveBeenCalledTimes(1);
    getFlashcardReviewStateMock.mockResolvedValue(
      makeReviewState(2, [makeCard("card-2"), makeCard("card-3")]),
    );
    await clickButton("Retry");
    expect(currentCardId()).toBe("card-2");
    expect(document.body.textContent).not.toContain("Retry");
  });

  it("drops a card moved out of scope when the refresh after editing fails", async () => {
    getFlashcardReviewStateMock.mockRejectedValue(new TypeError("offline"));
    await renderSession(
      makeReviewState(2, [makeCard("card-1"), makeCard("card-2")]),
      "deck-1",
    );

    await clickButton("Edit card");
    await clickButton("Save moved card");

    await waitForReact(() => expect(currentCardId()).toBe("card-2"));
  });

  it("falls back to the folder's card list when exiting a direct review session", async () => {
    await renderSession(makeReviewState(1, [makeCard("card-1")]), "deck-1");

    await clickButton("Exit session");

    expect(router.replacedHrefs).toEqual(["/flashcards?folderId=deck-1"]);
    expect(router.backCalls).toBe(0);
  });

  it("waits for a grade to finish saving before leaving", async () => {
    const save = createDeferred<Awaited<ReturnType<typeof reviewFlashcard>>>();
    reviewFlashcardMock.mockReturnValue(save.promise);
    await renderSession(
      makeReviewState(2, [makeCard("card-1"), makeCard("card-2")]),
    );

    await clickButton("Grade good");
    await clickButton("Exit session");

    expect(router.replacedHrefs).toEqual([]);

    await act(async () => {
      save.resolve({
        success: true,
        scheduling: makeCard("card-1"),
      });
      await save.promise;
    });

    expect(router.replacedHrefs).toEqual(["/flashcards"]);
  });

  it("exits on Escape", async () => {
    await renderSession(makeReviewState(1, [makeCard("card-1")]));

    await act(async () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });

    expect(router.replacedHrefs).toEqual(["/flashcards"]);
  });

  function makeReviewCard(id: string): FlashcardReviewEntity {
    return {
      ...makeCard(id),
      state: "review",
      stability: "10.0000",
      stabilityFast: "8.0000",
      difficulty: "5.0000",
      intervalDays: 10,
      lastReviewedAt: new Date("2026-02-25T11:00:00.000Z"),
      reviewCount: 3,
    };
  }

  function currentCardId(): string | undefined {
    return container.querySelector<HTMLElement>("[data-current-card-id]")
      ?.dataset.currentCardId;
  }

  it("measures progress through this session, not the whole deck", async () => {
    reviewFlashcardMock.mockReturnValue(new Promise(() => {}));
    const state = makeReviewState(2, [
      makeReviewCard("card-1"),
      makeReviewCard("card-2"),
    ]);
    await renderSession({
      ...state,
      summary: { dueCount: 2 },
    });
    const session = () =>
      document.querySelector<HTMLElement>('[data-testid="review-session"]');

    expect(session()?.dataset.progress).toBe("0");
    expect(session()?.dataset.headerText).toBe("2 left");

    await clickButton("Grade good");

    expect(session()?.dataset.progress).toBe("0.5");
    expect(session()?.dataset.headerText).toBe("1 left");
  });

  it("shows the next card before the grade is saved and keeps it once it is", async () => {
    const save = createDeferred<Awaited<ReturnType<typeof reviewFlashcard>>>();
    reviewFlashcardMock.mockReturnValue(save.promise);
    await renderSession(
      makeReviewState(2, [makeReviewCard("card-1"), makeReviewCard("card-2")]),
    );

    await clickButton("Grade good");

    expect(currentCardId()).toBe("card-2");

    await act(async () => {
      save.resolve(savedReview());
      await save.promise;
    });

    expect(currentCardId()).toBe("card-2");
  });

  it("downloads the hidden answer's and the next card's images ahead of time", async () => {
    const requested = installFakePreloadImage();
    const save = createDeferred<Awaited<ReturnType<typeof reviewFlashcard>>>();
    reviewFlashcardMock.mockReturnValue(save.promise);
    await renderSession(
      makeReviewState(3, [
        makeCardWithImages("card-1"),
        makeCardWithImages("card-2"),
        makeCardWithImages("card-3"),
      ]),
    );

    expect(new Set(requested)).toEqual(
      new Set(["/card-1-back.webp", "/card-2-front.webp", "/card-2-back.webp"]),
    );

    await clickButton("Grade good");

    expect(currentCardId()).toBe("card-2");
    expect(requested).toEqual(
      expect.arrayContaining(["/card-3-front.webp", "/card-3-back.webp"]),
    );
  });

  it("undoes the last review on u", async () => {
    reviewFlashcardMock.mockResolvedValue(savedReview());
    undoFlashcardReviewMock.mockResolvedValue({ success: true });
    await renderSession(
      makeReviewState(2, [makeReviewCard("card-1"), makeReviewCard("card-2")]),
    );

    await act(async () => {
      document.dispatchEvent(altKeyDown("KeyU"));
    });
    expect(undoFlashcardReviewMock).not.toHaveBeenCalled();
    const sessionReviewCount = () =>
      container.querySelector<HTMLElement>('[data-testid="review-session"]')
        ?.dataset.reviews;
    expect(sessionReviewCount()).toBe("0");

    await clickButton("Grade good");
    await waitForReact(() =>
      expect(container.textContent).toContain("Undo last review"),
    );
    expect(sessionReviewCount()).toBe("1");
    await act(async () => {
      document.dispatchEvent(altKeyDown("KeyU"));
    });
    expect(sessionReviewCount()).toBe("0");

    expect(undoFlashcardReviewMock).toHaveBeenCalledWith({
      id: "card-1",
      part: 1,
      clientReviewId: reviewFlashcardMock.mock.calls[0]?.[0].clientReviewId,
    });
  });

  it("puts the card back in front with a toast when the grade save fails", async () => {
    reviewFlashcardMock.mockResolvedValue({
      success: false,
      errorCode: "flashcards.review.unavailable",
    });
    await renderSession(
      makeReviewState(2, [makeReviewCard("card-1"), makeReviewCard("card-2")]),
    );

    await clickButton("Grade good");

    await waitForReact(() => expect(currentCardId()).toBe("card-1"));
    expect(toast.error).toHaveBeenCalledTimes(1);
  });

  async function pressAltKey(code: string) {
    await act(async () => {
      document.dispatchEvent(altKeyDown(code));
    });
  }

  it("defers a card marked study later until the other cards are graded", async () => {
    setFlashcardStudyLaterMock.mockResolvedValue({
      success: true,
      studyLaterAt: new Date("2026-03-07T12:00:00.000Z"),
    });
    reviewFlashcardMock.mockResolvedValue(savedReview());
    await renderSession(
      makeReviewState(2, [makeReviewCard("card-1"), makeReviewCard("card-2")]),
    );

    await pressAltKey("KeyL");

    expect(currentCardId()).toBe("card-2");
    expect(setFlashcardStudyLaterMock).toHaveBeenCalledWith({
      id: "card-1",
      studyLater: true,
    });

    await clickButton("Grade good");

    await waitForReact(() => expect(currentCardId()).toBe("card-1"));
  });

  it("clears the optimistic mark with a toast when saving study later fails", async () => {
    setFlashcardStudyLaterMock.mockResolvedValue({
      success: false,
      errorCode: "flashcards.notFound",
    });
    reviewFlashcardMock.mockReturnValue(new Promise(() => {}));
    await renderSession(
      makeReviewState(2, [makeReviewCard("card-1"), makeReviewCard("card-2")]),
    );

    await pressAltKey("KeyL");
    await waitForReact(() => expect(toast.error).toHaveBeenCalledTimes(1));
    await clickButton("Grade good");
    await pressAltKey("KeyL");

    expect(currentCardId()).toBe("card-1");
    expect(setFlashcardStudyLaterMock).toHaveBeenLastCalledWith({
      id: "card-1",
      studyLater: true,
    });
  });

  it("does not bring back a graded card from a refill fetched before its save landed", async () => {
    const save = createDeferred<Awaited<ReturnType<typeof reviewFlashcard>>>();
    reviewFlashcardMock.mockReturnValue(save.promise);
    getFlashcardReviewStateMock.mockResolvedValue(
      makeReviewState(2, [makeReviewCard("card-1"), makeReviewCard("card-2")]),
    );
    await renderSession(makeReviewState(2, [makeReviewCard("card-1")]));

    await clickButton("Grade good");

    await waitForReact(() => expect(currentCardId()).toBe("card-2"));
    expect(getFlashcardReviewStateMock).toHaveBeenCalledOnce();
  });

  function isLoadingMoreCards(): boolean {
    return (
      document.body
        .querySelector("[data-loading-more-cards]")
        ?.getAttribute("data-loading-more-cards") === "true"
    );
  }

  function dispatchBeforeUnload(): Event {
    const event = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(event);
    return event;
  }

  it("asks before leaving the page while a grade is still saving", async () => {
    const save = createDeferred<Awaited<ReturnType<typeof reviewFlashcard>>>();
    reviewFlashcardMock.mockReturnValue(save.promise);
    await renderSession(
      makeReviewState(2, [makeReviewCard("card-1"), makeReviewCard("card-2")]),
    );

    expect(dispatchBeforeUnload().defaultPrevented).toBe(false);

    await clickButton("Grade good");

    expect(dispatchBeforeUnload().defaultPrevented).toBe(true);

    await act(async () => {
      save.resolve({
        success: true,
        scheduling: makeReviewCard("card-1"),
      });
      await save.promise;
    });

    expect(dispatchBeforeUnload().defaultPrevented).toBe(false);
  });

  it("shows a loading state instead of caught up while more due cards are loading", async () => {
    const refill = createDeferred<FlashcardReviewState>();
    reviewFlashcardMock.mockResolvedValue(savedReview());
    getFlashcardReviewStateMock.mockReturnValue(refill.promise);
    await renderSession(makeReviewState(2, [makeReviewCard("card-1")]));

    await clickButton("Grade good");

    expect(currentCardId()).toBeUndefined();
    expect(isLoadingMoreCards()).toBe(true);

    await act(async () => {
      refill.resolve(makeReviewState(1, [makeReviewCard("card-2")]));
      await refill.promise;
    });

    expect(currentCardId()).toBe("card-2");
    expect(isLoadingMoreCards()).toBe(false);
  });

  it("loads the remaining due cards once queued grades finish saving", async () => {
    const save = createDeferred<Awaited<ReturnType<typeof reviewFlashcard>>>();
    reviewFlashcardMock.mockReturnValue(save.promise);
    // Before the save lands the server still lists card-1 first; afterwards
    // the batch moves on to card-2.
    let saveLanded = false;
    getFlashcardReviewStateMock.mockImplementation(async () =>
      saveLanded
        ? makeReviewState(1, [makeReviewCard("card-2")])
        : makeReviewState(2, [makeReviewCard("card-1")]),
    );
    await renderSession(makeReviewState(2, [makeReviewCard("card-1")]));

    await clickButton("Grade good");

    expect(currentCardId()).toBeUndefined();
    expect(isLoadingMoreCards()).toBe(true);

    await act(async () => {
      saveLanded = true;
      save.resolve(savedReview());
      await save.promise;
    });

    await waitForReact(() => expect(currentCardId()).toBe("card-2"));
  });

  it("checks the server before ending and continues if a card became due during the session", async () => {
    const endCheck = createDeferred<FlashcardReviewState>();
    reviewFlashcardMock.mockResolvedValue(savedReview());
    getFlashcardReviewStateMock.mockReturnValue(endCheck.promise);
    await renderSession(makeReviewState(1, [makeReviewCard("card-1")]));

    await clickButton("Grade good");

    expect(currentCardId()).toBeUndefined();
    expect(isLoadingMoreCards()).toBe(true);
    expect(getFlashcardReviewStateMock).toHaveBeenCalledOnce();

    await act(async () => {
      endCheck.resolve(makeReviewState(1, [makeReviewCard("newly-due")]));
      await endCheck.promise;
    });

    expect(currentCardId()).toBe("newly-due");
    expect(isLoadingMoreCards()).toBe(false);
  });

  it("offers retry instead of claiming all caught up when the end-of-session check fails", async () => {
    reviewFlashcardMock.mockResolvedValue(savedReview());
    getFlashcardReviewStateMock.mockRejectedValue(new TypeError("offline"));
    await renderSession(makeReviewState(1, [makeReviewCard("card-1")]));

    await clickButton("Grade good");

    await waitForReact(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "Could not load more cards. Please try again.",
      ),
    );
    expect(document.body.textContent).toContain("Retry");
  });

  async function renderSession(
    initialState: FlashcardReviewState,
    folderId?: string,
  ) {
    await act(async () => {
      root.render(
        <QueryProvider>
          <FlashcardReviewSession
            initialState={initialState}
            folders={[]}
            folderId={folderId}
          />
        </QueryProvider>,
      );
    });
  }
});
