import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { editFlashcard } from "@/app/actions/flashcards";
import { ReviewCardEditor } from "@/components/flashcards/review/review-card-editor";
import { QueryProvider } from "@/components/shared/query-provider";
import type { FlashcardReviewEntity } from "@/features/flashcard-review/types";
import { testDocument } from "@/test/document";

type ReactActEnvironmentGlobal = typeof globalThis & {
  IS_REACT_ACT_ENVIRONMENT?: boolean;
};

vi.mock("@/app/actions/flashcards", () => ({
  editFlashcard: vi.fn(),
}));

vi.mock("@/components/shared/lazy-tiptap-editor", () => ({
  LazyTiptapEditor: ({ id }: { id?: string }) => <div data-testid={id} />,
}));

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

function makeCard(): FlashcardReviewEntity {
  return {
    id: "card-1",
    part: 1,
    type: "basic",
    occlusion: null,
    front: testDocument("<p>Front</p>"),
    back: testDocument("<p>Back</p>"),
    state: "new",
    dueAt: new Date("2026-03-07T11:00:00.000Z"),
    stability: null,
    stabilityFast: null,
    difficulty: null,
    intervalDays: 0,
    learningStep: null,
    lastReviewedAt: null,
    reviewCount: 0,
    lapseCount: 0,
    studyLaterAt: null,
    speakFront: false,
    folderId: "folder-1",
    userId: "user-1",
    createdAt: new Date("2026-03-07T11:00:00.000Z"),
    updatedAt: new Date("2026-03-07T11:00:00.000Z"),
  } as Partial<FlashcardReviewEntity> as FlashcardReviewEntity;
}

function renderSession(content: ReactNode, footer: ReactNode) {
  return (
    <>
      {content}
      <footer>{footer}</footer>
    </>
  );
}

describe("ReviewCardEditor", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = true;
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

  async function render(onSaved = vi.fn(), onClose = vi.fn()) {
    await act(async () =>
      root.render(
        <QueryProvider>
          <ReviewCardEditor
            card={makeCard()}
            onSaved={onSaved}
            onClose={onClose}
            renderSession={renderSession}
          />
        </QueryProvider>,
      ),
    );
    return { onSaved, onClose };
  }

  function button(label: string): HTMLButtonElement {
    const match = Array.from(container.querySelectorAll("button")).find(
      (candidate) => candidate.textContent === label,
    );
    if (!match) throw new Error(`No button "${label}"`);
    return match;
  }

  it("edits both faces in place with Save and Cancel in the footer", async () => {
    await render();

    expect(container.querySelector('[data-testid$="-front"]')).not.toBeNull();
    expect(container.querySelector('[data-testid$="-back"]')).not.toBeNull();
    expect(container.querySelector("footer")?.textContent).toContain("Save");
    expect(container.querySelector("footer")?.textContent).toContain("Cancel");
  });

  it("saves the card, hands back the result, and closes", async () => {
    const saved = { ...makeCard(), back: testDocument("<p>New</p>") };
    vi.mocked(editFlashcard).mockResolvedValue({
      success: true,
      flashcard: saved,
    } as unknown as Awaited<ReturnType<typeof editFlashcard>>);
    const { onSaved, onClose } = await render();

    await act(async () => button("Save").click());

    await vi.waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    expect(editFlashcard).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "card-1",
        front: testDocument("<p>Front</p>"),
      }),
    );
    expect(onSaved).toHaveBeenCalledWith(saved);
    expect(toast.success).toHaveBeenCalledWith("Flashcard saved.");
  });

  it("closes on Cancel without saving when nothing changed", async () => {
    const { onClose } = await render();

    await act(async () => button("Cancel").click());

    expect(onClose).toHaveBeenCalledOnce();
    expect(editFlashcard).not.toHaveBeenCalled();
  });

  it("closes on Escape even when focus is outside the form, but yields to overlays", async () => {
    const { onClose } = await render();

    const overlay = document.createElement("div");
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("data-state", "open");
    document.body.append(overlay);
    try {
      await act(async () => {
        document.body.dispatchEvent(
          new KeyboardEvent("keydown", {
            key: "Escape",
            bubbles: true,
            cancelable: true,
          }),
        );
      });
      expect(onClose).not.toHaveBeenCalled();
    } finally {
      overlay.remove();
    }

    await act(async () => {
      button("Cancel").focus();
      button("Cancel").dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Escape",
          bubbles: true,
          cancelable: true,
        }),
      );
    });

    expect(onClose).toHaveBeenCalledOnce();
  });
});
