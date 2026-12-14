"use client";

import { useQueryClient } from "@tanstack/react-query";
import {
  FileUp,
  FolderPlus,
  MoreVertical,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useRef } from "react";
import { DOCUMENT_KIND_ICONS } from "@/components/documents/document-kind-icons";
import type {
  FolderDeleteTarget,
  FolderEditTarget,
} from "@/components/folders/tree/folder-tree-types";
import { CONCEPT_ICONS } from "@/components/shared/concept-icons";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { FolderTreeNode } from "@/features/folders/types";
import { quizSourcesQuery } from "@/lib/client-cache/queries";
import {
  getFlashcardsHref,
  getReviewSessionHref,
} from "@/lib/navigation/detail-page-back-link";

interface FolderActionsMenuProps {
  node: FolderTreeNode;
  onCreateChild: (parentFolderId: string) => void;
  onCreateNote: (folderId: string) => void;
  onAddFile: (folderId: string) => void;
  onCreateQuiz: (folderId: string) => void;
  onCreateFlashcard: (folderId: string) => void;
  onEdit: (folder: FolderEditTarget) => void;
  onDelete: (folder: FolderDeleteTarget) => void;
}

/**
 * The per-folder kebab menu in the tree row. "Create subfolder" is a direct action;
 * document and flashcard actions each share a submenu.
 */
export function FolderActionsMenu({
  node,
  onCreateChild,
  onCreateNote,
  onAddFile,
  onCreateQuiz,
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
          className="size-6 shrink-0 opacity-100 sm:opacity-0 sm:group-hover:opacity-100"
          aria-label={`Actions for ${node.name}`}
        >
          <MoreVertical className="size-4" />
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
        {/* Flat like Drive's New menu or Obsidian's folder menu: items that
            land in this folder's tree first, then the flashcards area. */}
        <DropdownMenuItem
          onClick={() => openDialog(() => onCreateNote(node.id))}
        >
          <DOCUMENT_KIND_ICONS.note className="size-4" />
          Create note
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => openDialog(() => onAddFile(node.id))}>
          <FileUp className="size-4" />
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
          <DOCUMENT_KIND_ICONS.quiz className="size-4" />
          Create quiz
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => openDialog(() => onCreateChild(node.id))}
        >
          <FolderPlus className="size-4" />
          Create subfolder
        </DropdownMenuItem>

        <DropdownMenuSeparator />
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>
            <CONCEPT_ICONS.flashcards className="size-4" />
            Flashcards
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent>
            <DropdownMenuItem
              onClick={() => openDialog(() => onCreateFlashcard(node.id))}
            >
              <Plus className="size-4" />
              Create flashcard
            </DropdownMenuItem>
            {node.dueFlashcardCount > 0 && (
              <DropdownMenuItem asChild>
                <Link href={getReviewSessionHref(node.id)}>
                  <CONCEPT_ICONS.review className="size-4" />
                  Review flashcards
                </Link>
              </DropdownMenuItem>
            )}
            <DropdownMenuItem asChild>
              <Link href={getFlashcardsHref(node.id)}>
                <CONCEPT_ICONS.flashcards className="size-4" />
                Manage flashcards
              </Link>
            </DropdownMenuItem>
          </DropdownMenuSubContent>
        </DropdownMenuSub>

        <DropdownMenuSeparator />
        <DropdownMenuItem
          onClick={() =>
            openDialog(() => onEdit({ id: node.id, name: node.name }))
          }
        >
          <Pencil className="size-4" />
          Rename
        </DropdownMenuItem>
        <DropdownMenuItem
          variant="destructive"
          onClick={() =>
            openDialog(() => onDelete({ id: node.id, name: node.path }))
          }
        >
          <Trash2 className="size-4" />
          Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
