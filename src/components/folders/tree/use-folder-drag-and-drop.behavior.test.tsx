import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  FOLDER_TREE_ROOT_ID,
  useFolderDragAndDrop,
} from "@/components/folders/tree/use-folder-drag-and-drop";
import type { FolderTreeNode } from "@/features/folders/types";

type ReactActEnvironmentGlobal = typeof globalThis & {
  IS_REACT_ACT_ENVIRONMENT?: boolean;
};

vi.mock("@/app/actions/documents", () => ({
  moveDocument: vi.fn(),
}));

vi.mock("@/app/actions/folders", () => ({
  moveFolder: vi.fn(),
}));

vi.mock("sonner", () => ({
  toast: { error: vi.fn() },
}));

const timestamp = new Date("2026-01-01T00:00:00Z");

const tree: FolderTreeNode[] = [
  {
    id: "folder-1",
    name: "Biology",
    path: "Biology",
    parentFolderId: null,
    userId: "user-1",
    createdAt: timestamp,
    updatedAt: timestamp,
    documentCount: 1,
    dueFlashcardCount: 0,
    children: [],
  },
];

function DragAndDropHarness({
  onFilesDropped,
  onCapture,
}: Readonly<{
  onFilesDropped: (folderId: string, files: File[]) => void;
  onCapture: (state: ReturnType<typeof useFolderDragAndDrop>) => void;
}>) {
  onCapture(
    useFolderDragAndDrop({
      localTree: tree,
      onFolderMoved: vi.fn(),
      onDocumentMoved: vi.fn(),
      onFilesDropped,
    }),
  );
  return null;
}

describe("useFolderDragAndDrop external files", () => {
  let container: HTMLDivElement;
  let root: Root;
  let queryClient: QueryClient;

  beforeEach(() => {
    (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = true;
    queryClient = new QueryClient();
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it("highlights a valid folder target, clears it on leave, rejects root, and delivers dropped files", async () => {
    const onFilesDropped = vi.fn();
    let latest!: ReturnType<typeof useFolderDragAndDrop>;

    act(() => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <DragAndDropHarness
            onFilesDropped={onFilesDropped}
            onCapture={(state) => {
              latest = state;
            }}
          />
        </QueryClientProvider>,
      );
    });

    act(() => {
      latest.handleDragTarget(FOLDER_TREE_ROOT_ID, true);
    });
    expect(latest.dropTargetId).toBeNull();

    act(() => {
      latest.handleDragTarget("folder-1", true);
    });
    expect(latest.dropTargetId).toBe("folder-1");
    expect(latest.isRootDropZoneVisible).toBe(false);

    // Moving onto an invalid target (like root) clears the previous folder highlight.
    act(() => {
      latest.handleDragTarget(FOLDER_TREE_ROOT_ID, true);
    });
    expect(latest.dropTargetId).toBeNull();

    act(() => {
      latest.handleDragTarget("folder-1", true);
    });
    act(() => {
      latest.clearDropTarget();
    });
    expect(latest.dropTargetId).toBeNull();

    const dropped = [
      new File(["%PDF-1.7"], "Cells.pdf", { type: "application/pdf" }),
    ];
    await act(async () => {
      await latest.handleDropTarget("folder-1", dropped);
    });

    expect(onFilesDropped).toHaveBeenCalledWith("folder-1", dropped);
    expect(latest.dropTargetId).toBeNull();
  });
});
