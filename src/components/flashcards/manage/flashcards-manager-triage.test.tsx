import { act } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  card,
  draftValues,
  FakeLibrary,
  FakeTriageEndpoint,
  mergedDraft,
  mergeOf,
  rewriteOf,
  rewrittenDraft,
  row,
  setupTriageList,
} from "@/components/flashcards/manage/flashcards-manager-triage-test-support";
import type { FixSuggestion } from "@/features/flashcard-triage/contract";
import {
  suggestionCards,
  triageDraft,
} from "@/features/flashcard-triage/contract";
import { LIMITS } from "@/lib/config/limits";
import { createDeferred } from "@/test/deferred";

const {
  endpoint,
  library,
  setFlashcardsArchivedMock,
  mergeFlashcardsMock,
  replaceFlashcardMock,
  toastMock,
} = vi.hoisted(() => ({
  endpoint: { current: null as FakeTriageEndpoint | null },
  library: { current: null as FakeLibrary | null },
  setFlashcardsArchivedMock: vi.fn(),
  mergeFlashcardsMock: vi.fn(),
  replaceFlashcardMock: vi.fn(),
  toastMock: { success: vi.fn(), info: vi.fn(), error: vi.fn() },
}));

vi.mock("@/lib/read-api/flashcard-triage", () => ({
  fetchFlashcardTriage: (request: string[]) => endpoint.current?.fetch(request),
  fetchTriageDrafts: (suggestion: FixSuggestion, signal?: AbortSignal) =>
    endpoint.current?.fetchDrafts(suggestion, signal),
}));
vi.mock("@/lib/read-api/flashcards", () => ({
  fetchFlashcardVersions: (ids: string[]) => library.current?.versions(ids),
}));
vi.mock("@/app/actions/flashcards", () => ({
  setFlashcardsArchived: setFlashcardsArchivedMock,
  bulkSetFlashcardsStudyLater: vi.fn(),
}));
vi.mock("@/app/actions/flashcard-triage", () => ({
  mergeFlashcards: mergeFlashcardsMock,
  replaceFlashcard: replaceFlashcardMock,
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/components/flashcards/manage/flashcards-table-row-actions", () => ({
  FlashcardsTableRowActions: () => null,
}));
vi.mock("sonner", () => ({ toast: toastMock }));

