import { and, eq } from "drizzle-orm";
import { getDb } from "@/db/index";
import { note } from "@/db/schema";
import {
  checkDocumentFolderCapacity,
  type DocumentCapacityRule,
  moveDocumentForUser,
} from "@/features/documents/move-target";
import { getDocumentFolderIdForUser } from "@/features/documents/queries";
import type {
  MoveDocumentMutationInput,
  MoveDocumentResult,
} from "@/features/documents/types";
import { countNotesByFolderForUser } from "@/features/notes/queries";
import type {
  CreateNoteForm,
  DeleteNoteForm,
  EditNoteForm,
} from "@/features/notes/validation";
import { LIMITS } from "@/lib/config/limits";
import { documentText, emptyDocument } from "@/lib/editor/document";
import {
  type ActionResult,
  actionError,
} from "@/lib/server/server-action-errors";

const noteCapacityRule: DocumentCapacityRule = {
  countInFolder: countNotesByFolderForUser,
  max: LIMITS.maxNotesPerFolder,
  limitErrorCode: "limits.noteLimit",
};

export type CreateNoteMutationResult = ActionResult<{
  folderId: string;
  noteId: string;
}>;

export type NoteMutationResult = ActionResult<{ folderId: string }>;

function getNoteMutationValues(
  values: Pick<CreateNoteForm, "title" | "content">,
) {
  return {
    title: values.title,
    content: values.content ?? emptyDocument(),
    contentText: values.content ? documentText(values.content) : "",
  };
}

export async function createNoteForUser(
  userId: string,
  data: CreateNoteForm,
): Promise<CreateNoteMutationResult> {
  const capacityError = await checkDocumentFolderCapacity(
    userId,
    data.folderId,
    noteCapacityRule,
  );
  if (capacityError) {
    return capacityError;
  }

  const noteId = crypto.randomUUID();

  await getDb()
    .insert(note)
    .values({
      id: noteId,
      ...getNoteMutationValues(data),
      folderId: data.folderId,
      userId,
    });

  return { success: true, folderId: data.folderId, noteId };
}

function ownedNoteFilter(userId: string, noteId: string) {
  return and(eq(note.id, noteId), eq(note.userId, userId));
}

function noteMutationResult(
  rows: ReadonlyArray<{ folderId: string }>,
): NoteMutationResult {
  const row = rows[0];
  return row
    ? { success: true, folderId: row.folderId }
    : actionError("notes.notFound");
}

export async function editNoteForUser(
  userId: string,
  data: EditNoteForm,
): Promise<NoteMutationResult> {
  return noteMutationResult(
    await getDb()
      .update(note)
      .set(getNoteEditValues(data))
      .where(ownedNoteFilter(userId, data.id))
      .returning({ folderId: note.folderId }),
  );
}

// Omitted content means a title-only rename, so the saved content is kept.
function getNoteEditValues(data: EditNoteForm) {
  if (data.content === undefined) {
    return { title: data.title };
  }

  return getNoteMutationValues(data);
}

/**
 * Reparents a note to another folder (drag-and-drop in the tree), enforcing
 * ownership and the target's note limit.
 */
export function moveNoteForUser(
  userId: string,
  data: MoveDocumentMutationInput,
): Promise<MoveDocumentResult> {
  return moveDocumentForUser(userId, data, {
    findFolderId: (ownerId, id) =>
      getDocumentFolderIdForUser(ownerId, { kind: "note", id }),
    notFoundCode: "notes.notFound",
    rule: noteCapacityRule,
    reparent: async (ownerId, id, folderId) => {
      await getDb()
        .update(note)
        .set({ folderId })
        .where(ownedNoteFilter(ownerId, id));
    },
  });
}

export async function deleteNoteForUser(
  userId: string,
  data: DeleteNoteForm,
): Promise<NoteMutationResult> {
  return noteMutationResult(
    await getDb()
      .delete(note)
      .where(ownedNoteFilter(userId, data.id))
      .returning({ folderId: note.folderId }),
  );
}
