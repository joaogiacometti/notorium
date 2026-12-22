import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FolderTreeNodeItem } from "@/components/folders/tree/folder-tree-node-item";
import type { FolderTreeNode } from "@/features/folders/types";

type ReactActEnvironmentGlobal = typeof globalThis & {
  IS_REACT_ACT_ENVIRONMENT?: boolean;
};

vi.mock("next/link", () => ({
  default: ({
    children,
    href,
  }: {
    children: React.ReactNode;
    href: string;
  }) => <a href={href}>{children}</a>,
}));

vi.mock("@/components/folders/tree/folder-tree-actions-menu", () => ({
  FolderActionsMenu: () => null,
}));

vi.mock("@/components/folders/tree/folder-document-rows", () => ({
  FolderDocumentRows: ({ folderId }: { folderId: string }) => (
    <div data-testid={`folder-docs-${folderId}`}>Document row</div>
  ),
}));

let container: HTMLDivElement;
let root: Root;

function buildFakeFolderNode(
  overrides: Partial<FolderTreeNode> = {},
): FolderTreeNode {
  const timestamp = new Date("2026-01-01T00:00:00Z");
  return {
    id: "folder-1",
    name: "Biology",
    path: "Biology",
    parentFolderId: null,
    userId: "user-1",
    createdAt: timestamp,
    updatedAt: timestamp,
    documentCount: 2,
    dueFlashcardCount: 0,
    children: [],
    ...overrides,
  };
}

interface RenderNodeOptions {
  expandedIds?: Set<string>;
  onToggle?: (id: string) => void;
  onDragTarget?: (targetId: string, isExternalFiles?: boolean) => void;
  onDropTarget?: (targetId: string, files?: File[]) => void;
}

function renderNode(node: FolderTreeNode, options: RenderNodeOptions = {}) {
  const noop = () => {};
  act(() => {
    root.render(
      <FolderTreeNodeItem
        node={node}
        depth={0}
        expandedIds={options.expandedIds ?? new Set()}
        activeHref="/"
        documentActions={{}}
        draggedFolderId={null}
        draggedDocumentId={null}
        dropTargetId={null}
        pendingMoveId={null}
        onToggle={options.onToggle ?? noop}
        onCreateChild={noop}
        onCreateNote={noop}
        onAddFile={noop}
        onCreateQuiz={noop}
        onCreateMap={noop}
        onCreateFlashcard={noop}
        onEdit={noop}
        onDelete={noop}
        onDragStart={noop}
        onDocumentDragStart={noop}
        onDragTarget={options.onDragTarget ?? noop}
        onDropTarget={options.onDropTarget ?? noop}
        onDragEnd={noop}
      />,
    );
  });
}

function dispatchFileEvent(
  element: Element,
  type: "dragover" | "drop",
  files: File[],
) {
  const event = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperty(event, "dataTransfer", {
    value: {
      types: ["Files"],
      files,
      dropEffect: "none",
    },
  });
  act(() => {
    element.dispatchEvent(event);
  });
  return event;
}

function clickFolderName(name: string) {
  const label = container.querySelector(`[title="${name}"]`);
  act(() => (label as HTMLElement | null)?.click());
}

describe("FolderTreeNodeItem", () => {
  beforeEach(() => {
    (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it("toggles an expandable folder when its name is clicked", () => {
    const onToggle = vi.fn();
    renderNode(buildFakeFolderNode(), { onToggle });

    clickFolderName("Biology");

    expect(onToggle).toHaveBeenCalledWith("folder-1");
  });

  it("ignores name clicks on an empty folder", () => {
    const onToggle = vi.fn();
    renderNode(buildFakeFolderNode({ documentCount: 0 }), { onToggle });

    clickFolderName("Biology");

    expect(onToggle).not.toHaveBeenCalled();
  });

  it("forwards external file drops on a folder row to onDropTarget", () => {
    const onDragTarget = vi.fn();
    const onDropTarget = vi.fn();
    const dropped = new File(["%PDF-1.7"], "Cells.pdf", {
      type: "application/pdf",
    });

    renderNode(buildFakeFolderNode(), { onDragTarget, onDropTarget });

    const row = container.querySelector('[data-folder-name="Biology"]');
    expect(row).not.toBeNull();
    if (!row) return;

    dispatchFileEvent(row, "dragover", [dropped]);
    dispatchFileEvent(row, "drop", [dropped]);

    expect(onDragTarget).toHaveBeenCalledWith("folder-1", true);
    expect(onDropTarget).toHaveBeenCalledWith("folder-1", [dropped]);
  });

  it("routes file drops over expanded documents to the owning folder and child folder drops to the child", () => {
    const onDropTarget = vi.fn();
    const dropped = new File(["%PDF-1.7"], "Cells.pdf", {
      type: "application/pdf",
    });
    const child = buildFakeFolderNode({
      id: "folder-child",
      name: "Genetics",
      path: "Biology::Genetics",
      parentFolderId: "folder-1",
      documentCount: 0,
    });
    const parent = buildFakeFolderNode({ children: [child] });

    renderNode(parent, {
      expandedIds: new Set(["folder-1"]),
      onDropTarget,
    });

    const docs = container.querySelector(
      '[data-testid="folder-docs-folder-1"]',
    );
    const childRow = container.querySelector('[data-folder-name="Genetics"]');
    expect(docs).not.toBeNull();
    expect(childRow).not.toBeNull();
    if (!docs || !childRow) return;

    dispatchFileEvent(docs, "drop", [dropped]);
    dispatchFileEvent(childRow, "drop", [dropped]);

    expect(onDropTarget).toHaveBeenNthCalledWith(1, "folder-1", [dropped]);
    expect(onDropTarget).toHaveBeenNthCalledWith(2, "folder-child", [dropped]);
  });
});
