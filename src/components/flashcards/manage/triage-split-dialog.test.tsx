import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TriageSplitDialog } from "@/components/flashcards/manage/triage-split-dialog";
import type { TriageSuggestion } from "@/features/flashcard-triage/contract";
import type { CreateFlashcardsResult } from "@/features/flashcards/types";
import type { FlashcardFormValues } from "@/features/flashcards/validation";
import { documentText, type RichTextDocument } from "@/lib/editor/document";
import { testDocument } from "@/test/document";

type ReactActEnvironmentGlobal = typeof globalThis & {
  IS_REACT_ACT_ENVIRONMENT?: boolean;
};

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

// Read-only faces as plain text; the editor itself is not under test.
vi.mock("@/components/shared/tiptap-renderer", () => ({
  TiptapRenderer: ({ content }: { content: RichTextDocument }) => (
    <p>{documentText(content)}</p>
  ),
}));

// No existing card looks like a drafted one.
vi.mock("@/lib/read-api/flashcards", () => ({
  fetchSimilarFlashcards: async () => [],
  fetchFlashcardsManagePage: vi.fn(),
}));

const layers = ["Physical", "Data link", "Network"];
const rewrite: Extract<TriageSuggestion, { kind: "rewrite" }> = {
  kind: "rewrite",
  card: {
    id: "osi",
    frontText: "What are the 7 layers of the OSI model?",
    backText: "Physical, Data link, Network, …",
    folderId: "folder-networks",
    folderPath: "Networks",
    lapseCount: 6,
    speakFront: false,
    updatedAt: "2026-04-20T10:00:00.000Z",
  },
  concept: "Each OSI layer's role",
  reason: "Seven layers recalled at once.",
};

const drafts: FlashcardFormValues[] = layers.map((layer) => ({
  folderId: "folder-networks",
  type: "basic",
  occlusion: null,
  front: testDocument(`Which layer is ${layer}?`),
  back: testDocument(layer),
  speakFront: false,
}));

describe("TriageSplitDialog", () => {
  let container: HTMLDivElement;
  let root: Root;
  const onSave =
    vi.fn<(cards: FlashcardFormValues[]) => Promise<CreateFlashcardsResult>>();
  const onSaved = vi.fn();
  const onEdit = vi.fn();

  beforeEach(() => {
    (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = true;
    onSave.mockResolvedValue({ success: true, flashcards: [] });
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = false;
    vi.clearAllMocks();
  });

  async function render(current = drafts) {
    await act(async () => {
      root.render(
        <QueryClientProvider client={new QueryClient()}>
          <TriageSplitDialog
            rewrite={rewrite}
            drafts={current}
            open
            onOpenChange={() => {}}
            onEdit={onEdit}
            onSave={onSave}
            onSaved={onSaved}
          />
        </QueryClientProvider>,
      );
    });
  }

  function button(label: string): HTMLButtonElement {
    const found = Array.from(document.body.querySelectorAll("button")).find(
      (candidate) =>
        candidate.textContent?.trim() === label ||
        candidate.getAttribute("aria-label") === label,
    );
    if (!found) throw new Error(`No button "${label}"`);
    return found;
  }

  function keepBoxes(): HTMLButtonElement[] {
    return Array.from(
      document.body.querySelectorAll<HTMLButtonElement>(
        '[aria-label^="Keep card"]',
      ),
    );
  }

  it("shows every drafted card and saves the ones kept together", async () => {
    await render();
    expect(document.body.textContent).toContain("Which layer is Data link?");
    expect(document.body.textContent).toContain("Which layer is Network?");

    await act(async () => keepBoxes()[1]?.click());
    await act(async () => button("Create 2 cards").click());

    expect(onSave).toHaveBeenCalledWith([drafts[0], drafts[2]]);
    expect(onSaved).toHaveBeenCalledTimes(1);
    expect(toast.success).toHaveBeenCalledWith("Split into 2 cards.");
  });

  it("saves the drafts as they were edited", async () => {
    const edited = drafts.map((draft, index) =>
      index === 1 ? { ...draft, front: testDocument("Edited front?") } : draft,
    );
    await render(edited);
    expect(document.body.textContent).toContain("Edited front?");

    await act(async () => button("Create 3 cards").click());

    expect(onSave).toHaveBeenCalledWith(edited);
  });

  it("stays open and marks the rows whose cards could not be created", async () => {
    onSave.mockResolvedValueOnce({
      success: false,
      errorCode: "flashcards.duplicateFront",
      failedDrafts: [
        { index: 1, error: { errorCode: "flashcards.duplicateFront" } },
      ],
    });
    await render();
    // Leave out the first draft: failures name positions among those sent.
    await act(async () => keepBoxes()[0]?.click());

    await act(async () => button("Create 2 cards").click());

    expect(onSaved).not.toHaveBeenCalled();
    const rows = Array.from(document.body.querySelectorAll("li"));
    expect(rows[2]?.textContent).toContain("already exists");
    expect(rows[1]?.textContent).not.toContain("already exists");
  });

  it("shows why nothing was saved when the whole replacement fails", async () => {
    onSave.mockResolvedValueOnce({
      success: false,
      errorCode: "flashcards.notFound",
    });
    await render();

    await act(async () => button("Create 3 cards").click());

    expect(onSaved).not.toHaveBeenCalled();
    expect(document.body.querySelector('[role="alert"]')).not.toBeNull();
  });

  it("opens a draft in the editor", async () => {
    await render();

    await act(async () =>
      Array.from(document.body.querySelectorAll("button"))
        .filter((b) => b.textContent?.trim() === "Edit")[2]
        ?.click(),
    );

    expect(onEdit).toHaveBeenCalledWith(2);
  });
});
