import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useDocumentRowDialogs } from "@/components/documents/use-document-row-dialogs";
import type { DocumentListItem } from "@/features/documents/types";
import { testDocument } from "@/test/document";
import { FakeClipboard } from "@/test/fake-clipboard";

const { savedNotes, toastErrorMock, toastSuccessMock } = vi.hoisted(() => ({
  /** Stands in for the notes read API: saved notes by id. */
  savedNotes: new Map<string, unknown>(),
  toastErrorMock: vi.fn(),
  toastSuccessMock: vi.fn(),
}));

// The rename/delete dialogs import server actions, which never run here.
vi.mock("@/app/actions/files", () => ({}));
vi.mock("@/app/actions/notes", () => ({}));
vi.mock("@/app/actions/quizzes", () => ({}));

vi.mock("@/lib/read-api/documents", () => ({
  fetchNoteById: async (noteId: string) => savedNotes.get(noteId) ?? null,
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

vi.mock("sonner", () => ({
  toast: { error: toastErrorMock, success: toastSuccessMock },
}));

const savedNote: DocumentListItem = {
  kind: "note",
  id: "note-1",
  title: "Cells",
  folderId: "folder-1",
  updatedAt: new Date("2026-01-01T00:00:00Z"),
};

let handlers: ReturnType<typeof useDocumentRowDialogs>["handlers"];

function Harness() {
  handlers = useDocumentRowDialogs().handlers;
  return null;
}

describe("document row copy", () => {
  let container: HTMLDivElement;
  let root: Root;
  let clipboard: FakeClipboard;

  beforeEach(async () => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
    clipboard = new FakeClipboard().install();
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
    await act(async () =>
      root.render(
        <QueryClientProvider client={new QueryClient()}>
          <Harness />
        </QueryClientProvider>,
      ),
    );
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    clipboard.uninstall();
    savedNotes.clear();
    vi.clearAllMocks();
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: false });
  });

  it("copies the saved note as rich text from the sidebar menu", async () => {
    savedNotes.set(savedNote.id, {
      ...savedNote,
      content: testDocument("<p>Cells <strong>divide</strong></p>"),
    });

    handlers.onCopyRequested?.(savedNote, "rich");

    await vi.waitFor(() => expect(toastSuccessMock).toHaveBeenCalled());
    expect(clipboard.lastText()).toBe("Cells divide");
    expect(toastErrorMock).not.toHaveBeenCalled();
  });

  it("reports a note that no longer exists", async () => {
    handlers.onCopyRequested?.(savedNote, "plain");

    await vi.waitFor(() =>
      expect(toastErrorMock).toHaveBeenCalledWith("Could not copy note."),
    );
    expect(clipboard.lastText()).toBeUndefined();
  });
});
