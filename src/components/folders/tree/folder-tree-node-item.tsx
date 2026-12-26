"use client";

import {
  CaretDownIcon,
  CaretRightIcon,
  FolderIcon,
  FolderOpenIcon,
} from "@phosphor-icons/react/ssr";
import Link from "next/link";
import type { DragEvent } from "react";
import type { DocumentRowActionHandlers } from "@/components/documents/document-row-menu";
import {
  getDroppedFiles,
  hasDraggedFiles,
} from "@/components/files/file-drag-events";
import { useFolderBusyLabel } from "@/components/folders/tree/folder-busy-store";
import { FolderDocumentRows } from "@/components/folders/tree/folder-document-rows";
import { FolderActionsMenu } from "@/components/folders/tree/folder-tree-actions-menu";
import { INDENT_REM } from "@/components/folders/tree/folder-tree-constants";
import type {
  FolderDeleteTarget,
  FolderEditTarget,
} from "@/components/folders/tree/folder-tree-types";
import type { DraggedDocument } from "@/components/folders/tree/use-folder-drag-and-drop";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { formatFolderPath } from "@/features/folders/paths";
import type { FolderTreeNode } from "@/features/folders/types";
import { getReviewSessionHref } from "@/lib/navigation/detail-page-back-link";
import { cn } from "@/lib/utils";

interface FolderTreeNodeItemProps {
  node: FolderTreeNode;
  depth: number;
  expandedIds: Set<string>;
  activeHref: string;
  documentActions: DocumentRowActionHandlers;
  draggedFolderId: string | null;
  draggedDocumentId: string | null;
  dropTargetId: string | null;
  pendingMoveId: string | null;
  onToggle: (folderId: string) => void;
  onCreateChild: (parentFolderId: string) => void;
  onCreateNote: (folderId: string) => void;
  onAddFile: (folderId: string) => void;
  onCreateQuiz: (folderId: string) => void;
  onCreateMap: (folderId: string) => void;
  onCreateFlashcard: (folderId: string) => void;
  onEdit: (folder: FolderEditTarget) => void;
  onDelete: (folder: FolderDeleteTarget) => void;
  onDragStart: (folderId: string) => void;
  onDocumentDragStart: (document: DraggedDocument) => void;
  onDragTarget: (targetId: string, isExternalFiles?: boolean) => void;
  onDropTarget: (targetId: string, files?: File[]) => void;
  onDragEnd: () => void;
}

