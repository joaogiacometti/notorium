"use client";

import { PlusIcon } from "@phosphor-icons/react/ssr";
import { useQueryClient } from "@tanstack/react-query";
import { usePathname, useRouter } from "next/navigation";
import { type DragEvent, useEffect, useState, useTransition } from "react";
import { useDocumentRowDialogs } from "@/components/documents/use-document-row-dialogs";
import { hasDraggedFiles } from "@/components/files/file-drag-events";
import { FolderTreeDialogs } from "@/components/folders/tree/folder-tree-dialogs";
import { FolderTreeEmptyState } from "@/components/folders/tree/folder-tree-empty-state";
import { FolderTreeNodeItem } from "@/components/folders/tree/folder-tree-node-item";
import { FolderTreeRootDropZone } from "@/components/folders/tree/folder-tree-root-drop-zone";
import type {
  DocumentCreateTarget,
  FolderDeleteTarget,
  FolderEditTarget,
} from "@/components/folders/tree/folder-tree-types";
import {
  FOLDER_TREE_ROOT_ID,
  useFolderDragAndDrop,
} from "@/components/folders/tree/use-folder-drag-and-drop";
import { Button } from "@/components/ui/button";
import type { FolderTreeNode } from "@/features/folders/types";
import { getFolderDeleteRedirectHref } from "@/lib/navigation/delete-redirects";
import { getDocumentDetailHref } from "@/lib/navigation/detail-page-back-link";
import { getDocumentFolderIdFromPathname } from "@/lib/navigation/folder-path";
import { guardLeave, useGuardedRouter } from "@/lib/navigation/use-leave-guard";
import {
  getFolderAncestorIds,
  moveFolderTreeNode,
} from "@/lib/trees/folder-tree";

interface FolderTreeSidebarProps {
  tree: FolderTreeNode[];
}

