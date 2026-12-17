import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useAppShellRefreshAfterReview } from "@/components/flashcards/review/use-app-shell-refresh-after-review";
import { libraryKeys } from "@/lib/client-cache/queries";
import { createDeferred } from "@/test/deferred";

type ReactActEnvironmentGlobal = typeof globalThis & {
  IS_REACT_ACT_ENVIRONMENT?: boolean;
};

// Counts `router.refresh()` calls in place of the Next.js App Router.
class FakeAppRouter {
  refreshCount = 0;
  refresh = (): void => {
    this.refreshCount += 1;
  };
}

const fakeRouter = vi.hoisted(() => ({
  current: null as null | FakeAppRouter,
}));

vi.mock("next/navigation", () => ({
  useRouter: () => fakeRouter.current,
}));

// Hands the hook's tracker to the test.
const probe: { track?: ReturnType<typeof useAppShellRefreshAfterReview> } = {};

function RefreshProbe() {
  probe.track = useAppShellRefreshAfterReview();
  return null;
}

function trackShellWrite<T>(write: Promise<T>): Promise<T> {
  if (!probe.track) throw new Error("RefreshProbe is not rendered");
  return probe.track(write);
}

describe("useAppShellRefreshAfterReview", () => {
  let root: Root;
  let router: FakeAppRouter;
  let queryClient: QueryClient;

  function renderProbe() {
    act(() =>
      root.render(
        <QueryClientProvider client={queryClient}>
          <RefreshProbe />
        </QueryClientProvider>,
      ),
    );
  }

  const isFlashcardCacheExpired = () =>
    queryClient.getQueryState(libraryKeys.flashcards)?.isInvalidated;

  beforeEach(() => {
    (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = true;
    queryClient = new QueryClient();
    queryClient.setQueryData(libraryKeys.flashcards, []);
    router = new FakeAppRouter();
    fakeRouter.current = router;
    root = createRoot(document.createElement("div"));
  });

  it("does not refresh while the session is still mounted", async () => {
    renderProbe();
    await act(async () => {
      await trackShellWrite(Promise.resolve());
    });

    expect(router.refreshCount).toBe(0);
    expect(isFlashcardCacheExpired()).toBe(false);
    act(() => root.unmount());
  });

  it("refreshes once and expires client flashcard caches on exit after a review write", async () => {
    renderProbe();
    await act(async () => {
      await trackShellWrite(Promise.resolve());
    });

    await act(async () => root.unmount());

    expect(router.refreshCount).toBe(1);
    expect(isFlashcardCacheExpired()).toBe(true);
  });

  // The summary shows before the last save lands, so browser back can leave
  // while it is still in flight.
  it("waits for a write still in flight when the session page goes", async () => {
    const save = createDeferred<void>();
    renderProbe();
    act(() => {
      void trackShellWrite(save.promise);
    });

    await act(async () => root.unmount());
    expect(router.refreshCount).toBe(0);

    await act(async () => {
      save.resolve();
      await save.promise;
    });
    expect(router.refreshCount).toBe(1);
    expect(isFlashcardCacheExpired()).toBe(true);
  });

  it("does not refresh on unmount when nothing was graded", async () => {
    renderProbe();

    await act(async () => root.unmount());

    expect(router.refreshCount).toBe(0);
  });
});
