"use client";

import {
  DotsThreeVerticalIcon,
  FolderPlusIcon,
  ListBulletsIcon,
  TrashIcon,
  UploadSimpleIcon,
} from "@phosphor-icons/react/ssr";
import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRef } from "react";
import { DOCUMENT_KIND_ICONS } from "@/components/documents/document-kind-icons";
import type {
  FolderDeleteTarget,
  FolderEditTarget,
} from "@/components/folders/tree/folder-tree-types";
import { CONCEPT_ICONS } from "@/components/shared/concept-icons";
import { ROW_ACTION_TRIGGER_CLASS } from "@/components/shared/row-action-visibility";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { FolderTreeNode } from "@/features/folders/types";
import { quizSourcesQuery } from "@/lib/client-cache/queries";
import { getFlashcardsHref } from "@/lib/navigation/detail-page-back-link";

interface FolderActionsMenuProps {
  node: FolderTreeNode;
  onCreateChild: (parentFolderId: string) => void;
  onCreateNote: (folderId: string) => void;
  onAddFile: (folderId: string) => void;
  onCreateQuiz: (folderId: string) => void;
  onCreateMap: (folderId: string) => void;
  onCreateFlashcard: (folderId: string) => void;
  onEdit: (folder: FolderEditTarget) => void;
  onDelete: (folder: FolderDeleteTarget) => void;
}

/** All actions stay in one menu so keyboard and touch users can reach them directly. */
export function FolderActionsMenu({
  node,
  onCreateChild,
  onCreateNote,
  onAddFile,
  onCreateQuiz,
  onCreateMap,
  onCreateFlashcard,
  onEdit,
  onDelete,
}: Readonly<FolderActionsMenuProps>) {
  // Each create/edit item opens a dialog. Defer the dialog open until the menu
  // has fully closed: while the dropdown plays its close animation it still
  // traps focus, so opening the dialog now would let that trap steal focus back
  // from the dialog's autofocused input. Running the action in onCloseAutoFocus
  // (and preventing the default trigger refocus) opens the dialog only once the
  // menu is gone, so its input keeps focus.
  const pendingActionRef = useRef<(() => void) | null>(null);
  function openDialog(action: () => void) {
    pendingActionRef.current = action;
  }
  const queryClient = useQueryClient();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className={`${ROW_ACTION_TRIGGER_CLASS} size-7 shrink-0 data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground`}
          aria-label={`Actions for ${node.name}`}
        >
          <DotsThreeVerticalIcon aria-hidden weight="bold" className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        side="right"
        align="start"
        sideOffset={6}
        className="w-52"
        onCloseAutoFocus={(event) => {
          const action = pendingActionRef.current;
          if (action) {
            pendingActionRef.current = null;
            event.preventDefault();
            action();
          }
        }}
      >
        <DropdownMenuItem
          onClick={() => openDialog(() => onCreateFlashcard(node.id))}
        >
          <CONCEPT_ICONS.flashcards aria-hidden />
          Create flashcard
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => openDialog(() => onCreateNote(node.id))}
        >
          <DOCUMENT_KIND_ICONS.note aria-hidden />
          Create note
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => openDialog(() => onAddFile(node.id))}>
          <UploadSimpleIcon aria-hidden />
          Add file
        </DropdownMenuItem>
        <DropdownMenuItem
          // Highlighting the item starts loading the material the quiz
          // dialog lists, so it is usually ready by the time it opens.
          onFocus={() =>
            void queryClient.prefetchQuery(quizSourcesQuery(node.id))
          }
          onClick={() => openDialog(() => onCreateQuiz(node.id))}
        >
          <DOCUMENT_KIND_ICONS.quiz aria-hidden />
          Create quiz
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => openDialog(() => onCreateMap(node.id))}
        >
          <DOCUMENT_KIND_ICONS.map aria-hidden />
          Create concept map
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => openDialog(() => onCreateChild(node.id))}
        >
          <FolderPlusIcon aria-hidden />
          Create subfolder
        </DropdownMenuItem>

        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href={getFlashcardsHref({ folderId: node.id })}>
            <ListBulletsIcon aria-hidden />
            Manage flashcards
          </Link>
        </DropdownMenuItem>

        <DropdownMenuSeparator />
        <DropdownMenuItem
          onClick={() =>
            openDialog(() => onEdit({ id: node.id, name: node.name }))
          }
        >
          <CONCEPT_ICONS.edit aria-hidden />
          Rename
        </DropdownMenuItem>
        <DropdownMenuItem
          variant="destructive"
          onClick={() =>
            openDialog(() => onDelete({ id: node.id, name: node.path }))
          }
        >
          <TrashIcon aria-hidden />
          Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
