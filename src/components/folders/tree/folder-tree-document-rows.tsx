"use client";

import { Loader2 } from "lucide-react";
import Link from "next/link";
import {
  DocumentFormatLabel,
  DocumentIcon,
} from "@/components/documents/document-kind-icons";
import {
  type DocumentRowActionHandlers,
  DocumentRowMenu,
} from "@/components/documents/document-row-menu";
import { INDENT_REM } from "@/components/folders/tree/folder-tree-constants";
import type { DraggedDocument } from "@/components/folders/tree/use-folder-drag-and-drop";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { DocumentListItem } from "@/features/documents/types";
import { getDocumentDetailHref } from "@/lib/navigation/detail-page-back-link";
import { cn } from "@/lib/utils";

interface DocumentRowsProps {
  documents: DocumentListItem[] | "loading" | "error" | undefined;
  depth: number;
  activeHref: string;
  documentActions: DocumentRowActionHandlers;
  draggedDocumentId: string | null;
  pendingMoveId: string | null;
  onDocumentDragStart: (document: DraggedDocument) => void;
  onDragEnd: () => void;
  onRetry: () => void;
}

/**
 * The note rows nested under an expanded folder in the tree. Each
 * row links to its document, can be dragged to another folder, and carries the
 * same kebab actions as the document's detail-page header menu.
 */
export function DocumentRows({
  documents,
  depth,
  activeHref,
  documentActions,
  draggedDocumentId,
  pendingMoveId,
  onDocumentDragStart,
  onDragEnd,
  onRetry,
}: Readonly<DocumentRowsProps>) {
  if (documents === "error") {
    return (
      <div
        role="alert"
        className="flex items-center gap-2 py-1.5 text-xs text-muted-foreground"
        style={{ paddingLeft: `${depth * INDENT_REM + 1.5}rem` }}
      >
        Couldn't load documents.
        <Button type="button" variant="link" size="xs" onClick={onRetry}>
          Retry
        </Button>
      </div>
    );
  }

  if (documents === "loading") {
    // Faint rows shaped like documents, so the tree doesn't jump when they land.
    return (
      <div role="status">
        <span className="sr-only">Loading documents…</span>
        {["w-28", "w-20"].map((width) => (
          <div
            key={width}
            aria-hidden
            className="flex h-8 items-center gap-2"
            style={{ paddingLeft: `${depth * INDENT_REM + 1.5}rem` }}
          >
            <Skeleton className="size-3.5 shrink-0" />
            <Skeleton className={cn("h-3", width)} />
          </div>
        ))}
      </div>
    );
  }

  if (!documents || documents.length === 0) {
    return null;
  }

  return (
    <>
      {documents.map((document) => {
        const href = getDocumentDetailHref(document);
        const isActive = href === activeHref;
        const isDragging = draggedDocumentId === document.id;
        const isMoving = pendingMoveId === document.id;

        return (
          <div
            key={`${document.kind}-${document.id}`}
            className={cn(
              "group flex items-center gap-1 rounded-md pr-1 transition-colors",
              isActive
                ? "bg-muted text-foreground"
                : "text-muted-foreground hover:bg-muted/50 hover:text-foreground",
              isDragging && "opacity-50",
            )}
            style={{ paddingLeft: `${depth * INDENT_REM + 1.5}rem` }}
          >
            <Link
              href={href}
              draggable
              onDragStart={(event) => {
                event.stopPropagation();
                onDocumentDragStart({
                  kind: document.kind,
                  id: document.id,
                  sourceFolderId: document.folderId,
                });
              }}
              onDragEnd={onDragEnd}
              aria-current={isActive ? "page" : undefined}
              className="flex min-w-0 flex-1 items-center gap-2 py-1.5 text-sm focus-visible:outline-none"
            >
              {isMoving ? (
                <Loader2
                  className="size-3.5 shrink-0 motion-safe:animate-spin"
                  aria-hidden
                />
              ) : (
                <DocumentIcon
                  document={document}
                  className="size-3.5 shrink-0"
                />
              )}
              <span className="min-w-0 truncate" title={document.title}>
                {document.title}
              </span>
              <DocumentFormatLabel document={document} />
            </Link>
            <DocumentRowMenu item={document} {...documentActions} />
          </div>
        );
      })}
    </>
  );
}