export function FolderTreeNodeItem(props: Readonly<FolderTreeNodeItemProps>) {
  const {
    node,
    depth,
    expandedIds,
    activeHref,
    documentActions,
    draggedFolderId,
    draggedDocumentId,
    dropTargetId,
    pendingMoveId,
    onToggle,
    onCreateChild,
    onCreateNote,
    onAddFile,
    onCreateQuiz,
    onCreateMap,
    onCreateFlashcard,
    onEdit,
    onDelete,
    onDragStart,
    onDocumentDragStart,
    onDragTarget,
    onDropTarget,
    onDragEnd,
  } = props;

  const isExpanded = expandedIds.has(node.id);
  const hasChildFolders = node.children.length > 0;
  const isExpandable = hasChildFolders || node.documentCount > 0;
  const isDragging = draggedFolderId === node.id;
  const isDropTarget = dropTargetId === node.id;
  const isMoving = pendingMoveId === node.id;
  const busyLabel = useFolderBusyLabel(node.id);

  function handleDragOver(event: DragEvent<HTMLElement>) {
    event.preventDefault();
    event.stopPropagation();
    const isExternalFiles = hasDraggedFiles(event.dataTransfer);
    if (isExternalFiles && event.dataTransfer) {
      event.dataTransfer.dropEffect = "copy";
    }
    onDragTarget(node.id, isExternalFiles);
  }

  function handleDrop(event: DragEvent<HTMLElement>) {
    event.preventDefault();
    event.stopPropagation();
    const files = getDroppedFiles(event.dataTransfer);
    onDropTarget(node.id, files.length > 0 ? files : undefined);
  }

  return (
    <div>
      {/* biome-ignore lint/a11y/noStaticElementInteractions: drop target delegates to the accessible folder label and actions inside. */}
      <div
        data-folder-name={node.name}
        onDragOver={handleDragOver}
        onDrop={handleDrop}
        className={cn(
          "group flex items-center gap-1 rounded-md pr-1 text-muted-foreground transition-colors hover:bg-muted/50 hover:text-foreground",
          isDragging && "opacity-50",
          isDropTarget &&
            "bg-primary/10 text-foreground ring-1 ring-inset ring-primary",
        )}
        style={{ paddingLeft: `${depth * INDENT_REM}rem` }}
      >
        <ExpandButton
          isExpandable={isExpandable}
          isExpanded={isExpanded}
          onToggle={() => onToggle(node.id)}
        />
        <FolderNodeLabel
          node={node}
          isExpanded={isExpanded && isExpandable}
          isMoving={isMoving}
          busyLabel={busyLabel}
          onToggle={isExpandable ? () => onToggle(node.id) : undefined}
          onDragStart={onDragStart}
          onDragEnd={onDragEnd}
        />
        <DueReviewBadge folderId={node.id} dueCount={node.dueFlashcardCount} />
        <FolderActionsMenu
          node={node}
          onCreateChild={onCreateChild}
          onCreateNote={onCreateNote}
          onAddFile={onAddFile}
          onCreateQuiz={onCreateQuiz}
          onCreateMap={onCreateMap}
          onCreateFlashcard={onCreateFlashcard}
          onEdit={onEdit}
          onDelete={onDelete}
        />
      </div>

      {isExpanded ? (
        <div>
          {node.children.map((child) => (
            <FolderTreeNodeItem
              key={child.id}
              {...props}
              node={child}
              depth={depth + 1}
            />
          ))}
          {node.documentCount > 0 ? (
            // biome-ignore lint/a11y/noStaticElementInteractions: drop zone for the expanded folder's documents.
            <div
              onDragOver={handleDragOver}
              onDrop={handleDrop}
              className={cn(
                "rounded-md transition-colors",
                isDropTarget && "bg-primary/5",
              )}
            >
              <FolderDocumentRows
                folderId={node.id}
                depth={depth + 1}
                activeHref={activeHref}
                documentActions={documentActions}
                draggedDocumentId={draggedDocumentId}
                pendingMoveId={pendingMoveId}
                onDocumentDragStart={onDocumentDragStart}
                onDragEnd={onDragEnd}
              />
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

interface FolderNodeLabelProps {
  node: FolderTreeNode;
  isExpanded: boolean;
  isMoving: boolean;
  /** A background job running here, such as a quiz generating; shows a spinner. */
  busyLabel: string | null;
  onToggle?: () => void;
  onDragStart: (folderId: string) => void;
  onDragEnd: () => void;
}

/**
 * The folder label inside a tree row. Folders have no page (the sidebar fully
 * manages their contents), so clicking the label toggles the folder like the
 * chevron. The label stays a draggable span rather than a button because
 * Firefox does not start drags on `<button draggable>`; the chevron remains the
 * keyboard-accessible expand control.
 */
function FolderNodeLabel({
  node,
  isExpanded,
  isMoving,
  busyLabel,
  onToggle,
  onDragStart,
  onDragEnd,
}: Readonly<FolderNodeLabelProps>) {
  const StateIcon = isExpanded ? FolderOpenIcon : FolderIcon;
  const dragProps = {
    draggable: true,
    onDragStart: (event: DragEvent<HTMLElement>) => {
      event.stopPropagation();
      onDragStart(node.id);
    },
    onDragEnd,
  };

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: the chevron button is the keyboard equivalent of this mouse shortcut.
    // biome-ignore lint/a11y/noStaticElementInteractions: see above; a button would break dragging in Firefox.
    <span
      {...dragProps}
      onClick={onToggle}
      className={cn(
        "flex min-w-0 flex-1 items-center gap-2 py-1.5 text-left text-sm focus-visible:outline-none",
        onToggle ? "cursor-pointer" : "cursor-default",
      )}
    >
      {isMoving || busyLabel ? (
        <Spinner className="text-muted-foreground" />
      ) : (
        <StateIcon
          className="size-4.5 shrink-0 text-muted-foreground"
          aria-hidden
        />
      )}
      <span
        className="min-w-0 truncate font-medium"
        title={formatFolderPath(node.path)}
      >
        {node.name}
      </span>
      {busyLabel ? <span className="sr-only">({busyLabel})</span> : null}
    </span>
  );
}

interface ExpandButtonProps {
  isExpandable: boolean;
  isExpanded: boolean;
  onToggle: () => void;
}

function ExpandButton({
  isExpandable,
  isExpanded,
  onToggle,
}: Readonly<ExpandButtonProps>) {
  if (!isExpandable) {
    return <span className="size-6 shrink-0" aria-hidden />;
  }

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      className="size-6 shrink-0"
      aria-label={isExpanded ? "Collapse folder" : "Expand folder"}
      onClick={(event) => {
        event.stopPropagation();
        onToggle();
      }}
    >
      {isExpanded ? (
        <CaretDownIcon aria-hidden weight="bold" className="size-4" />
      ) : (
        <CaretRightIcon aria-hidden weight="bold" className="size-4" />
      )}
    </Button>
  );
}

interface DueReviewBadgeProps {
  folderId: string;
  dueCount: number;
}

/**
 * Sidebar review indicator. Hidden when nothing is due; clicking jumps straight
 * into a review session scoped to this folder and its descendants.
 */
function DueReviewBadge({ folderId, dueCount }: Readonly<DueReviewBadgeProps>) {
  if (dueCount <= 0) {
    return null;
  }

  return (
    <Link
      href={getReviewSessionHref(folderId)}
      onClick={(event) => event.stopPropagation()}
      aria-label={`Review ${dueCount} due ${dueCount === 1 ? "card" : "cards"} in this folder`}
      className="shrink-0 rounded-md bg-primary/10 px-2 py-0.5 text-xs font-medium tabular-nums text-foreground transition-colors hover:bg-primary/20"
    >
      {dueCount}
    </Link>
  );
}
