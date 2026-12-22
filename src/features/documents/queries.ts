import { and, eq } from "drizzle-orm";
import { getDb } from "@/db/index";
import { conceptMap, file, folder, note, quiz } from "@/db/schema";
import { getConceptMapsByFolderForUser } from "@/features/concept-maps/queries";
import type { ConceptMapListItem } from "@/features/concept-maps/types";
import type {
  DocumentKind,
  DocumentListItem,
} from "@/features/documents/types";
import { getFilesByFolderForUser } from "@/features/files/queries";
import type { FileListItem } from "@/features/files/types";
import { getNotesByFolderForUser } from "@/features/notes/queries";
import type { NoteListItem } from "@/features/notes/types";
import { getQuizzesByFolderForUser } from "@/features/quizzes/queries";
import type { QuizListItem } from "@/features/quizzes/types";

function toNoteListItems(rows: NoteListItem[]): DocumentListItem[] {
  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    updatedAt: row.updatedAt,
    kind: "note",
    folderId: row.folderId,
  }));
}

function toFileListItems(rows: FileListItem[]): DocumentListItem[] {
  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    updatedAt: row.updatedAt,
    kind: "file",
    type: row.type,
    folderId: row.folderId,
  }));
}

function toQuizListItems(rows: QuizListItem[]): DocumentListItem[] {
  return rows.map((row) => ({ ...row, kind: "quiz" }));
}

function toMapListItems(rows: ConceptMapListItem[]): DocumentListItem[] {
  return rows.map((row) => ({ ...row, kind: "map" }));
}

function sortByMostRecent(items: DocumentListItem[]): DocumentListItem[] {
  return items.sort(
    (left, right) => right.updatedAt.getTime() - left.updatedAt.getTime(),
  );
}

/**
 * Lists a folder's notes, files, quizzes, and concept maps ordered by recency, used
 * by the unified documents sidebar and the folder documents preview.
 *
 * @example
 * const documents = await getFolderDocumentsForUser(userId, folderId);
 */
export async function getFolderDocumentsForUser(
  userId: string,
  folderId: string,
): Promise<DocumentListItem[]> {
  const [notes, files, quizzes, maps] = await Promise.all([
    getNotesByFolderForUser(userId, folderId),
    getFilesByFolderForUser(userId, folderId),
    getQuizzesByFolderForUser(userId, folderId),
    getConceptMapsByFolderForUser(userId, folderId),
  ]);

  return sortByMostRecent([
    ...toNoteListItems(notes),
    ...toFileListItems(files),
    ...toQuizListItems(quizzes),
    ...toMapListItems(maps),
  ]);
}

const DOCUMENT_TABLES = {
  note,
  file,
  quiz,
  map: conceptMap,
} as const satisfies Record<DocumentKind, unknown>;

/**
 * The folder holding one of the user's documents, or null when it is gone or
 * not theirs. Selects only `folderId`, never the document's content.
 *
 * @example
 * const folderId = await getDocumentFolderIdForUser(userId, { kind: "note", id });
 */
export async function getDocumentFolderIdForUser(
  userId: string,
  { kind, id }: { kind: DocumentKind; id: string },
): Promise<string | null> {
  const table = DOCUMENT_TABLES[kind];
  const rows = await getDb()
    .select({ folderId: table.folderId })
    .from(table)
    .innerJoin(folder, eq(table.folderId, folder.id))
    .where(
      and(
        eq(table.id, id),
        eq(table.userId, userId),
        eq(folder.userId, userId),
      ),
    )
    .limit(1);

  return rows[0]?.folderId ?? null;
}
