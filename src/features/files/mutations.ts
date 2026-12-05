import { and, eq, sql } from "drizzle-orm";
import { getDb } from "@/db/index";
import { file } from "@/db/schema";
import { moveDocumentForUser } from "@/features/documents/move-target";
import type {
  MoveDocumentMutationInput,
  MoveDocumentResult,
} from "@/features/documents/types";
import { fileCapacityRule } from "@/features/files/capacity";
import { getFileByIdForUser } from "@/features/files/queries";
import type { FileMutationResult } from "@/features/files/types";
import type {
  DeleteFileForm,
  RenameFileForm,
  SaveFileReadingLocationForm,
  SaveFileReadingPageForm,
} from "@/features/files/validation";
import { actionError } from "@/lib/server/server-action-errors";

function ownedFileFilter(userId: string, fileId: string) {
  return and(eq(file.id, fileId), eq(file.userId, userId));
}

export async function renameFileForUser(
  userId: string,
  data: RenameFileForm,
): Promise<FileMutationResult> {
  const existing = await getFileByIdForUser(userId, data.id);
  if (!existing) {
    return actionError("files.notFound");
  }

  await getDb()
    .update(file)
    .set({ title: data.title })
    .where(ownedFileFilter(userId, data.id));

  return { success: true, folderId: existing.folderId };
}

/**
 * Reparents a file to another folder (tree drag-and-drop), enforcing ownership
 * and the destination's file limit.
 */
export function moveFileForUser(
  userId: string,
  data: MoveDocumentMutationInput,
): Promise<MoveDocumentResult> {
  return moveDocumentForUser(userId, data, {
    findFolderId: async (ownerId, id) =>
      (await getFileByIdForUser(ownerId, id))?.folderId ?? null,
    notFoundCode: "files.notFound",
    rule: fileCapacityRule,
    reparent: async (ownerId, id, folderId) => {
      await getDb()
        .update(file)
        .set({ folderId })
        .where(ownedFileFilter(ownerId, id));
    },
  });
}

/** Deletes the record; the stored file is left to the orphan blob sweep. */
export async function deleteFileForUser(
  userId: string,
  data: DeleteFileForm,
): Promise<FileMutationResult> {
  const existing = await getFileByIdForUser(userId, data.id);
  if (!existing) {
    return actionError("files.notFound");
  }

  await getDb().delete(file).where(ownedFileFilter(userId, data.id));

  return { success: true, folderId: existing.folderId };
}

/**
 * Stores the reader's current page and the document's page count. Keeps
 * `updatedAt` as is so reading never reorders document lists.
 *
 * @example
 * await saveFileReadingPageForUser(userId, { id, page: 12, pageCount: 340 });
 */
export async function saveFileReadingPageForUser(
  userId: string,
  data: SaveFileReadingPageForm,
): Promise<FileMutationResult> {
  const saved = await getDb()
    .update(file)
    .set({
      lastPage: Math.min(data.page, data.pageCount),
      pageCount: data.pageCount,
      updatedAt: sql`${file.updatedAt}`,
    })
    .where(ownedFileFilter(userId, data.id))
    .returning({ folderId: file.folderId });

  const row = saved[0];
  return row
    ? { success: true, folderId: row.folderId }
    : actionError("files.notFound");
}

/**
 * Stores where the reader is in an EPUB. Only EPUBs have locations. Keeps
 * `updatedAt` as is so reading never reorders document lists.
 *
 * @example
 * await saveFileReadingLocationForUser(userId, { id, location: "epubcfi(/6/4!/4/2:0)", progress: 0.2 });
 */
export async function saveFileReadingLocationForUser(
  userId: string,
  data: SaveFileReadingLocationForm,
): Promise<FileMutationResult> {
  const saved = await getDb()
    .update(file)
    .set({
      lastLocation: data.location,
      progress: data.progress,
      updatedAt: sql`${file.updatedAt}`,
    })
    .where(and(ownedFileFilter(userId, data.id), eq(file.type, "epub")))
    .returning({ folderId: file.folderId });

  const row = saved[0];
  return row
    ? { success: true, folderId: row.folderId }
    : actionError("files.notFound");
}
