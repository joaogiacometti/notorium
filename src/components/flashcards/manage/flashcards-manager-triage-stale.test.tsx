import { focusManager } from "@tanstack/react-query";
import { act } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  card,
  FakeLibrary,
  FakeTriageEndpoint,
  mergeOf,
  rewriteOf,
  row,
  setupTriageList,
} from "@/components/flashcards/manage/flashcards-manager-triage-test-support";
import type { FixSuggestion } from "@/features/flashcard-triage/contract";

const { endpoint, library, mergeFlashcardsMock, toastMock } = vi.hoisted(
  () => ({
    endpoint: { current: null as FakeTriageEndpoint | null },
    library: { current: null as FakeLibrary | null },
    mergeFlashcardsMock: vi.fn(),
    toastMock: { success: vi.fn(), info: vi.fn(), error: vi.fn() },
  }),
);

vi.mock("@/lib/read-api/flashcard-triage", () => ({
  fetchFlashcardTriage: (request: string[]) => endpoint.current?.fetch(request),
  fetchTriageDrafts: (suggestion: FixSuggestion, signal?: AbortSignal) =>
    endpoint.current?.fetchDrafts(suggestion, signal),
}));
vi.mock("@/lib/read-api/flashcards", () => ({
  fetchFlashcardVersions: (ids: string[]) => library.current?.versions(ids),
}));
vi.mock("@/app/actions/flashcards", () => ({
  setFlashcardsArchived: vi.fn(),
  bulkSetFlashcardsStudyLater: vi.fn(),
}));
vi.mock("@/app/actions/flashcard-triage", () => ({
  mergeFlashcards: mergeFlashcardsMock,
  replaceFlashcard: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/components/flashcards/manage/flashcards-table-row-actions", () => ({
  FlashcardsTableRowActions: () => null,
}));
vi.mock("sonner", () => ({ toast: toastMock }));

