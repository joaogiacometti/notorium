import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FolderActionsMenu } from "@/components/folders/tree/folder-tree-actions-menu";
import type { FolderTreeNode } from "@/features/folders/types";

const sourceReads = vi.hoisted(() => ({ folderIds: [] as string[] }));

vi.mock("@/lib/read-api/quizzes", () => ({
  fetchQuizSources: async (folderId: string) => {
    sourceReads.folderIds.push(folderId);
    return { notes: [], pdfs: [] };
  },
}));

vi.mock("@/components/ui/dropdown-menu", () => ({
  DropdownMenu: ({ children }: { children: ReactNode }) => <>{children}</>,
  DropdownMenuTrigger: ({ children }: { children: ReactNode }) => (
    <>{children}</>
  ),
  DropdownMenuContent: ({
    children,
    onCloseAutoFocus,
  }: {
    children: ReactNode;
    onCloseAutoFocus: (event: { preventDefault: () => void }) => void;
  }) => (
    <div>
      {children}
      <button
        type="button"
        onClick={() => onCloseAutoFocus({ preventDefault: vi.fn() })}
      >
        Finish menu close
      </button>
    </div>
  ),
  DropdownMenuItem: ({
    children,
    onClick,
    onFocus,
  }: {
    children: ReactNode;
    onClick?: () => void;
    onFocus?: () => void;
  }) => (
    <button type="button" onClick={onClick} onFocus={onFocus}>
      {children}
    </button>
  ),
  DropdownMenuSeparator: () => <hr />,
  DropdownMenuSub: ({ children }: { children: ReactNode }) => <>{children}</>,
  DropdownMenuSubContent: ({ children }: { children: ReactNode }) => (
    <>{children}</>
  ),
  DropdownMenuSubTrigger: ({ children }: { children: ReactNode }) => (
    <>{children}</>
  ),
}));

describe("FolderActionsMenu", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (
      globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
    sourceReads.folderIds = [];
  });

  function withQueries(menu: ReactNode) {
    return (
      <QueryClientProvider client={new QueryClient()}>
        {menu}
      </QueryClientProvider>
    );
  }

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it("offers Create note and opens its creation flow", () => {
    const onCreateNote = vi.fn();
    const node = {
      id: "biology",
      name: "Biology",
      path: "Biology",
      dueFlashcardCount: 0,
    } as FolderTreeNode;
    act(() =>
      root.render(
        withQueries(
          <FolderActionsMenu
            node={node}
            onCreateChild={vi.fn()}
            onCreateNote={onCreateNote}
            onAddFile={vi.fn()}
            onCreateQuiz={vi.fn()}
            onCreateFlashcard={vi.fn()}
            onEdit={vi.fn()}
            onDelete={vi.fn()}
          />,
        ),
      ),
    );

    const buttons = [...container.querySelectorAll("button")];
    const named = (label: string) =>
      buttons.find((button) => button.textContent?.trim() === label);
    expect(named("Create subfolder")).toBeDefined();
    expect(named("Create note")).toBeDefined();
    expect(named("Document")).toBeUndefined();
    act(() => {
      named("Create note")?.click();
      named("Finish menu close")?.click();
    });
    expect(onCreateNote).toHaveBeenCalledWith("biology");
  });

  it("offers Add file and opens its upload flow", () => {
    const onAddFile = vi.fn();
    const node = {
      id: "biology",
      name: "Biology",
      path: "Biology",
      dueFlashcardCount: 0,
    } as FolderTreeNode;
    act(() =>
      root.render(
        withQueries(
          <FolderActionsMenu
            node={node}
            onCreateChild={vi.fn()}
            onCreateNote={vi.fn()}
            onAddFile={onAddFile}
            onCreateQuiz={vi.fn()}
            onCreateFlashcard={vi.fn()}
            onEdit={vi.fn()}
            onDelete={vi.fn()}
          />,
        ),
      ),
    );

    const buttons = [...container.querySelectorAll("button")];
    const named = (label: string) =>
      buttons.find((button) => button.textContent?.trim() === label);
    act(() => {
      named("Add file")?.click();
      named("Finish menu close")?.click();
    });
    expect(onAddFile).toHaveBeenCalledWith("biology");
  });

  it("starts loading the quiz material when Create quiz is highlighted", async () => {
    const node = {
      id: "biology",
      name: "Biology",
      path: "Biology",
      dueFlashcardCount: 0,
    } as FolderTreeNode;
    act(() =>
      root.render(
        withQueries(
          <FolderActionsMenu
            node={node}
            onCreateChild={vi.fn()}
            onCreateNote={vi.fn()}
            onAddFile={vi.fn()}
            onCreateQuiz={vi.fn()}
            onCreateFlashcard={vi.fn()}
            onEdit={vi.fn()}
            onDelete={vi.fn()}
          />,
        ),
      ),
    );

    const createQuiz = [...container.querySelectorAll("button")].find(
      (button) => button.textContent?.trim() === "Create quiz",
    );
    await act(async () => createQuiz?.focus());

    expect(sourceReads.folderIds).toEqual(["biology"]);
  });
});
