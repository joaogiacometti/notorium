import { act, useSyncExternalStore } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  makeCard,
  makeReviewState,
} from "@/components/flashcards/review/flashcard-review-client-test-support";
import { FlashcardReviewSession } from "@/components/flashcards/review/flashcard-review-session";
import { QueryProvider } from "@/components/shared/query-provider";
import { ReviewReturnProvider } from "@/components/shared/review-return-context";
import { fetchFlashcardReviewState } from "@/lib/read-api/flashcards";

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
    onExit,
    onDeleteFlashcard,
  }: {
    onExit: () => void;
    onDeleteFlashcard: () => void;
  }) => (
    <div>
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
    options?: { reviewSearch?: string; folderId?: string },
  ) {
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
              initialState={makeReviewState(1, [makeCard("card-1")])}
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
