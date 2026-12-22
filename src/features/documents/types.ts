import type { ConceptMapListItem } from "@/features/concept-maps/types";
import type { FileListItem } from "@/features/files/types";
import type { NoteListItem } from "@/features/notes/types";
import type { QuizListItem } from "@/features/quizzes/types";
import type { ActionResult } from "@/lib/server/server-action-errors";

export const DOCUMENT_KINDS = ["note", "file", "quiz", "map"] as const;

export type DocumentKind = (typeof DOCUMENT_KINDS)[number];

/** URL segment of each kind under `/folders/[id]/documents/`. */
export const DOCUMENT_ROUTE_SEGMENTS = {
  note: "notes",
  file: "files",
  quiz: "quizzes",
  map: "maps",
} as const satisfies Record<DocumentKind, string>;

/** Payload a feature move mutation receives: the document id and destination. */
export interface MoveDocumentMutationInput {
  id: string;
  folderId: string;
}

/**
 * Result of moving a document to a different folder. Carries both the
 * destination and origin folder so the caller can revalidate each side.
 */
export type MoveDocumentResult = ActionResult<{
  folderId: string;
  previousFolderId: string;
}>;

/**
 * A folder document is a note, file, quiz, or concept map surfaced in the folder
 * "Documents" area. `kind` drives the detail route; `kind` and a file's
 * `type` pick its icon.
 */
export type DocumentListItem =
  | (NoteListItem & { kind: "note" })
  | (FileListItem & { kind: "file" })
  | (QuizListItem & { kind: "quiz" })
  | (ConceptMapListItem & { kind: "map" });
