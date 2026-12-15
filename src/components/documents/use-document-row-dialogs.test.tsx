import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useDocumentRowDialogs } from "@/components/documents/use-document-row-dialogs";
import type { DocumentListItem } from "@/features/documents/types";
import { useLeaveGuard } from "@/lib/navigation/use-leave-guard";
import { testDocument } from "@/test/document";
import { FakeClipboard } from "@/test/fake-clipboard";

const {
  deleteQuizMock,
  pathnameRef,
  routerPushMock,
  savedNotes,
  toastErrorMock,
  toastSuccessMock,
} = vi.hoisted(() => ({
  /** Stands in for the notes read API: saved notes by id. */
  savedNotes: new Map<string, unknown>(),
  deleteQuizMock: vi.fn(),
  pathnameRef: { current: "/" },
  routerPushMock: vi.fn(),
  toastErrorMock: vi.fn(),
  toastSuccessMock: vi.fn(),
}));

// The rename/delete dialogs import server actions, which never run here.
vi.mock("@/app/actions/files", () => ({}));
vi.mock("@/app/actions/notes", () => ({}));
vi.mock("@/app/actions/quizzes", () => ({
  deleteQuiz: (input: unknown) => deleteQuizMock(input),
  renameQuiz: vi.fn(),
}));

vi.mock("@/lib/read-api/documents", () => ({
  fetchNoteById: async (noteId: string) => savedNotes.get(noteId) ?? null,
}));

vi.mock("next/navigation", () => ({
  usePathname: () => pathnameRef.current,
  useRouter: () => ({ push: routerPushMock, replace: vi.fn() }),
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
const onGuardBlocked = vi.fn();
let guardEnabled = false;

function Harness() {
  useLeaveGuard(guardEnabled, onGuardBlocked);
  const result = useDocumentRowDialogs();
  handlers = result.handlers;
  return <>{result.dialogs}</>;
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
    pathnameRef.current = "/";
    guardEnabled = false;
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

  it("redirects past an active leave guard after deleting the open quiz", async () => {
    const openQuiz: DocumentListItem = {
      kind: "quiz",
      id: "quiz-1",
      title: "Cells quiz",
      folderId: "folder-1",
      updatedAt: new Date("2026-01-01T00:00:00Z"),
    };
    pathnameRef.current = "/folders/folder-1/documents/quizzes/quiz-1";
    guardEnabled = true;
    deleteQuizMock.mockResolvedValue({ success: true, folderId: "folder-1" });

    await act(async () =>
      root.render(
        <QueryClientProvider client={new QueryClient()}>
          <Harness />
        </QueryClientProvider>,
      ),
    );
    await act(async () => handlers.onDeleteRequested?.(openQuiz));

    const confirm = Array.from(
      document.querySelectorAll<HTMLButtonElement>('[role="dialog"] button'),
    ).find((button) => button.textContent?.trim() === "Delete");
    await act(async () => confirm?.click());

    await vi.waitFor(() =>
      expect(routerPushMock).toHaveBeenCalledWith("/home"),
    );
    expect(onGuardBlocked).not.toHaveBeenCalled();
  });
});
