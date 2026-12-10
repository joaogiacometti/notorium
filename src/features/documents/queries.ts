import { and, eq } from "drizzle-orm";
import { getDb } from "@/db/index";
import { file, folder, note } from "@/db/schema";
import type {
  DocumentKind,
  DocumentListItem,
} from "@/features/documents/types";
import { getFilesByFolderForUser } from "@/features/files/queries";
import type { FileListItem } from "@/features/files/types";
import { getNotesByFolderForUser } from "@/features/notes/queries";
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
 * The folder holding one of the user's notes or files, or null when it is
 * gone or not theirs. Selects only `folderId`, never the note's content.
 *
 * @example
 * const folderId = await getDocumentFolderIdForUser(userId, { kind: "note", id });
 */
export async function getDocumentFolderIdForUser(
  userId: string,
  { kind, id }: { kind: DocumentKind; id: string },
): Promise<string | null> {
  const rows =
    kind === "note"
      ? await getDb()
          .select({ folderId: note.folderId })
          .from(note)
          .innerJoin(folder, eq(note.folderId, folder.id))
          .where(
            and(
              eq(note.id, id),
              eq(note.userId, userId),
              eq(folder.userId, userId),
            ),
          )
          .limit(1)
      : await getDb()
          .select({ folderId: file.folderId })
          .from(file)
          .innerJoin(folder, eq(file.folderId, folder.id))
          .where(
            and(
              eq(file.id, id),
              eq(file.userId, userId),
              eq(folder.userId, userId),
            ),
          )
          .limit(1);

  return rows[0]?.folderId ?? null;
}
