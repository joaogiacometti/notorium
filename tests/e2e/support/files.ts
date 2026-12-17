import { and, eq } from "drizzle-orm";
import { getDb } from "@/db/index";
import { file } from "@/db/schema";
import {
  deleteFixtureBlobs,
  writeFixtureBlob,
} from "@/lib/media-storage/fixture-blob-store";
import { buildMediaStoragePathname } from "@/lib/media-storage/storage-pathname";

const mediaStorageFixtureDir =
  process.env.NOTORIUM_MEDIA_STORAGE_FIXTURE_DIR ??
  "test-results/media-storage-fixture";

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

/**
 * Stores a file in a folder as a finished upload would: the bytes in fixture
 * media storage and its file row. The row goes with its folder; call
 * `deleteBlob` to remove the stored bytes.
 *
 * @example const pdf = await createStoredFile(userId, folderId, "Book", buildTextPdf([["Hello"]]), "pdf");
 */
export async function createStoredFile(
  userId: string,
  folderId: string,
  title: string,
  bytes: Buffer,
  type: "pdf" | "epub",
  pageCount?: number,
) {
  const pathname = buildMediaStoragePathname({
    userId,
    context: "files",
    fileName: `book.${type}`,
    fallbackFileName: "file",
  });
  await writeFixtureBlob(
    mediaStorageFixtureDir,
    pathname,
    bytes,
    type === "pdf" ? "application/pdf" : "application/epub+zip",
  );
  const [stored] = await getDb()
    .insert(file)
    .values({
      userId,
      folderId,
      type,
      title,
      fileName: `book.${type}`,
      blobPathname: pathname,
      sizeBytes: bytes.length,
      pageCount,
    })
    .returning({ id: file.id });
  return {
    id: stored.id,
    deleteBlob: () => deleteFixtureBlobs(mediaStorageFixtureDir, [pathname]),
  };
}
