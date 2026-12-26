"use server";

import {
  type CreateNoteMutationResult,
  createNoteForUser,
  deleteNoteForUser,
  editNoteForUser,
} from "@/features/notes/mutations";
import {
  type CreateNoteForm,
  createNoteSchema,
  type DeleteNoteForm,
  deleteNoteSchema,
  type EditNoteForm,
  editNoteSchema,
} from "@/features/notes/validation";
import { runValidatedUserAction } from "@/lib/server/action-runner";
import {
  revalidateAppShell,
  revalidateDocumentPage,
} from "@/lib/server/revalidate-views";
import type { MutationResult } from "@/lib/server/server-action-errors";

export async function createNote(
  data: CreateNoteForm,
): Promise<CreateNoteMutationResult> {
  const result = await runValidatedUserAction(
    "notes.createNote",
    createNoteSchema,
    data,
    "notes.invalidData",
    async (userId, parsedData) => createNoteForUser(userId, parsedData),
  );

  if (result.success) {
    revalidateAppShell();
  }

  return result;
}

export async function editNote(data: EditNoteForm): Promise<MutationResult> {
  const result = await runValidatedUserAction(
    "notes.editNote",
    editNoteSchema,
    data,
    "notes.invalidData",
    async (userId, parsedData) => editNoteForUser(userId, parsedData),
  );

  // Title-only renames come from outside the open note (sidebar/folder menu),
  // so refresh the note page; full-document autosaves already hold the draft
  // and dynamic note pages read fresh data on revisit.
  if (result.success && data.content === undefined) {
    revalidateDocumentPage("note", result.folderId, data.id);
  }

  return result;
}

export async function deleteNote(
  data: DeleteNoteForm,
): Promise<MutationResult> {
  const result = await runValidatedUserAction(
    "notes.deleteNote",
    deleteNoteSchema,
    data,
    "notes.invalidData",
    async (userId, parsedData) => deleteNoteForUser(userId, parsedData),
  );

  if (result.success) {
    revalidateAppShell();
  }

  return result;
}
