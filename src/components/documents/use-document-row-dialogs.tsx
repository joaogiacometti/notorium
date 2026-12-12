"use client";

import { useQueryClient } from "@tanstack/react-query";
import { usePathname, useRouter } from "next/navigation";
import { type ReactNode, useState } from "react";
import { toast } from "sonner";
import { DeleteDocumentDialog } from "@/components/documents/delete-document-dialog";
import {
  DOCUMENT_KIND_ACTIONS,
  runDocumentAction,
} from "@/components/documents/document-kind-actions";
import type { DocumentRowActionHandlers } from "@/components/documents/document-row-menu";
import { RenameDocumentDialog } from "@/components/documents/rename-document-dialog";
import type { DocumentListItem } from "@/features/documents/types";
import type { NoteCopyFormat } from "@/lib/clipboard/note-content";
import { getDocumentDeleteRedirectHref } from "@/lib/navigation/delete-redirects";
import { fetchNoteById } from "@/lib/read-api/documents";

// Copies a note that is not open in the editor: its content is not in client
// state, so the last saved version is fetched before writing to the clipboard.
// The HTML export needs the editor schema, so it loads alongside the fetch
// instead of with the sidebar.
async function copySavedNoteContent(noteId: string, format: NoteCopyFormat) {
  try {
    const [note, { copyNoteContentToClipboard }] = await Promise.all([
      fetchNoteById(noteId),
      import("@/lib/clipboard/note-content"),
    ]);
    if (!note) {
      throw new Error(`Note ${noteId} not found`);
    }
    await copyNoteContentToClipboard(note.content, format);
    toast.success("Note copied.");
  } catch {
    toast.error("Could not copy note.");
  }
}

interface DocumentRowDialogs {
  handlers: DocumentRowActionHandlers;
  dialogs: ReactNode;
}

/**
 * Owns the per-document action dialogs (rename/delete) for every kind plus the
 * note copy action, and returns the row-menu handlers wired to them. Shared by
 * the documents list sidebar and the folder tree so both expose identical
 * document actions on their kebab menus.
 *
 * @example
 * const { handlers, dialogs } = useDocumentRowDialogs();
 * return (<><DocumentRowMenu item={doc} {...handlers} />{dialogs}</>);
 */
export function useDocumentRowDialogs(): DocumentRowDialogs {
  // Deleting the currently open document must leave its removed route without
  // tripping an active page leave guard (such as an in-progress quiz attempt).
  const router = useRouter();
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const [editTarget, setEditTarget] = useState<DocumentListItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DocumentListItem | null>(
    null,
  );

  function handleDeleted(item: DocumentListItem) {
    const redirectHref = getDocumentDeleteRedirectHref(pathname, item);
    if (redirectHref) {
      router.push(redirectHref);
    }
  }

  const handlers: DocumentRowActionHandlers = {
    onEditRequested: (item) => setEditTarget(item),
    onDeleteRequested: (item) => setDeleteTarget(item),
    onCopyRequested: (item, format) =>
      void copySavedNoteContent(item.id, format),
  };

  function closeEdit(open: boolean) {
    if (!open) setEditTarget(null);
  }

  function closeDelete(open: boolean) {
    if (!open) setDeleteTarget(null);
  }

  function finishEdit() {
    setEditTarget(null);
  }

  function finishDelete(target: DocumentListItem) {
    setDeleteTarget(null);
    handleDeleted(target);
  }

  const dialogs = (
    <>
      {editTarget ? (
        <RenameDocumentDialog
          kindLabel={DOCUMENT_KIND_ACTIONS[editTarget.kind].label}
          title={editTarget.title}
          titleSchema={DOCUMENT_KIND_ACTIONS[editTarget.kind].titleSchema}
          open
          onOpenChange={closeEdit}
          onRename={(title) =>
            runDocumentAction(
              queryClient,
              () =>
                DOCUMENT_KIND_ACTIONS[editTarget.kind].rename(
                  editTarget.id,
                  title,
                ),
              editTarget.folderId,
            )
          }
          onSuccess={() => finishEdit()}
        />
      ) : null}
      {deleteTarget ? (
        <DeleteDocumentDialog
          kindLabel={DOCUMENT_KIND_ACTIONS[deleteTarget.kind].label}
          title={deleteTarget.title}
          open
          onOpenChange={closeDelete}
          onDelete={() =>
            runDocumentAction(
              queryClient,
              () =>
                DOCUMENT_KIND_ACTIONS[deleteTarget.kind].remove(
                  deleteTarget.id,
                ),
              deleteTarget.folderId,
            )
          }
          onSuccess={() => finishDelete(deleteTarget)}
        />
      ) : null}
    </>
  );

  return { handlers, dialogs };
}
