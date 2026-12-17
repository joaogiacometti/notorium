import { act, useSyncExternalStore } from "react";
import { createRoot, type Root } from "react-dom/client";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { reviewFlashcard } from "@/app/actions/flashcard-review";
import {
  makeCard,
  makeReviewState,
} from "@/components/flashcards/review/flashcard-review-client-test-support";
import { FlashcardReviewSession } from "@/components/flashcards/review/flashcard-review-session";
import { QueryProvider } from "@/components/shared/query-provider";
import { ReviewReturnProvider } from "@/components/shared/review-return-context";
import { fetchFlashcardReviewState } from "@/lib/read-api/flashcards";
import { createDeferred } from "@/test/deferred";

type ReactActEnvironmentGlobal = typeof globalThis & {
  IS_REACT_ACT_ENVIRONMENT?: boolean;
};

class FakeNavigationRouter {
  replacedHrefs: string[] = [];
  backCalls = 0;
  private location = { pathname: "/review", search: "" };
  private listeners = new Set<() => void>();

  replace = (href: string): void => {
    this.replacedHrefs.push(href);
  };
  back = (): void => {
    this.backCalls += 1;
  };
  refresh = (): void => {};

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getLocation = () => this.location;

  setLocation(pathname: string, search = "") {
    this.location = { pathname, search };
    for (const listener of this.listeners) {
      listener();
    }
  }
}

const routerStandIn = vi.hoisted(() => {
  const defaultLocation = { pathname: "/review", search: "" };
  const noopSubscribe = () => () => {};
  const getDefaultLocation = () => defaultLocation;
  return {
    current: null as null | FakeNavigationRouter,
    noopSubscribe,
    getDefaultLocation,
  };
});

vi.mock("next/navigation", () => ({
  useRouter: () => routerStandIn.current,
  usePathname: () =>
    useSyncExternalStore(
      routerStandIn.current?.subscribe ?? routerStandIn.noopSubscribe,
      routerStandIn.current?.getLocation ?? routerStandIn.getDefaultLocation,
    ).pathname,
  useSearchParams: () => {
    const { search } = useSyncExternalStore(
      routerStandIn.current?.subscribe ?? routerStandIn.noopSubscribe,
      routerStandIn.current?.getLocation ?? routerStandIn.getDefaultLocation,
    );
    return new URLSearchParams(search);
  },
}));

vi.mock("@/app/actions/flashcard-review", () => ({
  reviewFlashcard: vi.fn(),
  undoFlashcardReview: vi.fn(),
}));

vi.mock("sonner", () => ({
  toast: {
    error: vi.fn(),
    success: vi.fn(),
  },
}));

vi.mock("@/lib/read-api/flashcards", () => ({
  fetchFlashcardReviewState: vi.fn(),
}));

vi.mock("@/components/flashcards/dialogs/delete-flashcard-dialog", () => ({
  DeleteFlashcardDialog: ({
    open,
    flashcardId,
    onDeleted,
  }: {
    open: boolean;
    flashcardId: string;
    onDeleted: (deletedId: string) => void;
  }) =>
    open ? (
      <button type="button" onClick={() => onDeleted(flashcardId)}>
        Confirm delete
      </button>
    ) : null,
}));

vi.mock("@/components/flashcards/dialogs/reset-flashcard-dialog", () => ({
  ResetFlashcardDialog: () => null,
}));

vi.mock("@/components/flashcards/review/review-session-screen", () => ({
  ReviewSessionScreen: ({
    currentCard,
    exiting,
    onRetry,
    onGrade,
    onExit,
    onDeleteFlashcard,
  }: {
    currentCard?: { id: string } | null;
    exiting?: boolean;
    onRetry?: () => void;
    onGrade: (grade: "good") => void;
    onExit: () => void;
    onDeleteFlashcard: () => void;
  }) => (
    <div
      data-current-card-id={currentCard?.id}
      data-exiting={exiting ? "true" : "false"}
      data-has-retry={onRetry ? "true" : "false"}
    >
      <button type="button" onClick={() => onGrade("good")}>
        Grade good
      </button>
      <button type="button" onClick={onDeleteFlashcard}>
        Delete card
      </button>
      <button type="button" onClick={onExit}>
        Exit session
      </button>
    </div>
  ),
}));

vi.mock("@/components/shortcuts/shortcuts-suspension-context", () => ({
  useShortcutsDialogOpen: () => false,
}));

const getFlashcardReviewStateMock = vi.mocked(fetchFlashcardReviewState);
const reviewFlashcardMock = vi.mocked(reviewFlashcard);

