import { and, eq } from "drizzle-orm";
import { getDb } from "@/db/index";
import { file } from "@/db/schema";

/** Reads a user's file by title, or null when it does not exist. */
export async function getFileByTitle(userId: string, title: string) {
  const [existingFile] = await getDb()
    .select({
      id: file.id,
      title: file.title,
      lastPage: file.lastPage,
      lastLocation: file.lastLocation,
      pageCount: file.pageCount,
      blobPathname: file.blobPathname,
    })
    .from(file)
    .where(and(eq(file.userId, userId), eq(file.title, title)))
    .limit(1);

  return existingFile ?? null;
}
