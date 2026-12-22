"use server";

import { moveConceptMapForUser } from "@/features/concept-maps/mutations";
import type {
  DocumentKind,
  MoveDocumentMutationInput,
  MoveDocumentResult,
} from "@/features/documents/types";
import {
  type MoveDocumentForm,
  moveDocumentSchema,
} from "@/features/documents/validation";
import { moveFileForUser } from "@/features/files/mutations";
import { moveNoteForUser } from "@/features/notes/mutations";
import { moveQuizForUser } from "@/features/quizzes/mutations";
import { runValidatedUserAction } from "@/lib/server/action-runner";
import { revalidateAppShell } from "@/lib/server/revalidate-views";

const MOVE_DOCUMENT_BY_KIND = {
  note: moveNoteForUser,
  file: moveFileForUser,
  quiz: moveQuizForUser,
  map: moveConceptMapForUser,
} satisfies Record<
  DocumentKind,
  (
    userId: string,
    data: MoveDocumentMutationInput,
  ) => Promise<MoveDocumentResult>
>;

/**
 * Moves a note, file, quiz, or concept map to another folder (tree drag-and-drop). Revalidates the origin and
 * destination folder so each sidebar branch reflects the change.
 *
 * @example moveDocument({ kind: "note", id, folderId: targetId })
 */
export async function moveDocument(
  data: MoveDocumentForm,
): Promise<MoveDocumentResult> {
  const result = await runValidatedUserAction(
    "documents.moveDocument",
    moveDocumentSchema,
    data,
    "documents.invalidData",
    (userId, { kind, ...move }) => MOVE_DOCUMENT_BY_KIND[kind](userId, move),
  );

  if (result.success) {
    revalidateAppShell();
  }

  return result;
}