export function FolderTreeSidebar({ tree }: Readonly<FolderTreeSidebarProps>) {
  // Plain router for redirects after the open document/folder is moved or
  // deleted; guarded router when opening a newly created document so an
  // in-progress quiz attempt can confirm before leaving.
  const queryClient = useQueryClient();
  const router = useRouter();
  const guardedRouter = useGuardedRouter();
  const pathname = usePathname();
  const [, startTransition] = useTransition();
  const [localTree, setLocalTree] = useState<FolderTreeNode[]>(tree);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [createParentId, setCreateParentId] = useState<string | undefined>(
    undefined,
  );
  const [createOpen, setCreateOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<FolderEditTarget | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<FolderDeleteTarget | null>(
    null,
  );
  const [createDocumentTarget, setCreateDocumentTarget] =
    useState<DocumentCreateTarget | null>(null);
  const [createFlashcardFolderId, setCreateFlashcardFolderId] = useState<
    string | null
  >(null);

  const { handlers: documentActions, dialogs: documentDialogs } =
    useDocumentRowDialogs();

  const activeFolderId = getDocumentFolderIdFromPathname(pathname);

  const {
    draggedFolderId,
    isRootDropZoneVisible,
    draggedDocument,
    dropTargetId,
    pendingMoveId,
    clearDropTarget,
    clearDragState,
    handleDragStart,
    handleDocumentDragStart,
    handleDragTarget,
    handleDropTarget,
  } = useFolderDragAndDrop({
    localTree,
    confirmDocumentMove: (document, proceed) => {
      const oldHref = getDocumentDetailHref({
        kind: document.kind,
        folderId: document.sourceFolderId,
        id: document.id,
      });
      if (pathname === oldHref) {
        guardLeave(proceed);
      } else {
        proceed();
      }
    },
    onFolderMoved: (folderId, proposedParentFolderId) => {
      setLocalTree((current) =>
        moveFolderTreeNode(current, folderId, proposedParentFolderId),
      );
      if (proposedParentFolderId) {
        expandFolder(proposedParentFolderId);
      }
      refreshTree();
    },
    onDocumentMoved: (document, newFolderId) => {
      expandFolder(newFolderId);

      // If the moved document is the one currently open, its old URL no longer
      // matches its folder and the page would server-redirect mid-refresh.
      // Navigate to the new URL directly instead; that push also reconciles the
      // server-side document counts. Otherwise just refresh the tree counts.
      const oldHref = getDocumentDetailHref({
        kind: document.kind,
        folderId: document.sourceFolderId,
        id: document.id,
      });
      if (pathname === oldHref) {
        const newHref = getDocumentDetailHref({
          kind: document.kind,
          folderId: newFolderId,
          id: document.id,
        });
        router.push(newHref);
        return;
      }
      refreshTree();
    },
    onFilesDropped: (folderId, files) => {
      void import("@/components/files/folder-file-drop-upload").then(
        ({ uploadDroppedFilesToFolder }) =>
          uploadDroppedFilesToFolder(folderId, files, {
            queryClient,
            refresh: refreshTree,
            open: (href) => guardedRouter.push(href),
            onUploaded: expandFolder,
          }),
      );
    },
  });

  useEffect(() => {
    setLocalTree(tree);
  }, [tree]);

  // Reveal the open document by expanding its folder and every ancestor.
  useEffect(() => {
    if (!activeFolderId) {
      return;
    }
    const idsToExpand = [
      ...getFolderAncestorIds(localTree, activeFolderId),
      activeFolderId,
    ];
    setExpandedIds((current) => {
      const next = new Set(current);
      for (const id of idsToExpand) {
        next.add(id);
      }
      return next;
    });
  }, [localTree, activeFolderId]);

  function expandFolder(folderId: string) {
    setExpandedIds((current) => new Set(current).add(folderId));
  }

  function refreshTree() {
    startTransition(() => {
      router.refresh();
    });
  }

  function handleToggle(folderId: string) {
    setExpandedIds((current) => {
      const next = new Set(current);
      if (next.has(folderId)) {
        next.delete(folderId);
      } else {
        next.add(folderId);
      }
      return next;
    });
  }

  function openCreateChild(parentFolderId: string) {
    setCreateParentId(parentFolderId);
    setCreateOpen(true);
  }

  function openCreateRoot() {
    setCreateParentId(undefined);
    setCreateOpen(true);
  }

  function handleDocumentCreated(documentId: string) {
    const target = createDocumentTarget;
    setCreateDocumentTarget(null);
    if (target) {
      const href = getDocumentDetailHref({ ...target, id: documentId });
      guardedRouter.push(href);
    }
    refreshTree();
  }

  function openCreateFlashcard(folderId: string) {
    setCreateFlashcardFolderId(folderId);
  }

  function handleFolderCreated() {
    if (createParentId) {
      expandFolder(createParentId);
    }
    refreshTree();
  }

  function handleFolderDeleted(folderId: string) {
    const redirectHref = getFolderDeleteRedirectHref(
      pathname,
      localTree,
      folderId,
    );
    if (redirectHref) {
      router.push(redirectHref);
    }
    refreshTree();
  }

  function handleNavDragOver(event: DragEvent<HTMLElement>) {
    if (!hasDraggedFiles(event.dataTransfer)) {
      return;
    }
    event.preventDefault();
    if (event.dataTransfer) {
      event.dataTransfer.dropEffect = "none";
    }
    clearDropTarget();
  }

  function handleNavDragLeave(event: DragEvent<HTMLElement>) {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      clearDropTarget();
    }
  }

  function handleNavDrop(event: DragEvent<HTMLElement>) {
    if (!hasDraggedFiles(event.dataTransfer)) {
      return;
    }
    event.preventDefault();
    clearDropTarget();
  }

  return (
    <>
      <div className="flex h-full min-h-0 flex-col">
        <div className="flex items-center justify-between gap-2 px-2 pt-1">
          <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            Folders
          </p>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Create folder"
            onClick={openCreateRoot}
          >
            <PlusIcon aria-hidden weight="bold" className="size-4" />
          </Button>
        </div>

        <nav
          aria-label="Folders"
          onDragOver={handleNavDragOver}
          onDragLeave={handleNavDragLeave}
          onDrop={handleNavDrop}
          className="min-h-0 flex-1 space-y-0.5 overflow-y-auto px-1 pt-1 pb-4"
        >
          {isRootDropZoneVisible ? (
            <FolderTreeRootDropZone
              isActive={dropTargetId === FOLDER_TREE_ROOT_ID}
              onDragTarget={() => handleDragTarget(FOLDER_TREE_ROOT_ID)}
              onDropTarget={() => void handleDropTarget(FOLDER_TREE_ROOT_ID)}
            />
          ) : null}

          {localTree.length === 0 ? (
            <FolderTreeEmptyState onCreateFolder={openCreateRoot} />
          ) : (
            localTree.map((node) => (
              <FolderTreeNodeItem
                key={node.id}
                node={node}
                depth={0}
                expandedIds={expandedIds}
                activeHref={pathname}
                documentActions={documentActions}
                draggedFolderId={draggedFolderId}
                draggedDocumentId={draggedDocument?.id ?? null}
                dropTargetId={dropTargetId}
                pendingMoveId={pendingMoveId}
                onToggle={handleToggle}
                onCreateChild={openCreateChild}
                onCreateNote={(folderId) =>
                  setCreateDocumentTarget({ kind: "note", folderId })
                }
                onAddFile={(folderId) =>
                  setCreateDocumentTarget({ kind: "file", folderId })
                }
                onCreateQuiz={(folderId) =>
                  setCreateDocumentTarget({ kind: "quiz", folderId })
                }
                onCreateMap={(folderId) =>
                  setCreateDocumentTarget({ kind: "map", folderId })
                }
                onCreateFlashcard={openCreateFlashcard}
                onEdit={setEditTarget}
                onDelete={setDeleteTarget}
                onDragStart={handleDragStart}
                onDocumentDragStart={handleDocumentDragStart}
                onDragTarget={handleDragTarget}
                onDropTarget={(targetId, files) =>
                  void handleDropTarget(targetId, files)
                }
                onDragEnd={clearDragState}
              />
            ))
          )}
        </nav>
      </div>

      <FolderTreeDialogs
        documentDialogs={documentDialogs}
        createOpen={createOpen}
        onCreateOpenChange={setCreateOpen}
        createParentId={createParentId}
        onFolderCreated={handleFolderCreated}
        editTarget={editTarget}
        onEditTargetChange={setEditTarget}
        deleteTarget={deleteTarget}
        onDeleteTargetChange={setDeleteTarget}
        createDocumentTarget={createDocumentTarget}
        onCreateDocumentTargetChange={setCreateDocumentTarget}
        onDocumentCreated={handleDocumentCreated}
        createFlashcardFolderId={createFlashcardFolderId}
        onCreateFlashcardFolderIdChange={setCreateFlashcardFolderId}
        onRefreshTree={refreshTree}
        onFolderDeleted={handleFolderDeleted}
      />
    </>
  );
}
