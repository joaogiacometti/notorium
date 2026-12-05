import type { DocumentListItem } from "@/features/documents/types";
import {
  getFilesByFolderForUser,
  getRecentFilesForUser,
} from "@/features/files/queries";
import type { FileListItem } from "@/features/files/types";
import {
  getNotesByFolderForUser,
  getRecentNotesForUser,
} from "@/features/notes/queries";
import type { NoteListItem } from "@/features/notes/types";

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

function sortByMostRecent(items: DocumentListItem[]): DocumentListItem[] {
  return items.sort(
    (left, right) => right.updatedAt.getTime() - left.updatedAt.getTime(),
  );
}

/**
 * Lists a folder's notes and files ordered by recency, used
 * by the unified documents sidebar and the folder documents preview.
 *
 * @example
 * const documents = await getFolderDocumentsForUser(userId, folderId);
 */
export async function getFolderDocumentsForUser(
  userId: string,
  folderId: string,
): Promise<DocumentListItem[]> {
  const [notes, files] = await Promise.all([
    getNotesByFolderForUser(userId, folderId),
    getFilesByFolderForUser(userId, folderId),
  ]);

  return sortByMostRecent([
    ...toNoteListItems(notes),
    ...toFileListItems(files),
  ]);
}

/**
 * Lists a user's most recently updated notes and files across active folders
 * for the home dashboard's "recent documents" card.
 *
 * @example
 * const documents = await getRecentDocumentsForUser(userId, 5);
 */
export async function getRecentDocumentsForUser(
  userId: string,
  limit: number,
): Promise<DocumentListItem[]> {
  const [notes, files] = await Promise.all([
    getRecentNotesForUser(userId, limit),
    getRecentFilesForUser(userId, limit),
  ]);

  return sortByMostRecent([
    ...toNoteListItems(notes),
    ...toFileListItems(files),
  ]).slice(0, limit);
}
