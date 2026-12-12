import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FlashcardDetail } from "@/components/flashcards/flashcard-detail";
import type { FlashcardDetailEntity } from "@/features/flashcards/types";
import type { RichTextDocument } from "@/lib/editor/document";
import { testDocument, testDocumentHtml } from "@/test/document";

const { editFlashcardMock } = vi.hoisted(() => ({
  editFlashcardMock: vi.fn(),
}));

type ReactActEnvironmentGlobal = typeof globalThis & {
  IS_REACT_ACT_ENVIRONMENT?: boolean;
};

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

vi.mock("@/app/actions/flashcards", () => ({
  editFlashcard: editFlashcardMock,
}));

vi.mock("@/components/flashcards/manage/bulk-move-flashcards-dialog", () => ({
  BulkMoveFlashcardsDialog: () => null,
}));

vi.mock("@/components/shared/lazy-tiptap-editor", () => ({
  LazyTiptapEditor: ({
    id,
    value,
    onChange,
  }: {
    id: string;
    value: RichTextDocument;
    onChange: (value: RichTextDocument) => void;
  }) => (
    <textarea
      id={id}
      value={testDocumentHtml(value)}
      onChange={(event) => onChange(testDocument(event.currentTarget.value))}
    />
  ),
}));

vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));

const flashcard: FlashcardDetailEntity = {
  id: "card-1",
  userId: "user-1",
  folderId: "folder-1",
  folderName: "Math",
  folderPath: "Math",
  front: testDocument("<p>What is 2 + 2?</p>"),
  back: testDocument("<p>4</p>"),
  frontNormalized: "what is 2 + 2?",
  sourceNoteId: null,
  speakFront: false,
  source: null,
  state: "new",
  dueAt: new Date("2026-04-20T10:00:00.000Z"),
  stability: null,
  stabilityFast: null,
  difficulty: null,
  intervalDays: 0,
  learningStep: null,
  lastReviewedAt: null,
  reviewCount: 0,
  lapseCount: 0,
  studyLaterAt: null,
  archivedAt: null,
  createdAt: new Date("2026-04-20T10:00:00.000Z"),
  updatedAt: new Date("2026-04-20T10:00:00.000Z"),
};

function renderFlashcardDetail(root: Root) {
  root.render(
    <QueryClientProvider client={new QueryClient()}>
      <FlashcardDetail
        breadcrumb={{ current: { label: "Math" } }}
        returnHref="/flashcards"
        flashcard={flashcard}
      />
    </QueryClientProvider>,
  );
}

function getInput(container: HTMLElement, side: "front" | "back") {
  return container.querySelector<HTMLTextAreaElement>(
    `#form-edit-flashcard-${side}`,
  );
}

const attachmentLimitError =
  "Flashcard content can include at most 10 attachments.";

function changeTextarea(element: HTMLTextAreaElement | null, value: string) {
  if (!element) return;
  Object.getOwnPropertyDescriptor(
    HTMLTextAreaElement.prototype,
    "value",
  )?.set?.call(element, value);
  element.dispatchEvent(new Event("input", { bubbles: true }));
}

async function waitForAutosave() {
  await act(async () => {
    vi.advanceTimersByTime(850);
    await Promise.resolve();
  });
}

describe("FlashcardDetail", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    vi.useFakeTimers();
    (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = true;
    editFlashcardMock.mockResolvedValue({ success: true });
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = false;
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it("renders the folder heading once in the top bar with actions", async () => {
    await act(async () => renderFlashcardDetail(root));

    const headings = container.querySelectorAll("h1");
    expect(headings).toHaveLength(1);
    expect(headings[0]?.textContent).toBe("Math");
    expect(
      container.querySelector('button[aria-label="Open flashcard actions"]'),
    ).toBeTruthy();
  });

  it("shows an invalid back without a retry and clears it once the back has content", async () => {
    await act(async () => renderFlashcardDetail(root));
    await act(async () => changeTextarea(getInput(container, "back"), ""));
    await waitForAutosave();
    expect(container.textContent).toContain("Back is required.");
    expect(editFlashcardMock).not.toHaveBeenCalled();
    expect(container.textContent).not.toContain("Retry save");
    expect(container.textContent).toContain("Not saved");

    await act(async () =>
      changeTextarea(getInput(container, "back"), "<p>Four</p>"),
    );

    expect(container.textContent).not.toContain("Back is required.");
  });

  it("clears the attachment limit under back once front drops images", async () => {
    const images = Array.from(
      { length: 11 },
      (_, index) => `<img src="/api/attachments/blob?pathname=${index}.png">`,
    ).join("");
    await act(async () => renderFlashcardDetail(root));
    await act(async () =>
      changeTextarea(getInput(container, "front"), `<p>Q</p>${images}`),
    );
    expect(container.textContent).toContain(attachmentLimitError);

    await act(async () =>
      changeTextarea(getInput(container, "front"), "<p>Q</p>"),
    );

    expect(container.textContent).not.toContain(attachmentLimitError);
  });
});
