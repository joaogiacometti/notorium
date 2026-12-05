import { and, count, desc, eq } from "drizzle-orm";
import { getDb } from "@/db/index";
import { file, folder } from "@/db/schema";
import type { FileEntity, FileListItem } from "@/features/files/types";

const fileListColumns = {
  id: file.id,
  title: file.title,
  updatedAt: file.updatedAt,
  folderId: file.folderId,
  type: file.type,
};

export async function getFilesByFolderForUser(
  userId: string,
  folderId: string,
): Promise<FileListItem[]> {
  return getDb()
    .select(fileListColumns)
    .from(file)
    .innerJoin(folder, eq(file.folderId, folder.id))
    .where(
      and(
        eq(file.folderId, folderId),
        eq(file.userId, userId),
        eq(folder.userId, userId),
      ),
    )
    .orderBy(desc(file.updatedAt));
}

/** Most recently updated files for the home dashboard's recent documents card. */
export async function getRecentFilesForUser(
  userId: string,
  limit: number,
): Promise<FileListItem[]> {
  return getDb()
    .select(fileListColumns)
    .from(file)
    .innerJoin(folder, eq(file.folderId, folder.id))
    .where(and(eq(file.userId, userId), eq(folder.userId, userId)))
    .orderBy(desc(file.updatedAt))
    .limit(limit);
}

export async function getFileByIdForUser(
  userId: string,
  fileId: string,
): Promise<FileEntity | null> {
  const results = await getDb()
    .select({ file })
    .from(file)
    .innerJoin(folder, eq(file.folderId, folder.id))
    .where(
      and(
        eq(file.id, fileId),
        eq(file.userId, userId),
        eq(folder.userId, userId),
      ),
    )
    .limit(1);

  return results[0]?.file ?? null;
}

export async function countFilesByFolderForUser(
  userId: string,
  folderId: string,
): Promise<number> {
  const result = await getDb()
    .select({ total: count() })
    .from(file)
    .innerJoin(folder, eq(file.folderId, folder.id))
    .where(
      and(
        eq(file.folderId, folderId),
        eq(file.userId, userId),
        eq(folder.userId, userId),
      ),
    );

  return result[0]?.total ?? 0;
}
