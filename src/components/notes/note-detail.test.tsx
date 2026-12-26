import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NoteDetail } from "@/components/notes/note-detail";
import type { NoteEntity } from "@/features/notes/types";
import { testDocument, testDocumentHtml } from "@/test/document";

const {
  copyNoteContentMock,
  deleteNoteMock,
  editNoteMock,
  pushMock,
  refreshMock,
  toastErrorMock,
  toastLoadingMock,
  toastSuccessMock,
} = vi.hoisted(() => ({
  copyNoteContentMock: vi.fn(),
  deleteNoteMock: vi.fn(),
  editNoteMock: vi.fn(),
  pushMock: vi.fn(),
  refreshMock: vi.fn(),
  toastErrorMock: vi.fn(),
  toastLoadingMock: vi.fn(),
  toastSuccessMock: vi.fn(),
}));

type ReactActEnvironmentGlobal = typeof globalThis & {
  IS_REACT_ACT_ENVIRONMENT?: boolean;
};

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: pushMock,
    refresh: refreshMock,
  }),
}));

vi.mock("@/app/actions/notes", () => ({
  editNote: editNoteMock,
  deleteNote: deleteNoteMock,
}));
vi.mock("@/app/actions/concept-maps", () => ({}));
vi.mock("@/app/actions/files", () => ({}));
vi.mock("@/app/actions/quizzes", () => ({}));

vi.mock("@/components/shared/lazy-tiptap-editor", () => ({
  LazyTiptapEditor: ({
    value,
    onChange,
  }: {
    value: import("@/lib/editor/document").RichTextDocument;
    onChange: (value: import("@/lib/editor/document").RichTextDocument) => void;
  }) => (
    <textarea
      aria-label="Note content"
      id="form-edit-note-content"
      value={testDocumentHtml(value)}
      onChange={(event) => onChange(testDocument(event.currentTarget.value))}
    />
  ),
}));

vi.mock("@/lib/clipboard/note-content", () => ({
  copyNoteContentToClipboard: copyNoteContentMock,
}));

vi.mock("sonner", () => ({
  toast: {
    error: toastErrorMock,
    loading: toastLoadingMock,
    success: toastSuccessMock,
  },
}));

const note: NoteEntity = {
  id: "note-1",
  userId: "user-1",
  folderId: "folder-1",
  title: "Photosynthesis note",
  content: testDocument("<p>Chlorophyll captures light.</p>"),
  createdAt: new Date("2026-04-20T10:00:00.000Z"),
  updatedAt: new Date("2026-04-20T10:00:00.000Z"),
};

function renderNoteDetail(
  root: Root,
  props: Partial<React.ComponentProps<typeof NoteDetail>> = {},
) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  root.render(
    <QueryClientProvider client={queryClient}>
      <NoteDetail note={note} folderName="Folder 1" {...props} />
    </QueryClientProvider>,
  );
}

function findButton(container: HTMLElement, text: string) {
  return Array.from(container.querySelectorAll("button")).find((button) =>
    button.textContent?.includes(text),
  );
}

function getTitle(container: HTMLElement) {
  return container.querySelector("h1")?.textContent;
}

/** Opens the note's menu; its items and dialogs render outside the container. */
async function openMenu(container: HTMLElement) {
  await act(async () => {
    container
      .querySelector('button[aria-label="Open note actions"]')
      ?.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
      );
  });
}