describe("FlashcardReviewSession exit navigation", () => {
  let container: HTMLDivElement;
  let root: Root;
  let router: FakeNavigationRouter;

  beforeEach(() => {
    router = new FakeNavigationRouter();
    routerStandIn.current = router;
    window.sessionStorage.clear();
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
    window.sessionStorage.clear();
    vi.clearAllMocks();
    (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = false;
  });

  function clickButton(label: string) {
    Array.from(document.body.querySelectorAll("button"))
      .find((button) => button.textContent === label)
      ?.click();
  }

  async function openReviewFrom(
    previousPathname: string,
    options?: {
      reviewSearch?: string;
      folderId?: string;
      cards?: ReturnType<typeof makeCard>[];
      dueCount?: number;
    },
  ) {
    const cards = options?.cards ?? [makeCard("card-1")];
    const dueCount = options?.dueCount ?? cards.length;
    router.setLocation(previousPathname);
    await act(async () => {
      root.render(
        <QueryProvider>
          <ReviewReturnProvider>
            <div />
          </ReviewReturnProvider>
        </QueryProvider>,
      );
    });

    await act(async () => {
      router.setLocation("/review", options?.reviewSearch ?? "");
      root.render(
        <QueryProvider>
          <ReviewReturnProvider>
            <FlashcardReviewSession
              initialState={makeReviewState(dueCount, cards)}
              folders={[]}
              folderId={options?.folderId}
            />
          </ReviewReturnProvider>
        </QueryProvider>,
      );
    });
  }

  it("returns to the previous in-app page when exiting after navigating from it", async () => {
    await openReviewFrom("/folders/f1/documents/notes/n1");
    await act(async () => clickButton("Exit session"));

    expect(router.backCalls).toBe(1);
    expect(router.replacedHrefs).toEqual([]);
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("confirms saved reviews with a toast when exiting mid-session", async () => {
    reviewFlashcardMock.mockResolvedValue({
      success: true,
      reviewedCardId: "card-1",
      reviewLogId: "review-log-1",
      flashcard: {
        ...makeCard("card-1"),
        dueAt: new Date("2099-01-01T00:00:00.000Z"),
      },
    });
    await openReviewFrom("/home", {
      cards: [makeCard("card-1"), makeCard("card-2")],
    });

    await act(async () => clickButton("Grade good"));
    await act(async () => clickButton("Exit session"));

    expect(toast.success).toHaveBeenCalledWith("1 review saved.");
    expect(router.backCalls).toBe(1);
  });

  it("confirms saved reviews when exiting from a paused refill failure", async () => {
    reviewFlashcardMock.mockResolvedValue({
      success: true,
      reviewedCardId: "card-1",
      reviewLogId: "review-log-1",
      flashcard: {
        ...makeCard("card-1"),
        dueAt: new Date("2099-01-01T00:00:00.000Z"),
      },
    });
    getFlashcardReviewStateMock.mockRejectedValue(new Error("Offline"));
    await openReviewFrom("/home", {
      cards: [makeCard("card-1")],
      dueCount: 3,
    });

    await act(async () => clickButton("Grade good"));
    await vi.waitFor(() => {
      expect(
        document.body
          .querySelector("[data-has-retry]")
          ?.getAttribute("data-has-retry"),
      ).toBe("true");
    });
    await act(async () => clickButton("Exit session"));

    expect(toast.success).toHaveBeenCalledWith("1 review saved.");
    expect(router.backCalls).toBe(1);
  });

  it("shows all caught up before the last save lands and leaves quietly once it does", async () => {
    const save = createDeferred<Awaited<ReturnType<typeof reviewFlashcard>>>();
    reviewFlashcardMock.mockReturnValue(save.promise);
    await openReviewFrom("/home", { cards: [makeCard("card-1")] });

    await act(async () => clickButton("Grade good"));
    expect(document.body.querySelector("[data-current-card-id]")).toBeNull();

    await act(async () => clickButton("Exit session"));
    expect(router.backCalls).toBe(0);

    await act(async () => {
      save.resolve({
        success: true,
        reviewedCardId: "card-1",
        reviewLogId: "review-log-1",
        flashcard: {
          ...makeCard("card-1"),
          dueAt: new Date("2099-01-01T00:00:00.000Z"),
        },
      });
      await save.promise;
    });

    expect(toast.success).not.toHaveBeenCalled();
    expect(router.backCalls).toBe(1);
  });

  it("brings the last card back from all caught up when its save fails", async () => {
    const save = createDeferred<Awaited<ReturnType<typeof reviewFlashcard>>>();
    reviewFlashcardMock.mockReturnValue(save.promise);
    await openReviewFrom("/home", { cards: [makeCard("card-1")] });

    await act(async () => clickButton("Grade good"));
    await act(async () => clickButton("Exit session"));
    await act(async () => {
      save.resolve({ success: false, errorCode: "flashcards.notFound" });
      await save.promise;
    });

    expect(
      document.body
        .querySelector("[data-current-card-id]")
        ?.getAttribute("data-current-card-id"),
    ).toBe("card-1");
    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(router.backCalls).toBe(0);
  });

  it("shows exiting state while writes settle and cancels exit if a pending write fails", async () => {
    const save = createDeferred<Awaited<ReturnType<typeof reviewFlashcard>>>();
    reviewFlashcardMock.mockReturnValue(save.promise);
    await openReviewFrom("/home", {
      cards: [makeCard("card-1"), makeCard("card-2")],
    });

    await act(async () => clickButton("Grade good"));
    await act(async () => clickButton("Exit session"));
    expect(
      document.body
        .querySelector("[data-exiting]")
        ?.getAttribute("data-exiting"),
    ).toBe("true");
    expect(router.backCalls).toBe(0);

    await act(async () => {
      save.resolve({ success: false, errorCode: "flashcards.notFound" });
      await save.promise;
    });

    expect(
      document.body
        .querySelector("[data-exiting]")
        ?.getAttribute("data-exiting"),
    ).toBe("false");
    expect(router.backCalls).toBe(0);
    expect(toast.success).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledTimes(1);
  });

  it("falls back to flashcards instead of returning to a card deleted during review", async () => {
    getFlashcardReviewStateMock.mockResolvedValue(makeReviewState(0, []));
    await openReviewFrom("/flashcards/card-1", {
      reviewSearch: "folderId=deck-1",
      folderId: "deck-1",
    });

    await act(async () => clickButton("Delete card"));
    await act(async () => clickButton("Confirm delete"));
    await act(async () => clickButton("Exit session"));

    expect(router.backCalls).toBe(0);
    expect(router.replacedHrefs).toEqual(["/flashcards?folderId=deck-1"]);
  });
});
