import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { useForm } from "react-hook-form";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SimilarFlashcardsNotice } from "@/components/flashcards/dialogs/similar-flashcards-notice";
import type { SimilarFlashcard } from "@/features/flashcards/types";
import type { FlashcardFormValues } from "@/features/flashcards/validation";
import { emptyDocument } from "@/lib/editor/document";
import { testDocument } from "@/test/document";

type ReactActEnvironmentGlobal = typeof globalThis & {
  IS_REACT_ACT_ENVIRONMENT?: boolean;
};

/** Stands in for the similar-cards read route. */
class FakeSimilarCardsRoute {
  readonly fronts: string[] = [];
  cards: SimilarFlashcard[] = [];
  failing = false;

  async read(front: string): Promise<SimilarFlashcard[]> {
    this.fronts.push(front);
    if (this.failing) throw new Error("offline");
    return this.cards;
  }
}

const route = vi.hoisted(() => ({
  current: null as FakeSimilarCardsRoute | null,
}));

vi.mock("@/lib/read-api/flashcards", () => ({
  fetchSimilarFlashcards: (front: string) => route.current?.read(front),
  fetchFlashcardsManagePage: vi.fn(),
}));

function Harness({
  front,
  exclude,
}: Readonly<{ front: string; exclude?: string[] }>) {
  const form = useForm<FlashcardFormValues>({
    defaultValues: {
      folderId: "",
      front: front ? testDocument(`<p>${front}</p>`) : emptyDocument(),
      back: emptyDocument(),
      speakFront: false,
    },
  });
  return <SimilarFlashcardsNotice form={form} exclude={exclude} />;
}

describe("SimilarFlashcardsNotice", () => {
  let container: HTMLDivElement;
  let root: Root;
  let fakeRoute: FakeSimilarCardsRoute;

  beforeEach(() => {
    (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = true;
    vi.useFakeTimers();
    fakeRoute = new FakeSimilarCardsRoute();
    route.current = fakeRoute;
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    vi.useRealTimers();
    (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = false;
  });

  async function render(front: string, exclude?: string[]) {
    await act(async () => {
      root.render(
        <QueryClientProvider client={new QueryClient()}>
          <Harness front={front} exclude={exclude} />
        </QueryClientProvider>,
      );
    });
    await act(async () => {
      await vi.runAllTimersAsync();
    });
  }

  async function openList() {
    const trigger = container.querySelector("button");
    if (!trigger) throw new Error("No similar-cards button");
    await act(async () => trigger.click());
  }

  function links(): HTMLAnchorElement[] {
    return Array.from(document.body.querySelectorAll("a"));
  }

  it("links existing cards whose front looks like the one being written", async () => {
    fakeRoute.cards = [
      {
        id: "card-dns",
        frontText: "What does DNS do?",
        folderPath: "Networks",
      },
    ];

    await render("What does DNS resolve?");

    expect(fakeRoute.fronts).toEqual(["What does DNS resolve?"]);
    expect(container.textContent).toContain("1 similar card");
    await openList();
    const [link] = links();
    expect(link?.getAttribute("aria-label")).toBe(
      "What does DNS do?, in Networks (opens in a new tab)",
    );
    expect(link?.getAttribute("href")).toBe("/flashcards/card-dns");
    expect(link?.getAttribute("target")).toBe("_blank");
  });

  it("leaves out the cards the new one replaces", async () => {
    fakeRoute.cards = [
      { id: "old", frontText: "Explain DNS.", folderPath: "Networks" },
      {
        id: "card-dns",
        frontText: "What does DNS do?",
        folderPath: "Networks",
      },
    ];

    await render("What does DNS resolve?", ["old"]);
    await openList();

    expect(links().map((link) => link.title)).toEqual(["What does DNS do?"]);
  });

  it("shows nothing when the only similar cards are the ones replaced", async () => {
    fakeRoute.cards = [
      { id: "old", frontText: "Explain DNS.", folderPath: "Networks" },
    ];

    await render("What does DNS resolve?", ["old"]);

    expect(container.textContent).toBe("");
  });

  it("does not check fronts too short to compare", async () => {
    await render("DNS");

    expect(fakeRoute.fronts).toEqual([]);
    expect(container.textContent).toBe("");
  });

  it("waits until a real subject is typed instead of querying bare question prefixes", async () => {
    await render("O que é ");
    await render("What is ");

    expect(fakeRoute.fronts).toEqual([]);
    expect(container.textContent).toBe("");
  });

  it("offers a retry when the check fails", async () => {
    fakeRoute.failing = true;
    await render("What does DNS resolve?");
    expect(container.textContent).toContain(
      "Couldn't check for similar cards.",
    );

    fakeRoute.failing = false;
    const retry = container.querySelector("button");
    await act(async () => {
      retry?.click();
      await vi.runAllTimersAsync();
    });

    expect(fakeRoute.fronts).toHaveLength(2);
    expect(container.textContent).not.toContain("Couldn't check");
  });
});
