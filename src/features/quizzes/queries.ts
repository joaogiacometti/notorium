import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { getDb } from "@/db/index";
import { file, folder, note, quiz } from "@/db/schema";
import { getAttachmentReadUrl } from "@/features/attachments/pathname";
import {
  getDescendantFolderIds,
  getFolderPathMapForUser,
} from "@/features/folders/queries";
import type {
  QuizEntity,
  QuizListItem,
  QuizSources,
} from "@/features/quizzes/types";

export async function getQuizzesByFolderForUser(
  userId: string,
  folderId: string,
): Promise<QuizListItem[]> {
  return getDb()
    .select({
      id: quiz.id,
      title: quiz.title,
      updatedAt: quiz.updatedAt,
      folderId: quiz.folderId,
    })
    .from(quiz)
    .innerJoin(folder, eq(quiz.folderId, folder.id))
    .where(
      and(
        eq(quiz.folderId, folderId),
        eq(quiz.userId, userId),
        eq(folder.userId, userId),
      ),
    )
    .orderBy(desc(quiz.updatedAt));
}

export async function getQuizByIdForUser(
  userId: string,
  quizId: string,
): Promise<QuizEntity | null> {
  const results = await getDb()
    .select({ quiz })
    .from(quiz)
    .innerJoin(folder, eq(quiz.folderId, folder.id))
    .where(
      and(
        eq(quiz.id, quizId),
        eq(quiz.userId, userId),
        eq(folder.userId, userId),
      ),
    )
    .limit(1);

  return results[0]?.quiz ?? null;
}

/**
 * The notes, PDFs, and EPUBs a quiz in `folderId` can be generated from: the
 * folder's and its subfolders', each with its folder's path below this one,
 * unordered (the picker orders them). Reads note text length, never content.
 * Empty when the folder is not the user's.
 *
 * @example
 * const { notes, pdfs, epubs } = await getQuizSourcesForUser(userId, folderId);
 */
export async function getQuizSourcesForUser(
  userId: string,
  folderId: string,
): Promise<QuizSources> {
  const folderIds = await getDescendantFolderIds(userId, folderId);
  if (folderIds.length === 0) return { notes: [], pdfs: [], epubs: [] };

  const [notes, files, paths] = await Promise.all([
    getDb()
      .select({
        id: note.id,
        title: note.title,
        folderId: note.folderId,
        chars: sql<number>`char_length(btrim(${note.contentText}))`.mapWith(
          Number,
        ),
      })
      .from(note)
      .where(and(eq(note.userId, userId), inArray(note.folderId, folderIds))),
    getDb()
      .select({
        id: file.id,
        title: file.title,
        type: file.type,
        folderId: file.folderId,
        blobPathname: file.blobPathname,
      })
      .from(file)
      .where(
        and(
          eq(file.userId, userId),
          inArray(file.type, ["pdf", "epub"]),
          inArray(file.folderId, folderIds),
        ),
      ),
    getFolderPathMapForUser(userId),
  ]);

  const rootPrefix = `${paths.get(folderId) ?? ""}::`;
  function subPathOf(sourceFolderId: string): string {
    return sourceFolderId === folderId
      ? ""
      : (paths.get(sourceFolderId) ?? "").slice(rootPrefix.length);
  }

  const toSourceFile = (row: (typeof files)[number]) => ({
    id: row.id,
    title: row.title,
    subPath: subPathOf(row.folderId),
    url: getAttachmentReadUrl(row.blobPathname),
  });

  return {
    notes: notes.map(({ folderId: noteFolderId, ...row }) => ({
      ...row,
      subPath: subPathOf(noteFolderId),
    })),
    pdfs: files.filter((row) => row.type === "pdf").map(toSourceFile),
    epubs: files.filter((row) => row.type === "epub").map(toSourceFile),
  };
}

/**
 * The selected notes, PDFs, and EPUBs a generation reads, limited to the
 * user's in the folder's subtree. Ids outside it are left out, so a caller
 * compares counts. Files come back as titles only: their text comes from the
 * request.
 *
 * @example
 * const { notes, pdfs, epubs } = await getQuizMaterialForUser(userId, folderId, { noteIds, pdfIds, epubIds });
 */
export async function getQuizMaterialForUser(
  userId: string,
  folderId: string,
  ids: {
    noteIds: readonly string[];
    pdfIds: readonly string[];
    epubIds?: readonly string[];
  },
) {
  const folderIds = await getDescendantFolderIds(userId, folderId);
  if (folderIds.length === 0) return { notes: [], pdfs: [], epubs: [] };
  const epubIds = ids.epubIds ?? [];

  const [notes, pdfs, epubs] = await Promise.all([
    ids.noteIds.length === 0
      ? []
      : getDb()
          .select({
            id: note.id,
            title: note.title,
            content: note.content,
            chars: sql<number>`char_length(${note.contentText})`.mapWith(
              Number,
            ),
            blank: sql<boolean>`btrim(${note.contentText}) = ''`,
          })
          .from(note)
          .where(
            and(
              eq(note.userId, userId),
              inArray(note.id, [...ids.noteIds]),
              inArray(note.folderId, folderIds),
            ),
          )
          .orderBy(note.title),
    ids.pdfIds.length === 0
      ? []
      : getDb()
          .select({ id: file.id, title: file.title })
          .from(file)
          .where(
            and(
              eq(file.userId, userId),
              eq(file.type, "pdf"),
              inArray(file.id, [...ids.pdfIds]),
              inArray(file.folderId, folderIds),
            ),
          ),
    epubIds.length === 0
      ? []
      : getDb()
          .select({ id: file.id, title: file.title })
          .from(file)
          .where(
            and(
              eq(file.userId, userId),
              eq(file.type, "epub"),
              inArray(file.id, [...epubIds]),
              inArray(file.folderId, folderIds),
            ),
          ),
  ]);
  return { notes, pdfs, epubs };
}