// Cards change outside a suggestion's own buttons: in the row menu, a bulk
// action, or another tab. Suggestions about them must not outlive that.
describe("stale triage suggestions in the manage list", () => {
  const onDraft = vi.fn();
  const {
    render,
    buttons,
    rowFronts,
    click,
    text,
    cardsSaved,
    queriesSettled,
  } = setupTriageList(onDraft);

  beforeEach(() => {
    vi.clearAllMocks();
    endpoint.current = new FakeTriageEndpoint();
    library.current = new FakeLibrary();
  });

  it("drops a merge's whole block and its drafting when a duplicate from another page is deleted", async () => {
    if (endpoint.current) {
      endpoint.current.next = { suggestions: [mergeOf("a", "elsewhere")] };
    }
    await render([row("a"), row("b")]);
    await click("Analyze");
    await click("Merge 2 cards");

    library.current?.remove("elsewhere");
    await cardsSaved();
    await act(async () => endpoint.current?.releaseDrafts());

    expect(rowFronts()).toEqual(["Front a", "Front b"]);
    expect(buttons("Merge 2 cards")).toHaveLength(0);
    expect(endpoint.current?.draftRequests[0]?.signal?.aborted).toBe(true);
    expect(onDraft).not.toHaveBeenCalled();
  });

  it("drops the suggestion of a card archived outside its own Archive button", async () => {
    if (endpoint.current) {
      endpoint.current.next = {
        suggestions: [
          { kind: "archive", card: card("x"), reason: "Course logistics." },
          { kind: "archive", card: card("y"), reason: "Slide reference." },
        ],
      };
    }
    await render([row("x"), row("y")]);
    await click("Analyze");

    library.current?.remove("x");
    await cardsSaved();

    expect(text()).not.toContain("Course logistics.");
    expect(text()).toContain("Slide reference.");
  });

  it("drops a suggestion whose card was moved, reset, or edited, keeping the rest", async () => {
    if (endpoint.current) {
      endpoint.current.next = {
        suggestions: [
          rewriteOf("c"),
          { kind: "archive", card: card("a"), reason: "Course logistics." },
        ],
      };
    }
    await render([row("a"), row("c")]);
    await click("Analyze");

    library.current?.edit("c");
    await cardsSaved();
    await act(async () => endpoint.current?.releaseDrafts());

    expect(text()).not.toContain("Better as:");
    expect(text()).toContain("Course logistics.");
    expect(onDraft).not.toHaveBeenCalled();
  });

  it("checks the suggestions again when the user comes back from another tab", async () => {
    if (endpoint.current) {
      endpoint.current.next = { suggestions: [rewriteOf("c")] };
    }
    await render([row("c")]);
    await click("Analyze");
    expect(text()).toContain("Better as:");

    library.current?.edit("c");
    await act(async () => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });
    await queriesSettled();

    expect(text()).not.toContain("Better as:");
    focusManager.setFocused(undefined);
  });

  it("keeps the suggestions when they cannot be checked", async () => {
    if (endpoint.current) {
      endpoint.current.next = { suggestions: [rewriteOf("c")] };
    }
    await render([row("c")]);
    await click("Analyze");

    if (library.current) library.current.failing = true;
    await cardsSaved();

    expect(text()).toContain("Better as:");
  });
  it("closes an open review, saying why, once one of its cards changes", async () => {
    if (endpoint.current) {
      endpoint.current.next = { suggestions: [mergeOf("a", "b")] };
    }
    await render([row("a"), row("b")]);
    await click("Analyze");
    await click("Merge 2 cards");
    await act(async () => endpoint.current?.releaseDrafts());
    expect(text()).toContain("Reviewing: a,b");

    library.current?.remove("b");
    await cardsSaved();

    expect(text()).toContain("Reviewing: none");
    expect(toastMock.info).toHaveBeenCalledTimes(1);
  });

  it("keeps an open review when another suggestion goes stale", async () => {
    if (endpoint.current) {
      endpoint.current.next = {
        suggestions: [mergeOf("a", "b"), rewriteOf("c")],
      };
    }
    await render([row("a"), row("b"), row("c")]);
    await click("Analyze");
    await click("Merge 2 cards");
    await act(async () => endpoint.current?.releaseDrafts());

    library.current?.edit("c");
    await cardsSaved();

    expect(text()).toContain("Reviewing: a,b");
    expect(toastMock.info).not.toHaveBeenCalled();
  });
  it("reads nothing again when a suggestion is dismissed", async () => {
    if (endpoint.current) {
      endpoint.current.next = {
        suggestions: [
          { kind: "archive", card: card("a"), reason: "Course logistics." },
          { kind: "archive", card: card("b"), reason: "Slide reference." },
        ],
      };
    }
    await render([row("a"), row("b")]);
    await click("Analyze");
    await queriesSettled();
    const reads = library.current?.reads;

    await click("Dismiss");
    await queriesSettled();

    expect(library.current?.reads).toBe(reads);
  });

  it("checks the cards of a later analysis too", async () => {
    if (endpoint.current) {
      endpoint.current.next = { suggestions: [rewriteOf("c")] };
    }
    await render([row("c"), row("d")]);
    await click("Analyze");
    await queriesSettled();
    if (endpoint.current) {
      endpoint.current.next = { suggestions: [rewriteOf("d")] };
    }
    await click("Analyze");

    library.current?.remove("d");
    await cardsSaved();

    expect(text()).not.toContain("Better as:");
  });
  it("keeps a suggestion being saved, even when the save itself changes its cards", async () => {
    if (endpoint.current) {
      endpoint.current.next = { suggestions: [mergeOf("a", "b")] };
    }
    let finishMerge = (_result: { success: boolean }) => {};
    mergeFlashcardsMock.mockReturnValueOnce(
      new Promise((resolve) => {
        finishMerge = resolve;
      }),
    );
    await render([row("a"), row("b")]);
    await click("Analyze");
    await click("Merge 2 cards");
    await act(async () => endpoint.current?.releaseDrafts());

    await click("Merged draft saved");
    // The merge has landed on the server; a read arrives before its answer.
    library.current?.edit("a");
    library.current?.remove("b");
    await cardsSaved();

    expect(text()).toContain("Reviewing: a,b");
    expect(toastMock.info).not.toHaveBeenCalled();

    await act(async () => finishMerge({ success: true }));
    expect(buttons("Merge 2 cards")).toHaveLength(0);
  });
});
