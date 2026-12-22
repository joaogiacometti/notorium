"use client";

import { CreateConceptMapDialog } from "@/components/concept-maps/create-concept-map-dialog";
import { AddFileDialog } from "@/components/files/add-file-dialog";
import { CreateFlashcardDialog } from "@/components/flashcards/dialogs/create-flashcard-dialog";
import { CreateFolderDialog } from "@/components/folders/create-folder-dialog";
import type { ContextFreeDialog } from "@/components/navbar/search-commands";
import { CreateNoteTitleDialog } from "@/components/notes/create-note-title-dialog";
import { CreateQuizDialog } from "@/components/quizzes/create-quiz-dialog";
import type { FolderOption } from "@/features/folders/types";
import {
  getDocumentDetailHref,
  getNoteDetailHref,
} from "@/lib/navigation/detail-page-back-link";

export type ActiveCreateDialog = ContextFreeDialog;

interface SearchCreateDialogsProps {
  activeDialog: ActiveCreateDialog | null;
  folderId: string | null;
  folders: FolderOption[];
  onClose: () => void;
  onNavigate: (href: string) => void;
}

/**
 * Renders the reusable create dialogs the search dialog commands open. Each dialog is
 * controlled by `activeDialog`; closing any of them clears the pending create state.
 */
export function SearchCreateDialogs({
  activeDialog,
  folderId,
  folders,
  onClose,
  onNavigate,
}: Readonly<SearchCreateDialogsProps>) {
  function handleOpenChange(open: boolean) {
    if (!open) {
      onClose();
    }
  }

  return (
    <>
      <CreateFolderDialog
        trigger={null}
        open={activeDialog === "folder"}
        onOpenChange={handleOpenChange}
      />
      <CreateFlashcardDialog
        open={activeDialog === "flashcard"}
        onOpenChange={handleOpenChange}
        folderId={folderId ?? undefined}
      />
      <CreateNoteTitleDialog
        folderId={folderId ?? undefined}
        folders={folders}
        open={activeDialog === "note"}
        onOpenChange={handleOpenChange}
        onSuccess={(noteId, createdFolderId) =>
          onNavigate(getNoteDetailHref(createdFolderId, noteId))
        }
      />
      <AddFileDialog
        folderId={folderId ?? undefined}
        folders={folders}
        open={activeDialog === "file"}
        onOpenChange={handleOpenChange}
        onSuccess={(fileId, createdFolderId) =>
          onNavigate(
            getDocumentDetailHref({
              kind: "file",
              folderId: createdFolderId,
              id: fileId,
            }),
          )
        }
      />
      <CreateQuizDialog
        folderId={folderId ?? undefined}
        folders={folders}
        open={activeDialog === "quiz"}
        onClose={onClose}
      />
      <CreateConceptMapDialog
        folderId={folderId ?? undefined}
        folders={folders}
        open={activeDialog === "map"}
        onOpenChange={handleOpenChange}
        onSuccess={(id, createdFolderId) =>
          onNavigate(
            getDocumentDetailHref({
              kind: "map",
              folderId: createdFolderId,
              id,
            }),
          )
        }
      />
    </>
  );
}
