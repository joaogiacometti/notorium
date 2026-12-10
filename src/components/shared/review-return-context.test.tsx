import { act, useSyncExternalStore } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ReviewReturnProvider,
  useReviewExitTarget,
} from "@/components/shared/review-return-context";
import { writeStoredReviewReturnHref } from "@/lib/navigation/review-return";

type ReactActEnvironmentGlobal = typeof globalThis & {
  IS_REACT_ACT_ENVIRONMENT?: boolean;
};

type ReviewExitGetter = ReturnType<typeof useReviewExitTarget>;

class FakeNavigationStore {
  private location = { pathname: "/", search: "" };
  private listeners = new Set<() => void>();

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = () => this.location;

  navigate(pathname: string, search = "") {
    this.location = { pathname, search };
    for (const listener of this.listeners) {
      listener();
    }
  }
}

const navigationStore = vi.hoisted(() => {
  const defaultLocation = { pathname: "/", search: "" };
  const noopSubscribe = () => () => {};
  const getDefaultLocation = () => defaultLocation;
  return {
    current: null as null | FakeNavigationStore,
    noopSubscribe,
    getDefaultLocation,
  };
});

vi.mock("next/navigation", () => ({
  usePathname: () =>
    useSyncExternalStore(
      navigationStore.current?.subscribe ?? navigationStore.noopSubscribe,
      navigationStore.current?.getSnapshot ??
        navigationStore.getDefaultLocation,
    ).pathname,
  useSearchParams: () => {
    const { search } = useSyncExternalStore(
      navigationStore.current?.subscribe ?? navigationStore.noopSubscribe,
      navigationStore.current?.getSnapshot ??
        navigationStore.getDefaultLocation,
    );
    return new URLSearchParams(search);
  },
}));

function ReviewExitTargetProbe({
  targetRef,
}: Readonly<{ targetRef: { current: ReviewExitGetter | null } }>) {
  targetRef.current = useReviewExitTarget();
  return null;
}

describe("ReviewReturnProvider", () => {
  let container: HTMLDivElement;
  let root: Root;
  let navigation: FakeNavigationStore;
  const targetRef: { current: ReviewExitGetter | null } = { current: null };

  beforeEach(() => {
    navigation = new FakeNavigationStore();
    navigationStore.current = navigation;
    targetRef.current = null;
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
    (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = false;
  });

  async function mountAt(pathname: string, search = "") {
    navigation.navigate(pathname, search);
    await act(async () => {
      root.render(
        <ReviewReturnProvider>
          <ReviewExitTargetProbe targetRef={targetRef} />
        </ReviewReturnProvider>,
      );
    });
  }

  async function navigateTo(pathname: string, search = "") {
    await act(async () => {
      navigation.navigate(pathname, search);
    });
  }

  it("uses history back when entering review from another in-app page", async () => {
    await mountAt("/folders/f1/documents/notes/n1");
    await navigateTo("/review");

    expect(targetRef.current?.({})).toEqual({ kind: "back" });
  });

  it("replaces to the remembered page when switching scopes inside review", async () => {
    await mountAt("/flashcards", "folderId=d1&search=cell");
    await navigateTo("/review");
    await navigateTo("/review", "folderId=d2");

    expect(targetRef.current?.({ folderId: "d2" })).toEqual({
      kind: "replace",
      href: "/flashcards?folderId=d1&search=cell",
    });
  });

  it("replaces to the stored page after a full reload on /review", async () => {
    writeStoredReviewReturnHref("/folders/f1/documents/notes/n1");
    await mountAt("/review", "folderId=d1");

    expect(targetRef.current?.({ folderId: "d1" })).toEqual({
      kind: "replace",
      href: "/folders/f1/documents/notes/n1",
    });
  });

  it("falls back to flashcards when /review is opened directly", async () => {
    await mountAt("/review", "folderId=d1");

    expect(targetRef.current?.({ folderId: "d1" })).toEqual({
      kind: "replace",
      href: "/flashcards?folderId=d1",
    });
  });

  it("falls back when the card detail page being returned to was deleted", async () => {
    await mountAt("/flashcards/card-1", "folderId=d1");
    await navigateTo("/review", "folderId=d1");

    expect(
      targetRef.current?.({
        folderId: "d1",
        deletedCardIds: new Set(["card-1"]),
      }),
    ).toEqual({
      kind: "replace",
      href: "/flashcards?folderId=d1",
    });
  });
});