describe("triage in the manage list", () => {
  const onDraft = vi.fn();
  const { render, buttons, rowFronts, click, text, leaveList } =
    setupTriageList(onDraft);

  beforeEach(() => {
    vi.clearAllMocks();
    endpoint.current = new FakeTriageEndpoint();
    library.current = new FakeLibrary();
    setFlashcardsArchivedMock.mockResolvedValue({
      success: true,
      archivedAt: new Date(),
    });
    mergeFlashcardsMock.mockResolvedValue({
      success: true,
      flashcard: { id: "a" },
    });
    replaceFlashcardMock.mockResolvedValue({ success: true, flashcards: [] });
  });

  it("analyzes the page's active cards and shows only the suggested ones, duplicates in one block", async () => {
    if (endpoint.current) {
      endpoint.current.next = {
        suggestions: [mergeOf("a", "c")],
      };
    }
    await render([row("a"), row("b"), row("c"), row("d", true)]);

    await click("Analyze");

    expect(endpoint.current?.requests).toEqual([["a", "b", "c"]]);
    expect(rowFronts()).toEqual(["Front a", "Front c"]);
    expect(text()).toContain("1 suggestions");
    expect(buttons("Merge 2 cards")).toHaveLength(1);
  });

  it("fills the batch with basic cards only, and says when there are none", async () => {
    const max = LIMITS.flashcardTriageBatchMax;
    const clozes = Array.from({ length: max }, (_, index) => ({
      ...row(`cloze-${index}`),
      type: "cloze" as const,
    }));
    await render([...clozes, row("a"), row("b")]);

    await click("Analyze");
    expect(endpoint.current?.requests).toEqual([["a", "b"]]);

    await render(clozes);
    await click("Analyze");
    expect(endpoint.current?.requests).toHaveLength(1);
    expect(toastMock.info).toHaveBeenLastCalledWith(
      "No active basic cards on this page to analyze.",
    );
  });

  it("pulls a duplicate from another page into the block", async () => {
    if (endpoint.current) {
      endpoint.current.next = {
        suggestions: [mergeOf("a", "elsewhere")],
      };
    }
    await render([row("a"), row("b")]);

    await click("Analyze");

    expect(rowFronts()).toEqual(["Front a", "Front elsewhere"]);
  });

  it("drafts in the background and opens the merged card once ready, merging the duplicates when saved", async () => {
    if (endpoint.current) {
      endpoint.current.next = {
        suggestions: [mergeOf("a", "b")],
      };
    }
    await render([row("a"), row("b")]);
    await click("Analyze");
    expect(endpoint.current?.draftRequests[0]?.suggestion).toEqual(
      mergeOf("a", "b"),
    );

    await click("Merge 2 cards");
    expect(buttons("Merge 2 cards")[0]?.disabled).toBe(true);
    expect(buttons("Merge 2 cards")[0]?.getAttribute("aria-busy")).toBe("true");
    expect(onDraft).not.toHaveBeenCalled();
    await act(async () => endpoint.current?.releaseDrafts());

    expect(endpoint.current?.draftRequests).toHaveLength(1);
    expect(onDraft).toHaveBeenCalledWith({
      ...mergeOf("a", "b"),
      drafts: [mergedDraft],
    });
    expect(mergeFlashcardsMock).not.toHaveBeenCalled();
    await click("Merged draft saved");
    expect(mergeFlashcardsMock).toHaveBeenCalledWith({
      keepId: "a",
      duplicateIds: ["b"],
      card: draftValues,
    });
    expect(buttons("Merge 2 cards")).toHaveLength(0);
  });

  it("opens a suggestion drafted in the background right away", async () => {
    if (endpoint.current) {
      endpoint.current.next = { suggestions: [rewriteOf("c")] };
    }
    await render([row("c")]);
    await click("Analyze");
    await act(async () => endpoint.current?.releaseDrafts());
    expect(onDraft).not.toHaveBeenCalled();

    await click("Rewrite");

    expect(onDraft).toHaveBeenCalledWith({
      ...rewriteOf("c"),
      drafts: [rewrittenDraft],
    });
    expect(endpoint.current?.draftRequests).toHaveLength(1);
  });

  it("drafts a few suggestions at a time, then the rest", async () => {
    const ids = ["c1", "c2", "c3", "c4", "c5", "c6"];
    if (endpoint.current) {
      endpoint.current.next = { suggestions: ids.map((id) => rewriteOf(id)) };
    }
    await render(ids.map((id) => row(id)));
    await click("Analyze");
    expect(endpoint.current?.draftRequests).toHaveLength(4);

    await act(async () => endpoint.current?.releaseDrafts());

    expect(
      endpoint.current?.draftRequests.map(
        ({ suggestion }) => suggestionCards(suggestion)[0]?.id,
      ),
    ).toEqual(ids);
  });

  it("keeps a merged card read aloud when one of the duplicates was", () => {
    const merge = { ...mergeOf("a", "b"), drafts: [mergedDraft] };
    const spoken = {
      ...merge,
      duplicates: [{ ...card("b"), speakFront: true }],
    };

    expect(triageDraft(merge)?.speakFront).toBe(false);
    expect(triageDraft(spoken)?.speakFront).toBe(true);
  });

  it("archives a low-value card when its suggestion is accepted", async () => {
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
    // Archiving needs no drafted cards.
    expect(endpoint.current?.draftRequests).toEqual([]);

    await click("Archive", 0);

    expect(setFlashcardsArchivedMock).toHaveBeenCalledWith({
      ids: ["x"],
      archived: true,
    });
    expect(buttons("Archive")).toHaveLength(1);
  });

  it("drops an accepted suggestion before the archive saves and returns it on failure", async () => {
    if (endpoint.current) {
      endpoint.current.next = {
        suggestions: [
          { kind: "archive", card: card("x"), reason: "Course logistics." },
        ],
      };
    }
    const save = createDeferred<{ success: false; errorCode: string }>();
    setFlashcardsArchivedMock.mockReturnValueOnce(save.promise);
    await render([row("x")]);
    await click("Analyze");

    await click("Archive");
    expect(buttons("Archive")).toHaveLength(0);

    await act(async () =>
      save.resolve({ success: false, errorCode: "common.generic" }),
    );
    expect(buttons("Archive")).toHaveLength(1);
  });

  it("keeps the suggestion when the merge cannot be saved", async () => {
    if (endpoint.current) {
      endpoint.current.next = { suggestions: [mergeOf("a", "b")] };
    }
    mergeFlashcardsMock.mockResolvedValueOnce({
      success: false,
      errorCode: "flashcards.duplicateFront",
    });
    await render([row("a"), row("b")]);
    await click("Analyze");

    await click("Merged draft saved");

    expect(rowFronts()).toEqual(["Front a", "Front b"]);
    expect(buttons("Merge 2 cards")).toHaveLength(1);
  });

  it("opens the rewrite's draft and replaces the old card once it is saved", async () => {
    if (endpoint.current) {
      endpoint.current.next = {
        suggestions: [rewriteOf("c")],
      };
    }
    await render([row("c")]);
    await click("Analyze");
    expect(text()).toContain("Better as: How DNS caching speeds up lookups");

    await click("Rewrite");
    await act(async () => endpoint.current?.releaseDrafts());

    expect(onDraft).toHaveBeenCalledWith({
      ...rewriteOf("c"),
      drafts: [rewrittenDraft],
    });
    expect(replaceFlashcardMock).not.toHaveBeenCalled();
    await click("Draft saved");
    expect(replaceFlashcardMock).toHaveBeenCalledWith({
      cardId: "c",
      cards: [draftValues],
    });
    expect(buttons("Rewrite")).toHaveLength(0);
  });

  it("keeps a card as is without writing anything", async () => {
    if (endpoint.current) {
      endpoint.current.next = {
        suggestions: [
          { kind: "archive", card: card("a"), reason: "Course logistics." },
        ],
      };
    }
    await render([row("a")]);
    await click("Analyze");

    await click("Dismiss");

    expect(setFlashcardsArchivedMock).not.toHaveBeenCalled();
    expect(text()).not.toContain("Course logistics.");
  });

  it("returns to the plain list when the user is done", async () => {
    if (endpoint.current) {
      endpoint.current.next = {
        suggestions: [
          { kind: "archive", card: card("a"), reason: "Course logistics." },
          { kind: "archive", card: card("b"), reason: "Slide reference." },
        ],
      };
    }
    await render([row("a"), row("b"), row("c")]);
    await click("Analyze");
    expect(buttons("Archive")).toHaveLength(2);
    expect(rowFronts()).toEqual(["Front a", "Front b"]);

    await click("Clear suggestions");

    expect(buttons("Archive")).toHaveLength(0);
    expect(rowFronts()).toEqual(["Front a", "Front b", "Front c"]);
    expect(text()).toContain("0 suggestions");
    expect(setFlashcardsArchivedMock).not.toHaveBeenCalled();
  });

  it("drafts again when opened after a quiet background failure, and says so if it fails", async () => {
    if (endpoint.current) {
      endpoint.current.next = { suggestions: [rewriteOf("c")] };
      endpoint.current.failDrafts = true;
    }
    await render([row("c")]);
    await click("Analyze");
    await act(async () => endpoint.current?.releaseDrafts());
    expect(toastMock.error).not.toHaveBeenCalled();

    await click("Rewrite");
    await act(async () => endpoint.current?.releaseDrafts());

    expect(endpoint.current?.draftRequests).toHaveLength(2);
    expect(onDraft).not.toHaveBeenCalled();
    expect(toastMock.error).toHaveBeenCalled();
    expect(buttons("Rewrite")[0]?.disabled).toBe(false);
  });

  it("cancels the drafting and opens nothing when the suggestion is dismissed", async () => {
    if (endpoint.current) {
      endpoint.current.next = { suggestions: [rewriteOf("c")] };
    }
    await render([row("c")]);
    await click("Analyze");

    await click("Rewrite");
    await click("Dismiss");
    await act(async () => endpoint.current?.releaseDrafts());

    expect(endpoint.current?.draftRequests[0]?.signal?.aborted).toBe(true);
    expect(onDraft).not.toHaveBeenCalled();
    expect(toastMock.error).not.toHaveBeenCalled();
    expect(text()).not.toContain("Better as:");
  });

  it("opens the first ready of several opened suggestions without replacing its review", async () => {
    if (endpoint.current) {
      endpoint.current.next = {
        suggestions: [mergeOf("a", "b"), rewriteOf("c")],
      };
    }
    await render([row("a"), row("b"), row("c")]);
    await click("Analyze");

    await click("Rewrite");
    await click("Merge 2 cards");
    expect(
      Array.from(document.body.querySelectorAll("button")).filter(
        (button) => button.getAttribute("aria-busy") === "true",
      ),
    ).toHaveLength(2);
    await act(async () => endpoint.current?.releaseDrafts());

    expect(text()).toContain("Reviewing: a,b");
    expect(endpoint.current?.draftRequests).toHaveLength(2);

    // The rewrite waits, drafted, until the user is done with the merge.
    await click("Close review");
    await click("Rewrite");

    expect(text()).toContain("Reviewing: c");
    expect(endpoint.current?.draftRequests).toHaveLength(2);
  });

  it("reopens a drafted suggestion without drafting it again", async () => {
    if (endpoint.current) {
      endpoint.current.next = { suggestions: [mergeOf("a", "b")] };
    }
    await render([row("a"), row("b")]);
    await click("Analyze");
    await click("Merge 2 cards");
    await act(async () => endpoint.current?.releaseDrafts());
    await click("Close review");

    await click("Merge 2 cards");

    expect(endpoint.current?.draftRequests).toHaveLength(1);
    expect(onDraft).toHaveBeenCalledTimes(2);
    expect(text()).toContain("Reviewing: a,b");
  });

  it("cancels a pending draft when its cards are analyzed again", async () => {
    if (endpoint.current) {
      endpoint.current.next = { suggestions: [rewriteOf("c")] };
    }
    await render([row("c")]);
    await click("Analyze");
    await click("Rewrite");

    await click("Analyze");
    await act(async () => endpoint.current?.releaseDrafts());

    expect(endpoint.current?.draftRequests[0]?.signal?.aborted).toBe(true);
    expect(onDraft).not.toHaveBeenCalled();
  });

  it("stays on the analyzed page until its suggestions are cleared", async () => {
    if (endpoint.current) {
      endpoint.current.next = {
        suggestions: [
          { kind: "archive", card: card("a"), reason: "Course logistics." },
        ],
      };
    }
    await render([row("a"), row("b")], 40);
    expect(buttons("Next")).toHaveLength(1);

    await click("Analyze");

    expect(buttons("Next")).toHaveLength(0);
    expect(buttons("Previous")).toHaveLength(0);
    expect(buttons("Rows")).toHaveLength(0);
    expect(text()).toContain("Suggestions for page 1 of 2");

    await click("Clear suggestions");

    expect(buttons("Next")).toHaveLength(1);
    expect(text()).toContain("40 flashcards");
  });

  it("cancels background drafting and starts no more when the list unmounts", async () => {
    const ids = ["c1", "c2", "c3", "c4", "c5", "c6"];
    if (endpoint.current) {
      endpoint.current.next = { suggestions: ids.map((id) => rewriteOf(id)) };
    }
    await render(ids.map((id) => row(id)));
    await click("Analyze");

    await leaveList();
    await act(async () => endpoint.current?.releaseDrafts());

    expect(endpoint.current?.draftRequests).toHaveLength(4);
    expect(
      endpoint.current?.draftRequests.every(
        (request) => request.signal?.aborted,
      ),
    ).toBe(true);
  });
});
