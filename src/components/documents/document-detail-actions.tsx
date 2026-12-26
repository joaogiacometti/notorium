"use client";

import { DotsThreeVerticalIcon, TrashIcon } from "@phosphor-icons/react/ssr";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { type ReactNode, useRef, useState, useTransition } from "react";
import { DeleteDocumentDialog } from "@/components/documents/delete-document-dialog";
import {
  DOCUMENT_KIND_ACTIONS,
  runDocumentAction,
} from "@/components/documents/document-kind-actions";
import { RenameDocumentDialog } from "@/components/documents/rename-document-dialog";
import { CONCEPT_ICONS } from "@/components/shared/concept-icons";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { DocumentKind } from "@/features/documents/types";

interface DocumentDetailActionsProps {
  kind: DocumentKind;
  document: { id: string; folderId: string; title: string };
  /** Renames through the page's own draft instead of straight to the server. */
  onRename?: (title: string) => void;
  /** Menu items of this kind's own, between Rename and Delete. */
  children?: ReactNode;
}

/**
 * Rename and delete for the document a page shows, so it can be managed
 * without opening the sidebar tree.
 *
 * @example <DocumentDetailActions kind="quiz" document={quiz} />
 */
export function DocumentDetailActions({
  kind,
  document,
  onRename,
  children,
}: Readonly<DocumentDetailActionsProps>) {
  // Plain router so deleting the open document leaves the removed route
  // without tripping a page's leave guard, such as an active quiz attempt's.
  const router = useRouter();
  const queryClient = useQueryClient();
  const [, startNavTransition] = useTransition();
  const [renameOpen, setRenameOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const { label, titleSchema, rename, remove } = DOCUMENT_KIND_ACTIONS[kind];

  return (
    <>
      <ActionsMenu
        kindLabel={label}
        onRename={() => setRenameOpen(true)}
        onDelete={() => setDeleteOpen(true)}
      >
        {children}
      </ActionsMenu>
      <RenameDocumentDialog
        kindLabel={label}
        title={document.title}
        titleSchema={titleSchema}
        open={renameOpen}
        onOpenChange={setRenameOpen}
        onRename={async (title) => {
          if (onRename) {
            onRename(title);
            return { success: true };
          }
          return runDocumentAction(
            queryClient,
            () => rename(document.id, title),
            document.folderId,
          );
        }}
        onSuccess={() => {
          setRenameOpen(false);
          if (!onRename) router.refresh();
        }}
      />
      <DeleteDocumentDialog
        kindLabel={label}
        title={document.title}
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        onDelete={() =>
          runDocumentAction(
            queryClient,
            () => remove(document.id),
            document.folderId,
          )
        }
        onSuccess={() => {
          setDeleteOpen(false);
          startNavTransition(() => router.push("/home"));
        }}
      />
    </>
  );
}

interface ActionsMenuProps {
  kindLabel: string;
  onRename: () => void;
  onDelete: () => void;
  children?: ReactNode;
}

function ActionsMenu({
  kindLabel,
  onRename,
  onDelete,
  children,
}: Readonly<ActionsMenuProps>) {
  // Defer opening the dialog until the menu finishes closing so its focus trap
  // does not steal focus from the rename input.
  const pendingActionRef = useRef<(() => void) | null>(null);
  function openDialog(action: () => void) {
    pendingActionRef.current = action;
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-9 shrink-0"
          aria-label={`Open ${kindLabel} actions`}
        >
          <DotsThreeVerticalIcon aria-hidden weight="bold" className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        onCloseAutoFocus={(event) => {
          const action = pendingActionRef.current;
          if (action) {
            pendingActionRef.current = null;
            event.preventDefault();
            action();
          }
        }}
      >
        <DropdownMenuItem onClick={() => openDialog(onRename)}>
          <CONCEPT_ICONS.edit aria-hidden />
          Rename
        </DropdownMenuItem>
        {children}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          variant="destructive"
          onClick={() => openDialog(onDelete)}
        >
          <TrashIcon aria-hidden />
          Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