async function chooseMenuItem(container: HTMLElement, label: string) {
  await openMenu(container);
  await act(async () => {
    [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')]
      .find((item) => item.textContent === label)
      ?.click();
  });
  await act(async () => vi.advanceTimersByTimeAsync(50));
}

async function rename(container: HTMLElement, title: string) {
  await chooseMenuItem(container, "Rename");
  await act(async () =>
    changeFormControlValue(
      document.querySelector<HTMLInputElement>('[role="dialog"] input'),
      title,
    ),
  );
  await act(async () => {
    findButton(document.body, "Save title")?.click();
    await vi.advanceTimersByTimeAsync(0);
  });
}

function getContentInput(container: HTMLElement) {
  return container.querySelector<HTMLTextAreaElement>(
    "#form-edit-note-content",
  );
}

function changeFormControlValue(
  element: HTMLInputElement | HTMLTextAreaElement | null,
  value: string,
) {
  if (!element) {
    return;
  }

  const prototype =
    element instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype;
  const valueSetter = Object.getOwnPropertyDescriptor(prototype, "value")?.set;
  valueSetter?.call(element, value);
  element.dispatchEvent(new Event("input", { bubbles: true }));
}

async function waitForAutosave() {
  await act(async () => {
    vi.advanceTimersByTime(850);
    await Promise.resolve();
  });
}

describe("NoteDetail", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    vi.useFakeTimers();
    (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = true;
    copyNoteContentMock.mockResolvedValue(undefined);
    editNoteMock.mockResolvedValue({ success: true, folderId: "folder-1" });
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = false;
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it("titles the page in the top bar, beside its folder and menu", async () => {
    await act(async () => {
      renderNoteDetail(root);
    });

    expect(getTitle(container)).toBe(note.title);
    const nav = container.querySelector('nav[aria-label="Breadcrumb"]');
    expect(nav?.textContent).toBe(`Folder 1${note.title}`);
    expect(getContentInput(container)?.value).toBe(
      testDocumentHtml(note.content),
    );
  });

  it("does not show idle auto-save status", async () => {
    await act(async () => {
      renderNoteDetail(root);
    });

    expect(container.textContent).not.toContain("Auto-save enabled");
  });

  it("autosaves a rename together with unsaved content", async () => {
    await act(async () => {
      renderNoteDetail(root);
    });

    await act(async () => {
      changeFormControlValue(getContentInput(container), "Updated content");
    });
    await rename(container, "Updated note");
    expect(getTitle(container)).toBe("Updated note");

    await waitForAutosave();

    expect(editNoteMock).toHaveBeenLastCalledWith({
      id: note.id,
      title: "Updated note",
      content: testDocument("Updated content"),
    });
    expect(toastLoadingMock).not.toHaveBeenCalled();
    expect(toastSuccessMock).not.toHaveBeenCalled();
  });

  it("retains a rejected save and lets the user retry", async () => {
    editNoteMock.mockRejectedValueOnce(new Error("Network unavailable"));
    await act(async () => renderNoteDetail(root));
    await act(async () =>
      changeFormControlValue(getContentInput(container), "Unsaved draft"),
    );
    await waitForAutosave();
    expect(toastErrorMock).toHaveBeenCalledWith("Couldn't save the note");
    expect(getContentInput(container)?.value).toBe("<p>Unsaved draft</p>");
    await act(async () => findButton(container, "Retry save")?.click());
    expect(editNoteMock).toHaveBeenLastCalledWith({
      id: note.id,
      title: note.title,
      content: testDocument("Unsaved draft"),
    });
    expect(findButton(container, "Retry save")).toBeUndefined();
  });

  it("refuses to rename a note to nothing", async () => {
    await act(async () => renderNoteDetail(root));
    await rename(container, "");
    await waitForAutosave();
    expect(document.body.textContent).toContain("Title is required.");
    expect(getTitle(container)).toBe(note.title);
    expect(editNoteMock).not.toHaveBeenCalled();
  });

  it("keeps newer local content when saved note props refresh", async () => {
    await act(async () => {
      renderNoteDetail(root);
    });

    await act(async () => {
      changeFormControlValue(getContentInput(container), "Saved echo");
    });

    await waitForAutosave();

    await act(async () => {
      changeFormControlValue(getContentInput(container), "Newer local draft");
    });

    const savedEchoNote = {
      ...note,
      content: testDocument("Saved echo"),
      updatedAt: new Date("2026-04-20T10:01:00.000Z"),
    };

    await act(async () => {
      renderNoteDetail(root, {
        note: savedEchoNote,
      });
    });

    expect(getContentInput(container)?.value).toBe("<p>Newer local draft</p>");
  });

  it("offers the note's actions in its menu", async () => {
    await act(async () => {
      renderNoteDetail(root);
    });
    await openMenu(container);

    const items = [...document.querySelectorAll('[role="menuitem"]')];
    expect(items.map((item) => item.textContent)).toEqual([
      "Rename",
      "Copy as rich text",
      "Copy as plain text",
      "Delete",
    ]);
  });

  it("copies note content as rich text", async () => {
    await act(async () => {
      renderNoteDetail(root);
    });

    await chooseMenuItem(container, "Copy as rich text");

    expect(copyNoteContentMock).toHaveBeenCalledWith(note.content, "rich");
    expect(toastSuccessMock).toHaveBeenCalledWith("Note copied.");
  });

  it("copies note content as plain text", async () => {
    await act(async () => {
      renderNoteDetail(root);
    });

    await chooseMenuItem(container, "Copy as plain text");

    expect(copyNoteContentMock).toHaveBeenCalledWith(note.content, "plain");
    expect(toastSuccessMock).toHaveBeenCalledWith("Note copied.");
  });

  it("shows an error toast when copying fails", async () => {
    copyNoteContentMock.mockRejectedValueOnce(new Error("copy failed"));

    await act(async () => {
      renderNoteDetail(root);
    });

    await chooseMenuItem(container, "Copy as rich text");

    expect(toastErrorMock).toHaveBeenCalledWith("Could not copy note.");
    expect(toastSuccessMock).not.toHaveBeenCalled();
  });

  it("returns home after the note is deleted", async () => {
    deleteNoteMock.mockResolvedValue({ success: true });
    await act(async () => {
      renderNoteDetail(root);
    });
    await chooseMenuItem(container, "Delete");
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain(
      note.title,
    );
    await act(async () => {
      findButton(document.body, "Delete")?.click();
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(deleteNoteMock).toHaveBeenCalledWith({ id: note.id });
    expect(pushMock).toHaveBeenCalledWith("/home");
  });

  it("enters zen mode, hiding the breadcrumb bar", async () => {
    await act(async () => {
      renderNoteDetail(root);
    });

    expect(
      container.querySelector('nav[aria-label="Breadcrumb"]'),
    ).toBeTruthy();

    await act(async () => {
      container
        .querySelector<HTMLButtonElement>('button[aria-label="Enter zen mode"]')
        ?.click();
    });

    expect(container.querySelector('nav[aria-label="Breadcrumb"]')).toBeFalsy();
    expect(
      container.querySelector('button[aria-label="Exit zen mode"]'),
    ).toBeTruthy();
    expect(getTitle(container)).toBe(note.title);
    expect(getContentInput(container)).toBeTruthy();
  });

  it("shows a content validation error on autosave and clears it once valid", async () => {
    await act(async () => {
      renderNoteDetail(root);
    });

    await act(async () => {
      changeFormControlValue(getContentInput(container), "a".repeat(100_001));
    });
    await waitForAutosave();

    expect(editNoteMock).not.toHaveBeenCalled();
    expect(container.textContent).toContain(
      "Content must be at most 100,000 characters.",
    );

    await act(async () => {
      changeFormControlValue(getContentInput(container), "Back under limit");
    });
    await waitForAutosave();

    expect(editNoteMock).toHaveBeenCalledTimes(1);
    expect(container.textContent).not.toContain(
      "Content must be at most 100,000 characters.",
    );
  });

  it("exits zen mode on Escape and restores the breadcrumb", async () => {
    await act(async () => {
      renderNoteDetail(root);
    });

    await act(async () => {
      container
        .querySelector<HTMLButtonElement>('button[aria-label="Enter zen mode"]')
        ?.click();
    });

    await act(async () => {
      document.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Escape",
          bubbles: true,
          cancelable: true,
        }),
      );
    });

    expect(
      container.querySelector('nav[aria-label="Breadcrumb"]'),
    ).toBeTruthy();
    expect(
      container.querySelector('button[aria-label="Enter zen mode"]'),
    ).toBeTruthy();
  });
});
